# Cheaperzone Telegram + WhatsApp Post Dashboard
Live: https://nakraninirav6313-afk.github.io/cheaperzone-dashboard/
- `index.html` – dashboard (search product → post to Telegram / WhatsApp)
- `products.json` – product list (updated nightly by `scripts/update_products.py`)
Tokens are stored only in the viewer's browser (localStorage), never in this repo.

## Product search tool (`search/`)
Live: https://nakraninirav6313-afk.github.io/cheaperzone-dashboard/search/
- Staff paste product names or a photo → matching Cheaperzone products with photo, price, Katargam / Yogi Chowk stock and a direct product link.
- Runs fully in the browser (photo matching uses DINOv2 + CLIP models loaded in the browser) — no AI tokens per search.
- `search/catalog.json` – products with branch stock (read from public cheaperzone.in pages)
- `search/emb.json` + `search/emb.bin` – photo index
- Nightly refresh: `bash scripts/search/update.sh` (stock + new products + photo index for new photos)
