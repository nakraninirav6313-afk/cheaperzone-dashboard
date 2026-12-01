// PBN visitor intro -> fields. Works on Gujarati, Hindi (Devanagari) and English/Hinglish text.
// Rule based and free. Every field stays editable in the app; the raw transcript is always kept.
(function (root) {
  'use strict';

  const DIG = { '૦':0,'૧':1,'૨':2,'૩':3,'૪':4,'૫':5,'૬':6,'૭':7,'૮':8,'૯':9,'०':0,'१':1,'२':2,'३':3,'४':4,'५':5,'६':6,'७':7,'८':8,'९':9 };

  function norm(t) {
    return String(t || '')
      .replace(/[૦-૯०-९]/g, (d) => DIG[d])
      .replace(/[‌‍]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Sentence / clause breaks and copulas where a captured value should stop.
  const STOP = new Set(('છે છું છીએ હતું હતો અને તો એટલે ને પણ જે કે ' +
    'है हूं हूँ हैं हे था थी और तो जो कि ' +
    'छे छु छुं छू छीए अने ' +
    'is am are was and so the who which that ' +
    'che chhe chu chhu hai hu hoon hun aur ane').split(' '));

  // Words to drop from the start of a captured value.
  const LEAD = new Set(('હું મારું મારુ મારા મારી મારો અમે અમારું અમારી અમારો અમારા મને આજે અહીં અહિયાં હમણાં જી ' +
    'मैं मेरा मेरी मेरे हम हमारा हमारी हमारे मुझे आज यहां यहाँ जी ' +
    'मारु मारुं मारूं मारी मारो अमे अमारु अमारी अमारो मने आजे अहीं हुं हूं हु ' +
    'hum ham i my me myself we our us today here mr mrs ms sir run own owner of mera meri hamara hamari maru mari amaru amari business company firm').split(' '));

  // Particles to drop from the end of a captured value.
  const TAIL = new Set(('ના ની નાં નો નું નુ ને એ થી દ્વારા સાથે મારફતે ' +
    'के की का को ने से द्वारा साथ ' +
    'ना नी नो नु थी ' +
    'of by from through via with ka ke ki ko ne na ni no nu se').split(' '));

  const words = (s) => s.split(' ').filter(Boolean);
  const cleanWord = (w) => w.replace(/^[^\p{L}\p{M}\p{N}]+|[^\p{L}\p{M}\p{N}.&]+$/gu, '');

  function tidy(arr) {
    let a = arr.map(cleanWord).filter(Boolean);
    while (a.length && LEAD.has(a[0].toLowerCase())) a.shift();
    while (a.length && TAIL.has(a[a.length - 1].toLowerCase())) a.pop();
    return a.join(' ').trim();
  }

  function cut(s) { // stop at punctuation that ends a clause
    return s.split(/[,.;!?।|\n]/)[0];
  }

  const JOIN = new Set('અને तथा और अने and & ane aur'.split(' ')); // "saree and kurti"

  // Value written after a marker: "my name is ___ and ..."
  function after(text, re, max, joins) {
    const m = re.exec(text);
    if (!m) return '';
    const rest = cut(text.slice(m.index + m[0].length).replace(/^[\s:,-]+/, ''));
    const out = [];
    for (const w of words(rest)) {
      const lw = cleanWord(w).toLowerCase();
      if (STOP.has(lw) && !(joins && JOIN.has(lw))) break;
      out.push(w);
      if (out.length >= max) break;
    }
    return tidy(out);
  }

  // Gujarati postpositions are often written joined: "સાવલિયાના", "ભાઈએ", "કુર્તીનું".
  const GLUED = ['નાં', 'ના', 'ની', 'નું', 'નુ', 'નો', 'એ', 'થી'];
  function unglue(w) {
    for (const g of GLUED) {
      if (w.endsWith(g) && Array.from(w.slice(0, -g.length)).length >= 3) return w.slice(0, -g.length);
    }
    return w;
  }

  // Value written before a marker: "___ ના રેફરન્સથી", "___ के नाम से"
  function before(text, re, max, joins) {
    const m = re.exec(text);
    if (!m) return '';
    const head = text.slice(0, m.index).split(/[,.;!?।|\n]/).pop();
    let w = words(head);
    // drop trailing particles first, then take the last `max` words
    while (w.length && TAIL.has(cleanWord(w[w.length - 1]).toLowerCase())) w.pop();
    if (w.length) w[w.length - 1] = unglue(cleanWord(w[w.length - 1]));
    // stop at a copula or connector between the value and the words before it
    const out = [];
    for (let i = w.length - 1; i >= 0 && out.length < max; i--) {
      const lw = cleanWord(w[i]).toLowerCase();
      if (STOP.has(lw) && !(joins && JOIN.has(lw))) break;
      out.unshift(w[i]);
    }
    return tidy(out);
  }

  const first = (...vals) => vals.find((v) => v && v.length > 1) || '';

  // ---------- markers ----------
  const R = {
    name: [
      /(?:મારું|મારુ|મારૂં|મારૂ)\s*નામ\s*/i,
      /(?:मेरा|मारु|मारुं|मारूं|मारू)\s*(?:नाम|नेम)\s*/i,
      /\bmy\s+name\s+is\s+/i,
      /\bmy\s+name\s+/i,
      /\bmyself\s+/i,
      /(?:^|\s)(?:mera|maru|maaru|maru)\s+(?:naam|nam|name)\s+/i,
    ],
    nameSelf: [
      /(?:^|[\s,.])હું\s+((?:\S+\s+){0,2}?\S+)\s+છું/,
      /(?:^|[\s,.])मैं\s+((?:\S+\s+){0,2}?\S+)\s+(?:हूं|हूँ|हु)/,
      /(?:^|[\s,.])हुं?\s+((?:\S+\s+){0,2}?\S+)\s+(?:छुं|छु|छूं)/,
      /(?:^|[\s,.])હું\s+(\S+(?:\s+\S+)?)\s*[,.]/,
      /(?:^|[\s,.])मैं\s+(\S+(?:\s+\S+)?)\s*[,.]/,
      /\b(?:i\s+am|i'm|this\s+is)\s+((?:\S+\s+){0,2}?\S+?)(?=\s+(?:from|and|i|we|my|,)|[,.]|$)/i,
    ],
    bizAfter: [
      /(?:કંપની|ફર્મ|બિઝનેસ|બિઝનેસ|દુકાન|પેઢી|શોરૂમ|ઓફિસ)\s*(?:નું|નુ|નો|ની)?\s*નામ\s*/,
      /(?:कंपनी|कम्पनी|फर्म|बिजनेस|बिज़नेस|दुकान|पेढ़ी|पेढी|शोरूम|ऑफिस|ऑफ़िस)\s*(?:का|की|नु|नुं|नो)?\s*(?:नाम|नेम)\s*/,
      /\b(?:company|firm|business|shop|brand)(?:'s)?\s+name\s+(?:is\s+)?/i,
      /\b(?:my|our)\s+(?:company|firm|business|brand)\s+(?:is\s+)?(?:called\s+|named\s+)?/i,
      /\b(?:i\s+run|we\s+run|i\s+own|owner\s+of|founder\s+of|proprietor\s+of|director\s+of|i\s+am\s+from|from)\s+/i,
      /(?:^|\s)(?:mera|meri|hamara|hamari|maru|mari|amaru|amari)\s+(?:business|company|kampani|firm|dhandha)\s+(?:ka\s+|nu\s+)?(?:naam\s+|nam\s+)?/i,
      /(?:મારી|અમારી|મારો|અમારો)\s+(?:કંપની|ફર્મ|બિઝનેસ|પેઢી|દુકાન)\s+/,
      /(?:मेरी|हमारी|मारी|अमारी|मेरा|हमारा)\s+(?:कंपनी|कम्पनी|फर्म|बिजनेस|पेढ़ी|दुकान)\s+/,
    ],
    bizBefore: [
      /\s(?:નામથી|નામે|નામની|નામનો|નામની\s+કંપની|નામની\s+ફર્મ)(?=\s|$|[,.।])/,
      /\s(?:के|का|की)?\s*(?:नाम\s+से|नाम\s+की|नाम\s+का|नामे|नाम\s+थी|नामथी)(?=\s|$|[,.।])/,
      /\s(?:named|by\s+the\s+name)(?=\s|$)/i,
    ],
    work: [
      /\s*(?:નું|નો|ની|નાં|ના)?\s*(?:કામ|બિઝનેસ|ધંધો|વેપાર|ટ્રેડિંગ|મેન્યુફેક્ચરિંગ|મેન્યુફેક્ચર|પ્રોડક્શન|સર્વિસ|સેલ)(?=\s|$|[,.।])/,
      /\s+(?:का|की|के|नु|नो|नुं)\s*(?:काम|बिजनेस|बिज़नेस|धंधा|धंधो|व्यापार|व्यवसाय|ट्रेडिंग|मैन्युफैक्चरिंग|मैन्युफैक्चर|प्रोडक्शन|सर्विस|सेल)(?=\s|$|[,.।])/,
      /\s+(?:ka|ki|ke|nu|no|ni|nu)\s+(?:kaam|kam|business|dhandha|dhandho|vyapar|trading|manufacturing|service)(?=\s|$|[,.])/i,
    ],
    workAfter: [
      /\b(?:we\s+are\s+into|i\s+am\s+into|we\s+deal\s+in|i\s+deal\s+in|dealing\s+in|we\s+manufacture|i\s+manufacture|manufacturer\s+of|we\s+provide|i\s+provide|in\s+the\s+business\s+of|we\s+do|i\s+do)\s+/i,
    ],
    category: [
      /(?:કેટેગરી|કેટેગરીમાં|કેટેગરી\s*છે)\s*/,
      /(?:केटेगरी|कैटेगरी|कैटिगरी|श्रेणी)\s*(?:में|मां)?\s*/,
      /\bcategory\s+(?:is\s+)?/i,
    ],
    ref: [
      /\s*(?:ના|ની|નાં|નો)?\s*(?:રેફરન્સ|રેફરેન્સ|રેફરેંસ|રેફરન્સથી|થ્રુ|દ્વારા|મારફતે|ઇન્વાઇટથી|આમંત્રણથી)/,
      /\s*(?:એ|એમણે|ભાઈએ|સરે)?\s+(?:મને|અમને)\s+(?:અહીં\s+|આજે\s+)?(?:બોલાવ્યો|બોલાવ્યા|બોલાવી|ઇન્વાઇટ|લાવ્યા|લઈ\s+આવ્યા)/,
      /\s+(?:के|की|का|ना|नी|नो)?\s*(?:रेफरेंस|रेफ़रेंस|रेफरन्स|रेफरेन्स|रेफरल|थ्रू|द्वारा|माध्यम)/,
      /\s+(?:ने|जी\s+ने|भाई\s+ने|सर\s+ने|ए|भाईए)\s+(?:मुझे|हमें|मने)\s+(?:यहां\s+|आज\s+)?(?:बुलाया|इनवाइट|इन्वाइट|लाए|लेकर|बोलाव्यो)/,
      /\s+(?:invited\s+me|referred\s+me|brought\s+me|called\s+me)(?=\s|$|[,.])/i,
      /\s+(?:ke|ki|ka|na|ni|no)\s+(?:reference|refrence|refrens|through|dwara)(?=\s|$|[,.])/i,
    ],
    refBetween: [
      /(?:મને|અમને)\s+(?:અહીં\s+|આજે\s+)?(\S+(?:\s+\S+){0,2}?)\s+(?:બોલાવ્યો|બોલાવ્યા|બોલાવી|ઇન્વાઇટ\s+કર્યો|લાવ્યા|લઈને\s+આવ્યા)/,
      /(?:मुझे|हमें|मने)\s+(?:यहां\s+|आज\s+)?(\S+(?:\s+\S+){0,2}?)\s+(?:ने\s+)?(?:बुलाया|इनवाइट\s+किया|लाए|बोलाव्यो)/,
      /\b(?:mujhe|mane)\s+(\S+(?:\s+\S+){0,2}?)\s+(?:ne\s+)?(?:bulaya|invite\s+kiya|bolavyo|laya)/i,
    ],
    refAfter: [
      /\b(?:referred\s+by|reference\s+of|reference\s+from|invited\s+by|refered\s+by|through|thanks\s+to)\s+/i,
      /(?:રેફરન્સ|રેફરેન્સ)\s+(?:છે|મળ્યો)?\s*/,
    ],
  };

  // Business name endings, to spot a firm name anywhere in the talk.
  const SUFFIX = /((?:\S+\s+){0,3}?\S*(?:textiles?|tex|fab|fabrics?|enterprises?|industries|industry|traders?|trading|creations?|fashions?|exports?|impex|corporation|agency|agencies|solutions?|infotech|technologies|tech|associates|consultancy|consultants?|studio|jewell?ers?|jewell?ery|gems|diamonds?|realty|developers?|builders?|infra|pvt\.?\s*ltd\.?|private\s+limited|llp|ltd\.?|limited|mart|store|stores|mills?|prints?|group|world|house|hub|interiors?|events?|logistics|travels?|tours?|foods?|caterers?|electricals?|electronics|motors|automobiles?|pharma|clinic|hospital|academy|classes|institute)\b\.?)/i;
  const SUFFIX_GU = /((?:\S+\s+){0,3}?\S*(?:ટેક્સટાઇલ|ટેક્સટાઈલ|ટેક્ષટાઇલ|ટેક્સ|ફેબ|ફેબ્રિક્સ|એન્ટરપ્રાઇઝ|એન્ટરપ્રાઈઝ|ઇન્ડસ્ટ્રીઝ|ઈન્ડસ્ટ્રીઝ|ટ્રેડર્સ|ટ્રેડિંગ|ક્રિએશન|ફેશન|એક્સપોર્ટ|કોર્પોરેશન|એજન્સી|સોલ્યુશન્સ|સોલ્યુશન|ઇન્ફોટેક|ટેકનોલોજી|એસોસિએટ્સ|કન્સલ્ટન્સી|સ્ટુડિયો|જ્વેલર્સ|જવેલર્સ|જ્વેલરી|ડાયમંડ|ડેવલપર્સ|બિલ્ડર્સ|પ્રાઇવેટ\s+લિમિટેડ|લિમિટેડ|માર્ટ|સ્ટોર|મિલ્સ|પ્રિન્ટ્સ|ગ્રુપ|હાઉસ|ઇન્ટીરિયર|ઇવેન્ટ્સ|લોજિસ્ટિક્સ|ટ્રાવેલ્સ|ફૂડ્સ|કેટરર્સ|ઇલેક્ટ્રિકલ્સ|મોટર્સ|ફાર્મા|ક્લિનિક|હોસ્પિટલ|એકેડેમી|ક્લાસીસ))/;
  const SUFFIX_HI = /((?:\S+\s+){0,3}?\S*(?:टेक्सटाइल|टेक्सटाईल|टेक्स|फैब|फेब|फैब्रिक्स|एंटरप्राइज|एंटरप्राइजेज|इंडस्ट्रीज|ट्रेडर्स|ट्रेडिंग|क्रिएशन|फैशन|एक्सपोर्ट|कॉर्पोरेशन|एजेंसी|सॉल्यूशंस|सॉल्यूशन|इन्फोटेक|टेक्नोलॉजी|एसोसिएट्स|कंसल्टेंसी|स्टूडियो|ज्वैलर्स|ज्वेलर्स|ज्वेलरी|डायमंड|डेवलपर्स|बिल्डर्स|प्राइवेट\s+लिमिटेड|लिमिटेड|मार्ट|स्टोर|मिल्स|प्रिंट्स|ग्रुप|हाउस|इंटीरियर|इवेंट्स|लॉजिस्टिक्स|ट्रेवल्स|ट्रैवल्स|फूड्स|केटरर्स|इलेक्ट्रिकल्स|मोटर्स|फार्मा|क्लिनिक|हॉस्पिटल|एकेडमी|क्लासेस))/;

  // Category guess from keywords anywhere in the talk.
  const CATS = [
    ['Textile / કાપડ', /textile|fabric|saree|sari|kurti|garment|yarn|weav|loom|embroider|ethnic|dress\s*material|કાપડ|ટેક્સ|ફેબ્રિક|સાડી|કુર્તી|ગાર્મેન્ટ|યાર્ન|લૂમ|વિવિંગ|એમ્બ્રોઇડરી|કપડ|कपड़ा|कपडा|टेक्सटाइल|फैब्रिक|साड़ी|साडी|कुर्ती|गारमेंट|यार्न|लूम|एम्ब्रॉयडरी|कापड/i],
    ['Diamond & Jewellery / હીરા-ઝવેરાત', /diamond|jewel|gold|silver|gems|હીરા|ડાયમંડ|જ્વેલ|જવેલ|સોના|ચાંદી|ઝવેરાત|हीरा|हीरे|डायमंड|ज्वेल|ज्वैल|सोना|चांदी/i],
    ['Real Estate & Construction / રિયલ એસ્ટેટ', /real\s*estate|property|builder|construction|developer|architect|plot|flat|પ્રોપર્ટી|બિલ્ડર|કન્સ્ટ્રક્શન|રિયલ\s*એસ્ટેટ|આર્કિટેક્ટ|ફ્લેટ|પ્લોટ|प्रॉपर्टी|प्रोपर्टी|बिल्डर|कंस्ट्रक्शन|रियल\s*एस्टेट|आर्किटेक्ट/i],
    ['Interior / ઇન્ટીરિયર', /interior|furniture|modular|ઇન્ટીરિયર|ઇન્ટિરિયર|ફર્નિચર|इंटीरियर|फर्नीचर/i],
    ['Insurance / વીમો', /insurance|lic\b|policy|ઇન્શ્યોરન્સ|ઈન્શ્યોરન્સ|વીમો|વીમા|પોલિસી|इंश्योरेंस|बीमा|पॉलिसी/i],
    ['Finance & Investment / ફાઇનાન્સ', /finance|loan|mutual\s*fund|investment|share\s*market|stock|wealth|banking|ફાઇનાન્સ|લોન|મ્યુચ્યુઅલ|ઇન્વેસ્ટમેન્ટ|શેર|फाइनेंस|लोन|म्यूचुअल|इन्वेस्टमेंट|शेयर/i],
    ['CA / Tax / Accounting', /\bca\b|chartered|accountant|accounting|gst|tax|audit|સીએ|ચાર્ટર્ડ|એકાઉન્ટ|જીએસટી|ટેક્સ\s*કન્સલ્ટ|ઓડિટ|सीए|चार्टर्ड|अकाउंट|जीएसटी|ऑडिट/i],
    ['Legal / વકીલ', /lawyer|advocate|legal|વકીલ|એડવોકેટ|लीगल|वकील|एडवोकेट/i],
    ['IT & Digital / ડિજિટલ', /software|website|web\s*design|app\s*develop|digital\s*marketing|social\s*media|\bit\b|computer|seo|સોફ્ટવેર|વેબસાઇટ|ડિજિટલ|સોશિયલ\s*મીડિયા|કમ્પ્યુટર|सॉफ्टवेयर|वेबसाइट|डिजिटल|सोशल\s*मीडिया|कंप्यूटर/i],
    ['Printing & Packaging / પ્રિન્ટિંગ', /print|packag|label|box|પ્રિન્ટ|પેકેજ|પેકેજિંગ|લેબલ|प्रिंट|पैकेजिंग|लेबल/i],
    ['Health / આરોગ્ય', /doctor|clinic|hospital|dental|dentist|physio|pharma|medical|ayurved|ડોક્ટર|ક્લિનિક|હોસ્પિટલ|ડેન્ટલ|ફિઝિયો|મેડિકલ|આયુર્વેદ|डॉक्टर|क्लिनिक|हॉस्पिटल|डेंटल|मेडिकल|आयुर्वेद/i],
    ['Travel / ટ્રાવેલ', /travel|tour|holiday|ticket|visa|ટ્રાવેલ|ટૂર|હોલિડે|ટિકિટ|વિઝા|ट्रैवल|ट्रेवल|टूर|हॉलिडे|टिकट|वीज़ा|वीजा/i],
    ['Food & Catering / ફૂડ', /food|catering|caterer|restaurant|hotel|cafe|sweet|bakery|ફૂડ|કેટરિંગ|રેસ્ટોરન્ટ|હોટલ|કાફે|મીઠાઈ|બેકરી|फूड|केटरिंग|रेस्टोरेंट|होटल|कैफे|मिठाई|बेकरी/i],
    ['Events & Photography / ઇવેન્ટ', /event|wedding|decor|photo|video|ઇવેન્ટ|વેડિંગ|ડેકોર|ફોટો|વિડિયો|इवेंट|वेडिंग|डेकोर|फोटो|वीडियो/i],
    ['Education / શિક્ષણ', /education|school|classes|coaching|academy|training|tuition|શિક્ષણ|સ્કૂલ|ક્લાસ|કોચિંગ|એકેડેમી|ટ્રેનિંગ|ट्यूशन|शिक्षा|स्कूल|क्लास|कोचिंग|एकेडमी|ट्रेनिंग/i],
    ['Electrical & Solar / ઇલેક્ટ્રિકલ', /electric|solar|wiring|light|ઇલેક્ટ્રિક|સોલાર|વાયરિંગ|इलेक्ट्रिक|सोलर|वायरिंग/i],
    ['Machinery & Engineering / મશીનરી', /machine|engineering|fabrication|spare|hardware|tools|મશીન|એન્જિનિયરિંગ|ફેબ્રિકેશન|સ્પેર|હાર્ડવેર|मशीन|इंजीनियरिंग|फैब्रिकेशन|स्पेयर|हार्डवेयर/i],
    ['Automobile / ઓટોમોબાઇલ', /auto\s*mobile|automobile|car\b|bike|vehicle|garage|ઓટોમોબાઇલ|કાર|બાઇક|ગેરેજ|ऑटोमोबाइल|कार|बाइक|गैरेज/i],
    ['Logistics & Transport / ટ્રાન્સપોર્ટ', /logistic|transport|courier|cargo|ટ્રાન્સપોર્ટ|કુરિયર|લોજિસ્ટિક|ट्रांसपोर्ट|कूरियर|लॉजिस्टिक/i],
    ['Chemicals & Plastics / કેમિકલ', /chemical|plastic|polymer|dye|કેમિકલ|પ્લાસ્ટિક|ડાય|केमिकल|प्लास्टिक/i],
  ];

  function guessCategory(t) {
    let best = '', score = 0;
    for (const [label, re] of CATS) {
      const g = new RegExp(re.source, 'gi');
      const n = (t.match(g) || []).length;
      if (n > score) { score = n; best = label; }
    }
    return best;
  }

  function phone(t) {
    const joined = t.replace(/(\d)[\s-]+(?=\d)/g, '$1');
    const m = joined.match(/(?:\+?91)?([6-9]\d{9})(?!\d)/);
    return m ? m[1] : '';
  }

  function capWords(s) {
    return s.replace(/\b([a-z])([a-z]*)/g, (m, a, b) => (m === 'and' || m === 'of' ? m : a.toUpperCase() + b));
  }

  function extract(raw) {
    const t = ' ' + norm(raw) + ' ';
    const res = { name: '', business: '', category: '', work: '', referredBy: '', mobile: '' };

    // Name
    res.name = first(...R.name.map((re) => after(t, re, 4)));
    if (!res.name) {
      for (const re of R.nameSelf) {
        const m = re.exec(t);
        if (m && m[1]) { const v = tidy(words(m[1])); if (v && v.split(' ').length <= 3) { res.name = v; break; } }
      }
    }

    // Business name
    res.business = first(
      ...R.bizAfter.map((re) => after(t, re, 5)),
      ...R.bizBefore.map((re) => before(t, re, 4)),
    );
    if (!res.business) {
      const NAMEW = /^(?:નામ|नाम|naam|name|nam)$/i;
      for (const re of [SUFFIX, SUFFIX_GU, SUFFIX_HI]) {
        const m = re.exec(t);
        if (!m) continue;
        const head = t.slice(0, m.index + m[0].length).split(/[,.;!?।|\n]/).pop();
        const w = words(head), out = [];
        for (let i = w.length - 1; i >= 0 && out.length < 4; i--) {
          const lw = cleanWord(w[i]).toLowerCase();
          if (out.length && (STOP.has(lw) || NAMEW.test(lw))) break;
          out.unshift(w[i]);
        }
        const v = tidy(out); if (v) { res.business = v; break; }
      }
    }

    // What they do
    const GENERIC = /^(?:નું|નો|ની|નાં|ના|का|की|के|नु|नो|नुं|ka|ki|ke|nu|no|ni)?\s*(?:કામ|બિઝનેસ|ધંધો|વેપાર|काम|बिजनेस|बिज़नेस|धंधा|धंधो|व्यापार|व्यवसाय|kaam|kam|business|dhandha|dhandho|vyapar)$/i;
    res.work = first(
      ...R.work.map((re) => {
        const m = re.exec(t); if (!m) return '';
        const head = before(t, re, 5, true); if (!head) return '';
        const kind = m[0].trim().replace(/^(?:નું|નો|ની|નાં|ના|का|की|के|नु|नो|नुं|ka|ki|ke|nu|no|ni)\s*/i, '');
        return GENERIC.test(m[0].trim()) ? head : head + ' ' + kind;
      }),
      ...R.workAfter.map((re) => after(t, re, 6, true)),
    ).trim();

    // Category: spoken category first, else keyword guess
    const spoken = first(...R.category.map((re) => after(t, re, 4)));
    res.category = spoken ? spoken : guessCategory(t);

    // Referred by
    res.referredBy = first(
      ...R.ref.map((re) => before(t, re, 3)),
      ...R.refAfter.map((re) => after(t, re, 3)),
      ...R.refBetween.map((re) => { const m = re.exec(t); return m ? tidy(words(m[1]).map((w, i, a) => i === a.length - 1 ? unglue(cleanWord(w)) : w)) : ''; }),
    );

    res.mobile = phone(t);

    for (const k of Object.keys(res)) res[k] = capWords(res[k]);
    return res;
  }

  // ---------- speech clean-up ----------
  // Android Chrome sends each result again, longer each time ("મારું", "મારું નામ", "મારું નામ નીરવ").
  const key = (x) => norm(x).toLowerCase().replace(/[^\p{L}\p{M}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim();
  function mergeParts(parts) {
    const out = [];
    for (let t of parts) {
      t = norm(t); if (!t) continue;
      const k = key(t), last = out.length ? key(out[out.length - 1]) : '';
      if (last && k.startsWith(last)) out[out.length - 1] = t;      // longer version of the last one
      else if (last && last.startsWith(k)) continue;                  // shorter repeat
      else if (out.some((o) => key(o) === k)) continue;               // exact repeat
      else out.push(t);
    }
    return out.reduce((a, b) => joinOverlap(a, b), '');
  }
  // Join two pieces, dropping the words the second repeats from the end of the first.
  function joinOverlap(a, b) {
    a = norm(a); b = norm(b);
    if (!a) return b; if (!b) return a;
    const ka = key(a), kb = key(b);
    if (kb.startsWith(ka)) return b;
    if (ka.endsWith(kb) || ka.includes(kb)) return a;
    const wa = a.split(' '), wb = b.split(' ');
    for (let n = Math.min(wa.length, wb.length); n > 0; n--) {
      if (key(wa.slice(-n).join(' ')) === key(wb.slice(0, n).join(' '))) return wa.concat(wb.slice(n)).join(' ');
    }
    return a + ' ' + b;
  }
  // "મારું મારું મારું નામ મારું નામ" -> "મારું નામ"
  function collapseRepeats(text) {
    let w = norm(text).split(' ').filter(Boolean), changed = true;
    w = w.filter((x, i) => !(i >= 1 && key(x) === key(w[i - 1]) && (key(w[i + 1] || '') === key(x) || key(w[i - 2] || '') === key(x))));
    while (changed) {
      changed = false;
      for (let n = Math.min(12, Math.floor(w.length / 2)); n >= 1; n--) {
        for (let i = 0; i + 2 * n <= w.length; i++) {
          if (/[,.;!?।]$/.test(w[i + n - 1])) continue;                 // a comma between them: said on purpose
          if (n === 1 && key(w[i + 2] || '') !== key(w[i])) continue;      // one word twice can be real ("વિશાલ વિશાલ ફેશન")
          if (key(w.slice(i, i + n).join(' ')) === key(w.slice(i + n, i + 2 * n).join(' '))) { w.splice(i + n, n); changed = true; i--; }
        }
      }
    }
    return w.join(' ');
  }
  // Drop a piece that only repeats the start of a later, longer piece.
  function cleanSpeech(text) {
    let t = collapseRepeats(text);
    t = t.split(' ').filter((w, i, a) => !(i + 1 < a.length && Array.from(key(w)).length >= 4 && !/[,.;!?।]$/.test(w) && key(a[i + 1]).startsWith(key(w)) && key(a[i + 1]) !== key(w))).join(' ');
    const w = t.split(' ');
    for (let n = Math.floor(w.length / 2); n >= 2; n--) {
      for (let i = 0; i + n <= w.length; i++) {
        const k = key(w.slice(i, i + n).join(' '));
        const rest = key(w.slice(i + n).join(' '));
        const nxt = w.slice(i + n, i + 2 * n).map(key), cur = w.slice(i, i + n).map(key);
        const grows = nxt.length === n && cur.every((c, j) => (j < n - 1 ? nxt[j] === c : nxt[j].startsWith(c)));
        if (rest.startsWith(k + ' ') || rest === k || grows) { w.splice(i, n); return cleanSpeech(w.join(' ')); }
      }
    }
    return t;
  }

  const api = { extract, guessCategory, norm, mergeParts, joinOverlap, collapseRepeats, cleanSpeech, CATEGORIES: CATS.map((c) => c[0]) };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PBNExtract = api;
})(typeof window !== 'undefined' ? window : globalThis);
