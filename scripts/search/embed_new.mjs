// Nightly: add photo-index rows (DINOv2 + CLIP) for photos in search/catalog.json not yet in search/emb.json.
// Same models as the browser. Row = int8[384 dino | 512 clip-centered], scales kept in emb.json.
import { AutoProcessor, AutoModel, CLIPVisionModelWithProjection, RawImage } from '@huggingface/transformers';
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const C = JSON.parse(fs.readFileSync(`${ROOT}/search/catalog.json`));
const E = JSON.parse(fs.readFileSync(`${ROOT}/search/emb.json`));
const have = new Set(E.h);
const need = [...new Set(C.products.flatMap(p => p[5]))].filter(h => !have.has(h));
console.log('new photos:', need.length);
if (!need.length) process.exit(0);
const pd = await AutoProcessor.from_pretrained('Xenova/dinov2-small');
const md = await AutoModel.from_pretrained('Xenova/dinov2-small', { dtype: 'fp32' });
const pc = await AutoProcessor.from_pretrained('Xenova/clip-vit-base-patch32');
const mc = await CLIPVisionModelWithProjection.from_pretrained('Xenova/clip-vit-base-patch32', { dtype: 'fp32' });
const norm = v => { let s = 0; for (const x of v) s += x * x; s = Math.sqrt(s) || 1; return Array.from(v, x => x / s); };
const q = (v, s) => v.map(x => Math.max(-127, Math.min(127, Math.round(x * s))));
const rows = [], added = [];
for (const h of need) {
  let img = null;
  for (const w of [400, 200, 600, 900, 1200, 1500]) {
    try { const r = await fetch(`https://api.cheaperzoneretail.in/images/uploads/w-${w}/${h}`, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      if (r.ok) { img = await RawImage.fromBlob(await r.blob()); break; } } catch { }
  }
  if (!img) continue;
  const od = await md(await pd(img));
  const d = norm((od.pooler_output || od.last_hidden_state).data.slice(0, 384));
  const { image_embeds } = await mc(await pc(img));
  const c = norm(norm(image_embeds.data).map((x, k) => x - E.mu[k]));
  rows.push(...q(d, E.sd), ...q(c, E.sc)); added.push(h);
}
fs.appendFileSync(`${ROOT}/search/emb.bin`, Buffer.from(Int8Array.from(rows).buffer));
E.h.push(...added);
fs.writeFileSync(`${ROOT}/search/emb.json`, JSON.stringify(E));
console.log('added', added.length);
