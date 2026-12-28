// Test stand-ins: fake Stripe (4996) and fake fal.ai queue (4995). The fal mock downloads the selfie zip like fal does and checks it.
const http = require('http'), zlib = require('zlib'); let last = {}, jobs = {}, n = 0; global.zipCheck = null;
const jpg = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k=', 'base64');
http.createServer((q, r) => { let b = ''; q.on('data', c => b += c); q.on('end', () => { r.setHeader('Content-Type', 'application/json'); const f = Object.fromEntries(new URLSearchParams(b));
  if (q.url === '/checkout/sessions' && q.method === 'POST') { last = f; return r.end(JSON.stringify({ id: 'cs_test_hs', url: f.success_url.replace('{CHECKOUT_SESSION_ID}', 'cs_test_hs') })); }
  if (q.url.startsWith('/checkout/sessions/cs_test_hs')) return r.end(JSON.stringify({ id: 'cs_test_hs', payment_status: 'paid', metadata: { order: last['metadata[order]'], team: last['metadata[team]'] }, amount_total: +last['line_items[0][price_data][unit_amount]'] }));
  r.statusCode = 404; r.end('{}'); }); }).listen(4996);
http.createServer((q, r) => { let b = ''; q.on('data', c => b += c); q.on('end', async () => {
  if (q.url === '/img.jpg') { r.setHeader('Content-Type', 'image/jpeg'); return r.end(jpg); }
  if (q.url === '/zipcheck') { r.setHeader('Content-Type', 'application/json'); return r.end(JSON.stringify(global.zipCheck)); }
  r.setHeader('Content-Type', 'application/json');
  if (q.method === 'POST') { const id = 'j' + (++n), input = JSON.parse(b || '{}'), model = q.url.slice(1);
    if (model.includes('training')) { const z = Buffer.from(await (await fetch(input.images_data_url)).arrayBuffer()); let files = 0; for (let i = 0; i < z.length - 4; i++) if (z.readUInt32LE(i) === 0x04034b50) files++;
      global.zipCheck = { ok: z.readUInt32LE(0) === 0x04034b50 && z.readUInt32LE(z.length - 22) === 0x06054b50, files, trigger: input.trigger_word }; jobs[id] = { diffusers_lora_file: { url: 'https://fal.example/lora.safetensors' } }; }
    else if (model.includes('esrgan')) jobs[id] = { image: { url: input.image_url } };
    else jobs[id] = { images: Array.from({ length: input.num_images || 1 }, () => ({ url: 'http://localhost:4995/img.jpg' })), prompt: input.prompt, lora: input.loras && input.loras[0].path };
    return r.end(JSON.stringify({ request_id: id, status_url: `http://localhost:4995/s/${id}`, response_url: `http://localhost:4995/r/${id}` })); }
  const m = q.url.match(/^\/(s|r)\/(\w+)$/); if (m) return r.end(JSON.stringify(m[1] === 's' ? { status: 'COMPLETED' } : jobs[m[2]]));
  r.statusCode = 404; r.end('{}'); }); }).listen(4995);
// fake Resend (4997): records e-mails, GET /mails lists them
const MAILS = []; http.createServer((q, r) => { let b = ''; q.on('data', c => b += c); q.on('end', () => { r.setHeader('Content-Type', 'application/json');
  if (q.method === 'POST') { MAILS.push(JSON.parse(b || '{}')); return r.end('{"id":"m"}'); } r.end(JSON.stringify(MAILS)); }); }).listen(4997);
