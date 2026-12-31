// Headsmith — professional AI headshots from your selfies, like Aragon / HeadshotPro.
// A customer uploads 8–12 selfies, picks a pack and styles, pays once; a small personal model of their face is trained
// on fal.ai and then used to make studio-quality headshots in every chosen style. Zero dependencies: Node 18+.
//
//   PUBLIC_URL          public address, e.g. https://headsmith.shipvolta.com (fal downloads the selfies zip from here)
//   FAL_KEY             fal.ai key (training + generation). Without it the app runs in demo mode (no AI, no cost).
//   STRIPE_SECRET_KEY   one-time payments with Stripe Checkout; CURRENCY (default usd)
//   FREE_ORDERS=1       skip payment for everyone (local testing only)
//   TEST_EMAILS         comma-separated emails whose orders skip payment and make only 4 photos (cheap real AI test)
const http = require('http'), crypto = require('crypto'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const PORT = process.env.PORT || 3000, DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data'), PUB = path.join(__dirname, 'public');
const UP = path.join(DATA_DIR, 'up'), OUT = path.join(DATA_DIR, 'out'); for (const d of [DATA_DIR, UP, OUT]) fs.mkdirSync(d, { recursive: true });
const PUBLIC_URL = (process.env.PUBLIC_URL || '').replace(/\/$/, ''), FAL = process.env.FAL_KEY || '', STRIPE = process.env.STRIPE_SECRET_KEY || '', CURRENCY = (process.env.CURRENCY || 'usd').toLowerCase();
const FREE = process.env.FREE_ORDERS === '1', TESTERS = new Set((process.env.TEST_EMAILS || '').toLowerCase().split(',').map(x => x.trim()).filter(Boolean)), FAL_API = process.env.FAL_API || 'https://queue.fal.run/';

// e-mail through Resend (optional): password resets and "your photos are ready"
const RESEND = process.env.RESEND_API_KEY || '', MAIL_FROM = process.env.MAIL_FROM || 'Headsmith <onboarding@resend.dev>';
async function mail(to, subject, title, text, btn) { if (!RESEND || !to) return false; const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const html = `<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#14120c"><h2 style="margin:0 0 12px">${esc(title)}</h2><p style="line-height:1.5">${esc(text)}</p>${btn ? `<p style="margin:24px 0"><a href="${btn[1]}" style="background:#f3c96b;color:#14120c;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:700">${esc(btn[0])}</a></p>` : ''}<p style="color:#777;font-size:12px">Headsmith · professional AI headshots</p></div>`;
  try { const r = await fetch(process.env.RESEND_API || 'https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + RESEND, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: MAIL_FROM, to: [to], subject, html }), signal: AbortSignal.timeout(10000) }); return r.ok; } catch (e) { return false; } }
const PACKS = { starter: { name: 'Starter', price: 29, photos: 40, styles: 4 }, pro: { name: 'Professional', price: 39, photos: 100, styles: 10 , popular: true }, exec: { name: 'Executive', price: 59, photos: 200, styles: 20 } };
// each style: what to wear and where, written for the image model
const STYLES = {
  corporate: ['Corporate grey', 'wearing a tailored charcoal suit, plain soft grey studio backdrop, classic corporate headshot lighting'],
  office: ['Bright office', 'wearing a smart navy blazer, modern bright office with large windows softly blurred behind'],
  studiow: ['Studio white', 'wearing a crisp white shirt and dark jacket, clean pure white studio background, high-key light'],
  studiob: ['Studio black', 'wearing a black turtleneck, deep black studio background, dramatic rim light'],
  outdoor: ['Outdoor park', 'wearing a light smart-casual jacket, green park with soft bokeh behind, golden hour light'],
  city: ['City street', 'wearing a camel coat, elegant city street softly blurred behind, overcast flattering light'],
  startup: ['Tech startup', 'wearing a plain t-shirt under an open overshirt, modern startup office with plants and wood, natural light'],
  doctor: ['Doctor', 'wearing a white medical coat over a light blue shirt, bright clinic corridor softly blurred behind'],
  lawyer: ['Lawyer', 'wearing a dark suit and tie, wooden bookshelf with law books softly blurred behind, warm light'],
  estate: ['Real estate', 'wearing a smart blazer, bright modern living room with large windows softly blurred behind'],
  creative: ['Creative', 'wearing a stylish denim jacket, colourful painted studio wall behind, soft daylight'],
  cafe: ['Casual café', 'wearing a knit sweater, cosy café interior softly blurred behind, warm window light'],
  library: ['Library', 'wearing a cardigan over a collared shirt, library shelves softly blurred behind, warm light'],
  beige: ['Warm beige', 'wearing a cream knit top, warm beige seamless studio backdrop, soft beauty light'],
  blue: ['Navy backdrop', 'wearing a light grey suit, deep navy blue studio backdrop, classic headshot light'],
  terrace: ['Rooftop terrace', 'wearing a linen shirt, rooftop terrace with city skyline softly blurred, sunset light'],
  conference: ['Speaker', 'wearing a smart blazer, conference stage with soft lights blurred behind, event photography'],
  linkedin: ['LinkedIn classic', 'wearing a smart shirt and blazer, soft gradient light-grey backdrop, friendly approachable expression'],
  chef: ['Chef', 'wearing a white chef jacket, professional restaurant kitchen softly blurred behind'],
  fitness: ['Fitness coach', 'wearing a fitted athletic top, bright modern gym softly blurred behind, energetic light'],
};

// "Design your own" (like Aragon's custom prompts): the customer picks an outfit and a background for 4 more photos
const OUTFITS = { suit: 'a tailored dark suit and white shirt', blazer: 'a smart navy blazer over a light shirt', shirt: 'a crisp white button-down shirt', turtleneck: 'a black turtleneck', knit: 'a soft cream knit sweater', denim: 'a casual denim jacket', tee: 'a plain t-shirt', coat: 'a camel wool coat', dress: 'an elegant dark dress', medical: 'a white medical coat', chef: 'a white chef jacket', hoodie: 'a smart minimal hoodie' };
const BACKS = { grey: 'plain soft grey studio backdrop', white: 'clean white studio background', black: 'deep black studio background', navy: 'deep navy studio backdrop', beige: 'warm beige seamless backdrop', office: 'modern bright office softly blurred', park: 'green park with soft bokeh, golden hour', city: 'city street softly blurred, overcast light', library: 'library shelves softly blurred, warm light', cafe: 'cosy café softly blurred, window light', beach: 'sunny beach softly blurred', brick: 'exposed brick wall, soft light' };
const CUSTOM_SETS = 2, BG_EDITS = 6; // AI background changes on one chosen photo, per order

// ---------- storage ----------
const DB_FILE = path.join(DATA_DIR, 'db.json');
let db = { users: {}, sessions: {}, orders: {}, teams: {} };
try { db = { ...db, ...JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) }; } catch (_) {}
let saveT; const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { fs.writeFileSync(DB_FILE + '.tmp', JSON.stringify(db)); fs.renameSync(DB_FILE + '.tmp', DB_FILE); }, 150); };

// write pending changes before a redeploy or restart stops the server
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { try { clearTimeout(saveT); fs.writeFileSync(DB_FILE, JSON.stringify(db)); } catch (_) {} process.exit(0); });
const hash = (pw, salt = crypto.randomBytes(16).toString('hex')) => salt + ':' + crypto.scryptSync(pw, salt, 32).toString('hex');
const checkPw = (pw, h) => { const [salt, x] = String(h).split(':'); if (!salt || !x) return false; return crypto.timingSafeEqual(Buffer.from(x, 'hex'), Buffer.from(crypto.scryptSync(pw, salt, 32).toString('hex'), 'hex')); };
const id = (n = 9) => crypto.randomBytes(n).toString('base64url').replace(/[-_]/g, 'x');
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, n);

// ---------- a stored (no compression) zip, enough for fal to read the selfies ----------
const CRC = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
const crc32 = b => { let c = -1; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function zip(files) { const parts = [], central = []; let off = 0;
  for (const { name, data } of files) { const nm = Buffer.from(name), c = crc32(data), h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt32LE(c, 14); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(nm.length, 26);
    parts.push(h, nm, data); const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt32LE(c, 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE(off, 42); central.push(ch, nm); off += 30 + nm.length + data.length; }
  const cd = Buffer.concat(central), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cd, end]); }

// ---------- fal ----------
// job: an already-submitted request ({status_url, response_url}) to keep waiting for, e.g. after a server restart;
// onSubmit(job) is told about a new request so it can be saved and picked up again instead of paying twice
// When fal says the account is out of balance, stop taking payments for a while, so nobody pays for photos we cannot make
let AI_DOWN = 0; const aiPaused = () => Date.now() - AI_DOWN < 6 * 3600e3;
const balanceErr = (status, txt) => status === 402 || status === 403 || /exhausted balance|user is locked|insufficient|balance/i.test(txt || '');
async function falRun(model, input, onStatus, job, onSubmit) {
  let j = job && job.status_url && job.response_url ? job : null;
  if (j) { try { const t = await fetch(j.status_url, { headers: { Authorization: 'Key ' + FAL } }); if (!t.ok) j = null; } catch (_) { j = null; } } // gone: start again
  if (!j) { const r = await fetch(FAL_API + model, { method: 'POST', headers: { Authorization: 'Key ' + FAL, 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    j = await r.json().catch(() => ({})); if (!r.ok) { const d = (j.detail && JSON.stringify(j.detail).slice(0, 200)) || 'AI service error'; if (balanceErr(r.status, d)) { AI_DOWN = Date.now(); console.error('fal: out of balance — checkout paused'); } else AI_DOWN = AI_DOWN && Date.now() - AI_DOWN > 6 * 3600e3 ? 0 : AI_DOWN; throw new Error(d); }
    AI_DOWN = 0; onSubmit && onSubmit({ status_url: j.status_url, response_url: j.response_url }); }
  for (let i = 0; i < 1200; i++) { await new Promise(ok => setTimeout(ok, i < 3 ? 1500 : i < 8 ? 3000 : 6000));
    const s = await (await fetch(j.status_url, { headers: { Authorization: 'Key ' + FAL } })).json(); onStatus && onStatus(s);
    if (s.status === 'COMPLETED') { const o = await fetch(j.response_url, { headers: { Authorization: 'Key ' + FAL } }); const out = await o.json(); if (!o.ok) throw new Error('AI job failed'); return out; }
    if (s.status === 'FAILED' || s.error) throw new Error('AI job failed: ' + JSON.stringify(s.error || s.status).slice(0, 300)); }
  throw new Error('AI job took too long');
}
const WORD = { man: 'man', woman: 'woman', person: 'person' };
const ACTIVE = new Set(); // orders being worked on by this process (never saved, so a restart picks them up again)
async function runOrder(o) {
  if (ACTIVE.has(o.id)) return; ACTIVE.add(o.id); const base = o.test ? { ...PACKS[o.pack], photos: 4 } : PACKS[o.pack], bonus = o.bonus || { n: 0 }, pack = { ...base, photos: base.photos + bonus.n }, per0 = Math.ceil(base.photos / o.styles.length); // test orders: 4 photos only
  const step = (status, extra = {}) => { Object.assign(o, { status, ...extra, updated: Date.now() }); save(); };
  try {
    const dir = path.join(OUT, o.id); fs.mkdirSync(dir, { recursive: true });
    if (!FAL) { // demo: no AI, the result gallery is built from the customer's own photos so the whole flow can be tried
      step('training', { progress: 10 }); await new Promise(r => setTimeout(r, 1200)); step('generating', { progress: 40 });
      const ups = o.photos; o.results = [];
      for (let k = 0; k < Math.min(pack.photos, 12); k++) { const src = path.join(UP, o.id, ups[k % ups.length]), name = `r${k}.jpg`; fs.copyFileSync(src, path.join(dir, name)); o.results.push({ file: name, style: o.styles[k % o.styles.length] }); }
      return step('done', { progress: 100, finished: Date.now(), demo: true });
    }
    if (!o.lora) {
      step('training', { progress: 5 });
      const t = await falRun('fal-ai/flux-lora-fast-training', { images_data_url: `${PUBLIC_URL}/zip/${o.id}/${o.zipKey}.zip`, trigger_word: 'TOK', create_masks: true, steps: 1000, is_style: false },
        s => { if (s.status === 'IN_PROGRESS' && o.progress < 45) { o.progress += 1; save(); } }, o.trainJob, jb => { o.trainJob = jb; save(); });
      if (!t.diffusers_lora_file || !t.diffusers_lora_file.url) throw new Error('Training gave no model');
      o.lora = t.diffusers_lora_file.url; step('generating', { progress: 50 });
    }
    o.results = o.results || [];
    for (const st of o.styles) {
      let have = o.results.filter(r => r.style === st).length; const per = per0 + (bonus.style === st ? bonus.n : 0);
      while (have < per && o.results.length < pack.photos) {
        const n = Math.min(4, per - have), prompt = `professional headshot photo of TOK ${WORD[o.gender] || 'person'}, ${STYLES[st][1]}, head and shoulders, eyes looking straight into the camera lens, natural confident smile, true natural skin tone, sharp focus on the eyes, crisp detailed hair, realistic skin texture with pores, professional studio lighting, shot on a full-frame camera with an 85mm lens, high resolution, photorealistic`;
        const gen = () => falRun('fal-ai/flux-lora', { prompt, loras: [{ path: o.lora, scale: 1 }], image_size: { width: 896, height: 1152 }, num_inference_steps: 32, guidance_scale: 3.5, num_images: n, enable_safety_checker: true, output_format: 'jpeg' });
        let g; for (let t = 0; ; t++) { try { g = await gen(); break; } catch (e) { console.error('generate', o.id, 'try', t + 1, e.message); if (t >= 2) throw e; await new Promise(r => setTimeout(r, 8000)); } } // AI hiccups: try again before failing the order
        // 2x HD upscale (crisp hair and eyes), all photos of the batch at once; keep the original if one fails
        const ups = await Promise.all((g.images || []).map(im => falRun('fal-ai/esrgan', { image_url: im.url, scale: 2, model: 'RealESRGAN_x4plus', output_format: 'jpeg' })
          .then(u => (u.image && u.image.url) || im.url).catch(e => { console.error('upscale', o.id, e.message); return im.url; })));
        for (const url of ups) { const buf = Buffer.from(await (await fetch(url)).arrayBuffer()), name = `r${o.results.length}.jpg`; fs.writeFileSync(path.join(dir, name), buf); o.results.push({ file: name, style: st }); }
        have += n; o.progress = 50 + Math.round(o.results.length / pack.photos * 50); save();
      }
    }
    step('done', { progress: 100, finished: Date.now() });
    if (!o.mailed) { o.mailed = true; save(); mail(o.user, o.bonus ? 'Your extra headshots are ready' : 'Your headshots are ready', 'Your photos are ready', `${o.results.length} new photos of you are waiting. Pick your favourites and download them in full size.`, ['See my photos', (PUBLIC_URL || '') + '/order/' + o.id]); }
  } catch (e) { console.error('order', o.id, e.message); step('failed', { error: 'Something went wrong while making your photos. We have been told and will fix it, or refund you.' }); }
  finally { ACTIVE.delete(o.id); save(); }
}
async function runCustom(o, c) {
  if (ACTIVE.has(o.id)) return; ACTIVE.add(o.id); const dir = path.join(OUT, o.id); fs.mkdirSync(dir, { recursive: true });
  try {
    if (!FAL) { for (let k = 0; k < 4; k++) { const name = `c${o.results.length}.jpg`; fs.copyFileSync(path.join(dir, o.results[k % o.results.length].file), path.join(dir, name)); o.results.push({ file: name, style: 'custom', look: c.label }); } }
    else { const prompt = `professional headshot photo of TOK ${WORD[o.gender] || 'person'}, wearing ${OUTFITS[c.outfit]}, ${BACKS[c.back]}, head and shoulders, eyes looking straight into the camera lens, natural confident smile, true natural skin tone, sharp focus, 85mm lens, high detail`;
      const g = await falRun('fal-ai/flux-lora', { prompt, loras: [{ path: o.lora, scale: 1 }], image_size: { width: 896, height: 1152 }, num_inference_steps: 32, guidance_scale: 3.5, num_images: 4, enable_safety_checker: true, output_format: 'jpeg' });
      const ups = await Promise.all((g.images || []).map(im => falRun('fal-ai/esrgan', { image_url: im.url, scale: 2, model: 'RealESRGAN_x4plus', output_format: 'jpeg' }).then(u => (u.image && u.image.url) || im.url).catch(() => im.url)));
      for (const url of ups) { const buf = Buffer.from(await (await fetch(url)).arrayBuffer()), name = `c${o.results.length}.jpg`; fs.writeFileSync(path.join(dir, name), buf); o.results.push({ file: name, style: 'custom', look: c.label }); } }
    c.done = Date.now(); delete o.customPending; Object.assign(o, { status: 'done', progress: 100, updated: Date.now() });
  } catch (e) { console.error('custom', o.id, e.message); c.error = 'failed'; o.custom = o.custom.filter(x => x !== c); delete o.customPending; Object.assign(o, { status: 'done', progress: 100, notice: 'Your new style could not be made this time. You can try again.' }); }
  finally { ACTIVE.delete(o.id); save(); }
}
// pick up paid orders that were running when the server restarted
setTimeout(() => { for (const o of Object.values(db.orders)) {
  if (o.customPending) { const c = (o.custom || []).find(x => !x.done); if (c) { runCustom(o, c); continue; } }
  if (['paid', 'training', 'generating'].includes(o.status)) runOrder(o);
  else if (o.status === 'failed' && o.lora && (o.retried || 0) < 2) { o.retried = (o.retried || 0) + 1; o.error = ''; o.status = 'generating'; save(); runOrder(o); } // face already learnt: finish the photos
} }, 2000);
// privacy: selfies are deleted 7 days after the photos are ready
setInterval(() => { for (const o of Object.values(db.orders)) if (o.finished && Date.now() - o.finished > 7 * 864e5 && o.photos.length) { fs.rmSync(path.join(UP, o.id), { recursive: true, force: true }); o.photos = []; save(); } }, 36e5);

async function stripe(p, form) { const r = await fetch((process.env.STRIPE_API || 'https://api.stripe.com/v1/') + p, { method: form ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + STRIPE, ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) }, body: form ? new URLSearchParams(form) : undefined });
  const j = await r.json(); if (!r.ok) throw new Error((j.error && j.error.message) || 'Payment provider error'); return j; }

// ---------- http ----------
const MIME = { '.xml': 'application/xml; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const send = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
const base = req => PUBLIC_URL || ((req.headers['x-forwarded-proto'] || 'http') + '://' + req.headers.host);
const rate = new Map(); const limited = (k, max, ms) => { const a = (rate.get(k) || []).filter(t => Date.now() - t < ms); if (a.length >= max) return true; a.push(Date.now()); rate.set(k, a); return false; };
// ---------- teams: a company buys headshots for its people, all in the same look; each person joins with a link ----------
const TEAM_PRICE = +(process.env.TEAM_PRICE || 29), TEAM_PACK = 'starter';
const teamPrice = n => { const off = n >= 25 ? 0.2 : n >= 10 ? 0.1 : 0; return { each: Math.round(TEAM_PRICE * (1 - off) * 100) / 100, off, total: Math.round(TEAM_PRICE * (1 - off) * n * 100) / 100 }; };
const teamOut = (t, req) => { const members = Object.values(db.orders).filter(o => o.team === t.id); return { id: t.id, name: t.name, seats: t.seats, styles: t.styles, status: t.status, created: t.created, price: teamPrice(t.seats), link: t.status === 'paid' ? base(req) + '/join/' + t.code : '',
  members: members.map(o => ({ email: o.user, status: o.status, progress: o.progress || 0, photos: o.photos.length, results: o.status === 'done' ? (o.results || []).filter(r => r.fav).concat((o.results || []).filter(r => !r.fav)).slice(0, 8).map(r => `/img/${o.id}/${r.file}`) : [], favs: (o.results || []).filter(r => r.fav).length })), left: Math.max(0, t.seats - members.length) }; };
const pubOrder = o => ({ bgLeft: o.status === 'done' && Date.now() - (o.finished || 0) < 30 * 864e5 ? BG_EDITS - (o.bgEdits || 0) : 0, team: o.team ? (db.teams[o.team] || {}).name || 'Your team' : '', notice: o.notice || '', customLeft: o.lora && o.status === 'done' && Date.now() - (o.finished || 0) < 30 * 864e5 ? CUSTOM_SETS - (o.custom || []).length : 0, redo: !o.bonus && !!o.lora && o.status === 'done', redoStyle: o.bonus ? o.bonus.style : '', test: !!o.test, id: o.id, pack: o.pack, styles: o.styles, gender: o.gender, status: o.status, progress: o.progress || 0, photos: o.photos.length, created: o.created, finished: o.finished || 0, error: o.error || '', demo: !!o.demo, paidAt: o.paidAt || 0,
  results: (o.results || []).map(r => ({ url: `/img/${o.id}/${r.file}`, style: r.style, fav: !!r.fav })), thumbs: o.photos.slice(0, 12).map(f => `/up/${o.id}/${f}`) });

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x'), p = url.pathname, ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',')[0].trim();
  try {
    let m;
    // results and selfies: only reachable with the order's long random id (and the selfie zip with its own key, for fal)
    if ((m = p.match(/^\/(img|up)\/([\w]+)\/(r?\d+\.jpg|[\w]+\.jpg)$/))) { const o = db.orders[m[2]]; const f = path.join(m[1] === 'img' ? OUT : UP, m[2], m[3]);
      if (!o || !fs.existsSync(f)) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=86400', ...(url.searchParams.get('dl') ? { 'Content-Disposition': `attachment; filename="headshot-${m[3]}"` } : {}) }); return fs.createReadStream(f).pipe(res); }
    if ((m = p.match(/^\/zip\/([\w]+)\/([\w]+)\.zip$/))) { const o = db.orders[m[1]]; if (!o || o.zipKey !== m[2] || !o.photos.length) { res.writeHead(404); return res.end(); }
      const files = o.photos.map((f, i) => ({ name: `photo${i + 1}.jpg`, data: fs.readFileSync(path.join(UP, o.id, f)) })); const z = zip(files); res.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Length': z.length }); return res.end(z); }

    if (p.startsWith('/api/')) {
      let raw = ''; for await (const c of req) { raw += c; if (raw.length > 8e6) return send(res, 413, { error: 'That photo is too big.' }); }
      let b = {}; try { b = raw ? JSON.parse(raw) : {}; } catch (_) { return send(res, 400, { error: 'Bad request' }); }
      const M = (method, re) => req.method === method && (typeof re === 'string' ? p === re : (m = p.match(re)));
      const tok = (req.headers.authorization || '').replace(/^Bearer /, ''), s = db.sessions[tok], me = s && db.users[s.user];
      if (M('GET', '/api/info')) return send(res, 200, { team: { price: TEAM_PRICE, pack: TEAM_PACK }, paused: aiPaused(), tester: !!(me && TESTERS.has(me.email)), packs: PACKS, styles: Object.fromEntries(Object.entries(STYLES).map(([k, v]) => [k, v[0]])), outfits: Object.keys(OUTFITS), backs: Object.keys(BACKS), currency: CURRENCY, payments: !!STRIPE || FREE, demo: !FAL });
      // forgot password: e-mail a one-hour link (same answer whether or not the account exists)
      if (M('POST', '/api/forgot')) {
        if (limited('forgot:' + ip, 5, 36e5)) return send(res, 429, { error: 'Too many tries. Wait a while and try again.' });
        if (!RESEND) return send(res, 400, { error: 'Password reset by e-mail is not switched on yet. Contact support.' });
        const email = clean(b.email, 120).toLowerCase();
        if (db.users[email]) { const t = id(24); db.resets = db.resets || {}; for (const [k, v] of Object.entries(db.resets)) if (Date.now() - v.at > 36e5 || v.user === email) delete db.resets[k]; db.resets[t] = { user: email, at: Date.now() }; save();
          mail(email, 'Reset your Headsmith password', 'Reset your password', 'Someone (hopefully you) asked to reset your Headsmith password. The link works for 1 hour. If it was not you, ignore this e-mail.', ['Choose a new password', base(req) + '/reset?t=' + t]); }
        return send(res, 200, { ok: true });
      }
      if (M('POST', '/api/reset')) {
        const r = (db.resets || {})[String(b.t || '')]; if (!r || Date.now() - r.at > 36e5 || !db.users[r.user]) return send(res, 400, { error: 'This link has expired. Ask for a new one.' });
        const pw = String(b.password || ''); if (pw.length < 8) return send(res, 400, { error: 'Use at least 8 characters for your password.' });
        db.users[r.user].pw = hash(pw); delete db.resets[String(b.t)]; for (const [k, v] of Object.entries(db.sessions)) if (v.user === r.user) delete db.sessions[k];
        const t = id(24); db.sessions[t] = { user: r.user, at: Date.now() }; save(); return send(res, 200, { token: t, user: { email: r.user } });
      }
      if (M('POST', '/api/register') || M('POST', '/api/login')) {
        if (limited('auth:' + ip, 20, 6e5)) return send(res, 429, { error: 'Too many tries. Wait a few minutes.' });
        const email = clean(b.email, 120).toLowerCase(), pw = String(b.password || '');
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return send(res, 400, { error: 'Enter a valid email.' });
        if (p === '/api/register') { if (pw.length < 8) return send(res, 400, { error: 'Use at least 8 characters for your password.' }); if (db.users[email]) return send(res, 409, { error: 'That email already has an account. Sign in instead.' }); db.users[email] = { email, pw: hash(pw), created: Date.now() }; }
        else if (!db.users[email] || !checkPw(pw, db.users[email].pw)) return send(res, 401, { error: 'Wrong email or password. Forgot it? Use "Forgot password" below.' });
        const t = id(24); db.sessions[t] = { user: email, at: Date.now() }; save(); return send(res, 200, { token: t, user: { email } });
      }
      if ((m = M('GET', /^\/api\/join\/(\w+)$/))) { const t = Object.values(db.teams).find(x => x.code === m[1] && x.status === 'paid'); if (!t) return send(res, 404, { error: 'This invite link is not valid. Ask your team admin for a new one.' });
        const used = Object.values(db.orders).filter(o => o.team === t.id).length; return send(res, 200, { name: t.name, styles: t.styles.map(k => STYLES[k][0]), left: Math.max(0, t.seats - used), photos: PACKS[TEAM_PACK].photos }); }
      if (!me) return send(res, 401, { error: 'Please sign in.' });
      if (M('GET', '/api/teams')) return send(res, 200, { teams: Object.values(db.teams).filter(t => t.admin === me.email).sort((a, c) => c.created - a.created).map(t => teamOut(t, req)), price: TEAM_PRICE });
      if (M('POST', '/api/teams')) { const seats = Math.max(3, Math.min(500, Math.round(+b.seats || 0))), styles = [...new Set((b.styles || []).filter(x => STYLES[x]))].slice(0, PACKS[TEAM_PACK].styles);
        if (!clean(b.name, 80)) return send(res, 400, { error: 'Give your team a name.' }); if (!styles.length) return send(res, 400, { error: 'Pick at least one style for the whole team.' });
        const t = { id: id(10), code: id(10), admin: me.email, name: clean(b.name, 80), seats, styles, status: 'draft', created: Date.now() }; db.teams[t.id] = t; save(); return send(res, 200, { team: teamOut(t, req) }); }
      if ((m = M('POST', /^\/api\/teams\/(\w+)\/checkout$/))) { const t = db.teams[m[1]]; if (!t || t.admin !== me.email) return send(res, 404, { error: 'Not found' }); if (t.status !== 'draft') return send(res, 400, { error: 'Already paid.' });
        if (FREE || TESTERS.has(me.email)) { t.status = 'paid'; t.paidAt = Date.now(); if (!FREE) t.test = true; save(); return send(res, 200, { url: '/team?t=' + t.id }); }
        if (!STRIPE) return send(res, 400, { error: 'Payments are being set up. Please check back soon.' }); const pr = teamPrice(t.seats);
        try { const j = await stripe('checkout/sessions', { mode: 'payment', success_url: base(req) + `/team?t=${t.id}&paid={CHECKOUT_SESSION_ID}`, cancel_url: base(req) + '/team', customer_email: me.email, 'metadata[team]': t.id,
            'line_items[0][quantity]': String(t.seats), 'line_items[0][price_data][currency]': CURRENCY, 'line_items[0][price_data][unit_amount]': String(Math.round(pr.each * 100)), 'line_items[0][price_data][product_data][name]': `Headsmith Teams: headshots for ${t.name} (per person, ${PACKS[TEAM_PACK].photos} photos each)` });
          return send(res, 200, { url: j.url }); } catch (e) { return send(res, 502, { error: e.message }); } }
      if ((m = M('POST', /^\/api\/teams\/(\w+)\/confirm$/))) { const t = db.teams[m[1]]; if (!t || t.admin !== me.email) return send(res, 404, { error: 'Not found' }); if (t.status !== 'draft') return send(res, 200, { team: teamOut(t, req) });
        try { const j = await stripe('checkout/sessions/' + encodeURIComponent(clean(b.session, 200))); if (j.payment_status !== 'paid' || (j.metadata || {}).team !== t.id) return send(res, 400, { error: 'That payment is not complete.' });
          t.status = 'paid'; t.paidAt = Date.now(); t.stripe = j.id; save(); return send(res, 200, { team: teamOut(t, req) }); } catch (e) { return send(res, 502, { error: e.message }); } }
      if ((m = M('POST', /^\/api\/join\/(\w+)$/))) { const t = Object.values(db.teams).find(x => x.code === m[1] && x.status === 'paid'); if (!t) return send(res, 404, { error: 'This invite link is not valid. Ask your team admin for a new one.' });
        const mine = Object.values(db.orders).find(o => o.team === t.id && o.user === me.email); if (mine) return send(res, 200, { order: pubOrder(mine) });
        if (Object.values(db.orders).filter(o => o.team === t.id).length >= t.seats) return send(res, 400, { error: 'All the places in this team are taken. Ask your team admin to add more.' });
        const o = { id: id(12), zipKey: id(12), user: me.email, pack: TEAM_PACK, styles: t.styles.slice(), gender: '', photos: [], status: 'draft', created: Date.now(), team: t.id }; db.orders[o.id] = o; save(); return send(res, 200, { order: pubOrder(o) }); }
      const own = oid => { const o = db.orders[oid]; return o && o.user === me.email ? o : null; };
      if (M('GET', '/api/orders')) return send(res, 200, { orders: Object.values(db.orders).filter(o => o.user === me.email).sort((a, c) => c.created - a.created).map(pubOrder), email: me.email });
      if (M('POST', '/api/orders')) { const pack = PACKS[b.pack] ? b.pack : 'pro'; const draft = Object.values(db.orders).find(o => o.user === me.email && o.status === 'draft' && !o.team);
        if (draft) { draft.pack = pack; save(); return send(res, 200, { order: pubOrder(draft) }); }
        const o = { id: id(12), zipKey: id(12), user: me.email, pack, styles: [], gender: '', photos: [], status: 'draft', created: Date.now() }; db.orders[o.id] = o; save(); return send(res, 200, { order: pubOrder(o) }); }
      if ((m = M('GET', /^\/api\/orders\/(\w+)$/))) { const o = own(m[1]); return o ? send(res, 200, { order: pubOrder(o) }) : send(res, 404, { error: 'Not found' }); }
      if ((m = M('PUT', /^\/api\/orders\/(\w+)$/))) { const o = own(m[1]); if (!o) return send(res, 404, { error: 'Not found' }); if (o.status !== 'draft') return send(res, 400, { error: 'This order is already paid.' });
        if (b.pack && PACKS[b.pack] && !o.team) { o.pack = b.pack; o.styles = o.styles.slice(0, PACKS[b.pack].styles); }
        if (Array.isArray(b.styles) && !o.team) o.styles = [...new Set(b.styles.filter(x => STYLES[x]))].slice(0, PACKS[o.pack].styles);
        if (b.gender !== undefined) o.gender = WORD[b.gender] ? b.gender : ''; save(); return send(res, 200, { order: pubOrder(o) }); }
      if ((m = M('POST', /^\/api\/orders\/(\w+)\/photos$/))) { const o = own(m[1]); if (!o) return send(res, 404, { error: 'Not found' }); if (o.status !== 'draft') return send(res, 400, { error: 'This order is already paid.' });
        if (o.photos.length >= 20) return send(res, 400, { error: 'Up to 20 photos.' });
        const data = String(b.data || '').replace(/^data:image\/jpeg;base64,/, ''), buf = Buffer.from(data, 'base64');
        if (buf.length < 8000 || buf[0] !== 0xff || buf[1] !== 0xd8) return send(res, 400, { error: 'That photo could not be read. Try another one.' });
        const dir = path.join(UP, o.id); fs.mkdirSync(dir, { recursive: true }); const name = id(6) + '.jpg'; fs.writeFileSync(path.join(dir, name), buf); o.photos.push(name); save(); return send(res, 200, { order: pubOrder(o) }); }
      if ((m = M('DELETE', /^\/api\/orders\/(\w+)\/photos\/(\d+)$/))) { const o = own(m[1]); if (!o || o.status !== 'draft') return send(res, 404, { error: 'Not found' }); const k = +m[2]; const f = o.photos[k]; if (f) { fs.rmSync(path.join(UP, o.id, f), { force: true }); o.photos.splice(k, 1); save(); } return send(res, 200, { order: pubOrder(o) }); }
      if ((m = M('POST', /^\/api\/orders\/(\w+)\/custom$/))) { const o = own(m[1]); if (!o) return send(res, 404, { error: 'Not found' });
        if (o.status !== 'done' || !o.lora) return send(res, 400, { error: 'Your photos need to be ready first.' });
        if (!OUTFITS[b.outfit] || !BACKS[b.back]) return send(res, 400, { error: 'Pick an outfit and a background.' });
        if (Date.now() - (o.finished || 0) > 30 * 864e5) return send(res, 400, { error: 'Custom styles are available for 30 days after your photos are ready.' });
        o.custom = o.custom || []; if (o.custom.length >= CUSTOM_SETS) return send(res, 400, { error: `You have used your ${CUSTOM_SETS} custom styles for this order.` });
        const c = { outfit: b.outfit, back: b.back, label: clean(b.label, 60) || 'Your style', at: Date.now() }; o.custom.push(c); delete o.notice;
        o.customPending = true; o.status = 'generating'; o.progress = 60; save(); runCustom(o, c); return send(res, 200, { order: pubOrder(o) }); }
      if ((m = M('POST', /^\/api\/orders\/(\w+)\/background$/))) { const o = own(m[1]); if (!o) return send(res, 404, { error: 'Not found' }); // AI: same photo, new background
        if (o.status !== 'done') return send(res, 400, { error: 'Your photos need to be ready first.' }); if (!BACKS[b.back]) return send(res, 400, { error: 'Pick a background.' });
        if (Date.now() - (o.finished || 0) > 30 * 864e5) return send(res, 400, { error: 'Background changes are available for 30 days.' });
        if ((o.bgEdits || 0) >= BG_EDITS) return send(res, 400, { error: `You have used your ${BG_EDITS} background changes for this order.` });
        const r = (o.results || []).find(x => `/img/${o.id}/${x.file}` === b.url); if (!r) return send(res, 404, { error: 'Photo not found' });
        if (aiPaused()) return send(res, 503, { error: 'The AI is paused for a moment. Please try again later.' });
        const dir = path.join(OUT, o.id), src = path.join(dir, r.file), name = `b${o.results.length}.jpg`;
        try {
          if (!FAL) fs.copyFileSync(src, path.join(dir, name));
          else { const g = await falRun('fal-ai/flux-pro/kontext', { prompt: `Change only the background to a ${BACKS[b.back]}. Keep the person exactly the same: face, expression, hair, skin tone, clothes, pose, framing and the light on them. Professional headshot photo.`, image_url: 'data:image/jpeg;base64,' + fs.readFileSync(src).toString('base64'), output_format: 'jpeg', safety_tolerance: '2' });
            const url = g.images && g.images[0] && g.images[0].url; if (!url) throw new Error('no image'); fs.writeFileSync(path.join(dir, name), Buffer.from(await (await fetch(url)).arrayBuffer())); }
          o.bgEdits = (o.bgEdits || 0) + 1; o.results.push({ file: name, style: r.style, look: 'New background', from: r.file }); save(); return send(res, 200, { order: pubOrder(o), url: `/img/${o.id}/${name}` });
        } catch (e) { console.error('background', o.id, e.message); return send(res, 502, { error: 'The new background could not be made this time. Nothing was used up, please try again.' }); } }
      if ((m = M('POST', /^\/api\/orders\/(\w+)\/redo$/))) { const o = own(m[1]); if (!o) return send(res, 404, { error: 'Not found' }); // one free redo: 4 more photos in a style
        if (o.status !== 'done' || !o.lora) return send(res, 400, { error: 'Your photos need to be ready first.' });
        if (o.bonus) return send(res, 400, { error: 'You have already used your free redo for this order.' });
        if (!o.styles.includes(b.style)) return send(res, 400, { error: 'Pick one of your styles.' });
        if (Date.now() - (o.finished || 0) > 30 * 864e5) return send(res, 400, { error: 'Free redos are available for 30 days.' });
        o.bonus = { style: b.style, n: 4 }; o.mailed = false; o.status = 'generating'; o.progress = 50; save(); runOrder(o); return send(res, 200, { order: pubOrder(o) }); }
      if ((m = M('POST', /^\/api\/orders\/(\w+)\/checkout$/))) { const o = own(m[1]); if (!o) return send(res, 404, { error: 'Not found' }); if (o.status !== 'draft') return send(res, 400, { error: 'Already paid.' });
        if (o.photos.length < 6) return send(res, 400, { error: 'Add at least 6 photos of yourself.' }); if (!o.gender) return send(res, 400, { error: 'Pick who is in the photos.' }); if (!o.styles.length) return send(res, 400, { error: 'Pick at least one style.' });
        if (o.team) { const t = db.teams[o.team]; if (!t || t.status !== 'paid') return send(res, 400, { error: 'Your team has not been paid for yet.' }); if (aiPaused()) return send(res, 503, { error: 'Our photo studio is paused for maintenance for a few hours. Your photos are saved: come back soon and press this again.' }); o.status = 'paid'; o.paidAt = Date.now(); if (t.test) { o.test = true; o.styles = o.styles.slice(0, 1); } save(); runOrder(o); return send(res, 200, { url: `/order/${o.id}` }); }
        if (FREE || TESTERS.has(me.email)) { o.status = 'paid'; o.paidAt = Date.now(); if (!FREE) { o.test = true; o.styles = o.styles.slice(0, 1); } save(); runOrder(o); return send(res, 200, { url: `/order/${o.id}` }); }
        if (!STRIPE) return send(res, 400, { error: 'Payments are being set up. Please check back soon.' });
        if (aiPaused()) return send(res, 503, { error: 'Our photo studio is paused for maintenance for a few hours. Your photos and choices are saved: come back soon and finish here. You have not been charged.' });
        const pk = PACKS[o.pack];
        try { const j = await stripe('checkout/sessions', { mode: 'payment', success_url: base(req) + `/order/${o.id}?paid={CHECKOUT_SESSION_ID}`, cancel_url: base(req) + '/start', customer_email: me.email, 'metadata[order]': o.id,
            'line_items[0][quantity]': '1', 'line_items[0][price_data][currency]': CURRENCY, 'line_items[0][price_data][unit_amount]': String(pk.price * 100), 'line_items[0][price_data][product_data][name]': `Headsmith ${pk.name}: ${pk.photos} AI headshots` });
          return send(res, 200, { url: j.url }); } catch (e) { return send(res, 502, { error: e.message }); } }
      if ((m = M('POST', /^\/api\/orders\/(\w+)\/confirm$/))) { const o = own(m[1]); if (!o) return send(res, 404, { error: 'Not found' }); if (o.status !== 'draft') return send(res, 200, { order: pubOrder(o) });
        try { const j = await stripe('checkout/sessions/' + encodeURIComponent(clean(b.session, 200))); if (j.payment_status !== 'paid' || (j.metadata || {}).order !== o.id) return send(res, 400, { error: 'That payment is not complete.' });
          o.status = 'paid'; o.paidAt = Date.now(); o.stripe = j.id; save(); runOrder(o); return send(res, 200, { order: pubOrder(o) }); } catch (e) { return send(res, 502, { error: e.message }); } }
      if ((m = M('POST', /^\/api\/orders\/(\w+)\/fav$/))) { const o = own(m[1]); if (!o) return send(res, 404, { error: 'Not found' }); const r = (o.results || []).find(x => `/img/${o.id}/${x.file}` === b.url); if (r) { r.fav = !r.fav; save(); } return send(res, 200, { order: pubOrder(o) }); }
      if (M('POST', '/api/logout')) { delete db.sessions[tok]; save(); return send(res, 200, { ok: true }); }
      return send(res, 404, { error: 'Not found' });
    }
    let file = path.join(PUB, path.normalize(p).replace(/^(\.\.[/\\])+/, ''));
    if (!file.startsWith(PUB) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(PUB, 'index.html');
    const ext = path.extname(file), body = fs.readFileSync(file), gz = /gzip/.test(req.headers['accept-encoding'] || '') && /\.(html|js|css|svg)$/.test(ext);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': ['.html', '.js', '.css'].includes(ext) ? 'no-cache' : 'public, max-age=300', ...(gz ? { 'Content-Encoding': 'gzip' } : {}), 'X-Content-Type-Options': 'nosniff' });
    res.end(gz ? zlib.gzipSync(body) : body);
  } catch (e) { console.error(e); if (!res.headersSent) send(res, 500, { error: 'Something went wrong.' }); }
}).listen(PORT, () => console.log('Headsmith on :' + PORT + (FAL ? '' : ' (demo mode: no FAL_KEY)')));
