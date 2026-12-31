const OUTF = {"suit": "Dark suit", "blazer": "Navy blazer", "shirt": "White shirt", "turtleneck": "Black turtleneck", "knit": "Cream knit", "denim": "Denim jacket", "tee": "T-shirt", "coat": "Camel coat", "dress": "Dark dress", "medical": "Medical coat", "chef": "Chef jacket", "hoodie": "Hoodie"}, BACKN = {"grey": "Grey studio", "white": "White studio", "black": "Black studio", "navy": "Navy studio", "beige": "Beige studio", "office": "Office", "park": "Park", "city": "City street", "library": "Library", "cafe": "Caf\u00e9", "beach": "Beach", "brick": "Brick wall"};
// Headsmith front end: landing, order wizard (pack → account → selfies → styles → pay), progress, gallery, my orders.
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let token = localStorage.getItem('hs_token'), INFO = null, ORDER = null, pollT = null;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), 2800); }
async function api(p, o = {}) { const r = await fetch('/api/' + p, { method: o.method || (o.body ? 'POST' : 'GET'), headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: o.body ? JSON.stringify(o.body) : undefined });
  const j = await r.json().catch(() => ({})); if (r.status === 401 && token) { token = null; localStorage.removeItem('hs_token'); } if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong'), { status: r.status }); return j; }
function go(p) { history.pushState(null, '', p); route(); }
document.addEventListener('click', e => { const a = e.target.closest('a[data-nav]'); if (a && !e.metaKey && !e.ctrlKey) { e.preventDefault(); go(a.getAttribute('href')); } });
addEventListener('popstate', route);
const LOGO = '<a class="logo" href="/" data-nav><img src="/icon.svg" alt="">Headsmith</a>';
const cur = n => (INFO.currency === 'gbp' ? '£' : INFO.currency === 'eur' ? '€' : '$') + (Number.isInteger(+n) ? n : (Math.round(n * 100) / 100).toFixed(2));
// a little drawing for each style (backdrop + outfit colours) until real sample photos are added
const ART = { corporate: ['#9aa0a8', '#6d737c', '#2f3338'], office: ['#dfe9f3', '#a9bccf', '#1f2f4d'], studiow: ['#ffffff', '#e8e8e8', '#22252b'], studiob: ['#2a2a2a', '#050505', '#111'], outdoor: ['#a8d08d', '#557a3d', '#b89b72'], city: ['#c9c3bb', '#7d756c', '#b48a5a'],
  startup: ['#e8dccb', '#a8b49a', '#3d4e5c'], doctor: ['#e9f2f7', '#b8cfdc', '#f4f6f8'], lawyer: ['#8a6a4a', '#3c2a1c', '#1d2230'], estate: ['#f2efe9', '#c7c2b8', '#34495e'], creative: ['#f7b267', '#f25f5c', '#4a6fa5'], cafe: ['#c08b5c', '#5e3b24', '#8c6d5a'],
  library: ['#9c6b3c', '#4a2f1a', '#6b5b4b'], beige: ['#efe2cf', '#d6c1a3', '#efe7dc'], blue: ['#26406b', '#14233d', '#b9bec6'], terrace: ['#f6b28b', '#6a7fa8', '#e9e0d2'], conference: ['#3b2f63', '#120e24', '#2c3e50'], linkedin: ['#eef0f3', '#c9ced6', '#2b3a55'], chef: ['#d9d6d0', '#8f8a82', '#fafafa'], fitness: ['#9fd3c7', '#385170', '#1f6f8b'] };
const SKIN = ['#e6b89c', '#c68863', '#8d5a3b', '#f1c9a5', '#a86f4c'];
const art = (k, i = 0) => { const [a, b, o] = ART[k] || ['#ccc', '#999', '#333'], s = SKIN[i % SKIN.length], g = 'g' + k + i;
  return `<svg viewBox="0 0 120 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><radialGradient id="${g}" cx=".5" cy=".35" r=".8"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient></defs><rect width="120" height="160" fill="url(#${g})"/>
    <path d="M18 160c2-30 18-44 42-44s40 14 42 44z" fill="${o}"/><path d="M50 104h20v16c-3 6-17 6-20 0z" fill="${s}"/><ellipse cx="60" cy="76" rx="19" ry="24" fill="${s}"/><path d="M41 72c0-18 9-28 19-28s19 10 19 28c-3-9-10-14-19-14s-16 5-19 14z" fill="#2b1d14" opacity=".85"/></svg>`; };

async function route() {
  clearTimeout(pollT); const p = location.pathname; window.scrollTo(0, 0);
  if (!INFO) INFO = await api('info');
  let m;
  if (p === '/start') return wizard();
  if ((m = p.match(/^\/order\/(\w+)$/))) return orderPage(m[1]);
  if (p === '/account') return account();
  if ((m = p.match(/^\/join\/(\w+)$/))) return joinPage(m[1]);
  if (p === '/team' || p === '/teams') return teamPage();
  if (p === '/login') return loginPage();
  if (p === '/forgot' || p === '/reset') return forgotPage();
  return landing();
}

function header(dark) { return `${INFO && INFO.paused ? '<div style="background:#f3c96b;color:#1a1408;text-align:center;padding:9px 16px;font-weight:600;font-size:14px">Our photo studio is paused for maintenance for a few hours. You can upload your selfies now and pay later.</div>' : ''}<header class="${dark ? 'dark-top' : ''}"><div class="top">${LOGO}<nav><a class="l" href="/#how">How it works</a><a class="l" href="/#pricing">Pricing</a><a class="l" href="/team" data-nav>For teams</a>${token ? '<a class="btn sm" href="/account" data-nav>My photos</a>' : '<a class="btn sm" href="/login" data-nav>Sign in</a>'}<a class="btn sm gold" href="/start" data-nav>Get your headshots</a></nav></div></header>`; }

function landing() {
  const P = INFO.packs, S = INFO.styles, show = ['corporate', 'office', 'outdoor', 'studiob', 'doctor', 'cafe'];
  $('#view').innerHTML = `${header(true)}<section class="hero"><div class="hero-in"><div><h1>Professional headshots, <em>without the photoshoot</em></h1>
    <p>Upload a few selfies. Our AI learns your face and makes studio-quality photos of you for LinkedIn, your CV, your team page and your website.</p>
    <a class="btn gold big" href="/start" data-nav>Get your headshots</a><div class="facts"><div><b>${P.starter.photos}–${P.exec.photos}</b><span>photos of you</span></div><div><b>${Object.keys(S).length}</b><span>styles to choose from</span></div><div><b>from ${cur(P.starter.price)}</b><span>one payment, no subscription</span></div></div></div>
    <div class="sheet">${show.map((k, i) => `<div class="shot">${art(k, i)}<span>${esc(S[k])}</span></div>`).join('')}</div></div></section>
  <section class="sec" id="how"><h2>How it works</h2><p class="lead">A photographer and studio cost $200 or more and take a day. This takes a few minutes of your time.</p>
    <div class="steps"><div class="step"><div class="n">1</div><h3>Upload 8–12 selfies</h3><p>Clear photos of your face from different angles, taken on your phone. No special camera needed.</p></div>
    <div class="step"><div class="n">2</div><h3>Pick your styles</h3><p>Suits, white coats, casual, outdoors, studio backdrops: choose the looks that fit your work.</p></div>
    <div class="step"><div class="n">3</div><h3>Get your photos</h3><p>We train a small private model of your face and send you your headshots, usually in 15–30 minutes. Download the ones you love.</p></div></div></section>
  <section class="sec" style="padding-top:0"><h2>${Object.keys(S).length} styles for every job</h2><p class="lead">From boardroom to bakery. Mix and match as many as your pack allows.</p>
    <div class="styles-g">${Object.entries(S).map(([k, n], i) => `<div class="sty">${art(k, i)}<b>${esc(n)}</b></div>`).join('')}</div></section>
  <section class="sec" id="pricing"><h2>One payment. Photos are yours forever.</h2><p class="lead">No subscription. Use your photos anywhere, including for work.</p>
    <div class="packs">${Object.entries(P).map(([k, x]) => `<div class="pk ${x.popular ? 'pop' : ''}">${x.popular ? '<span class="tag">Most popular</span>' : ''}<h3>${x.name}</h3><div class="amt">${cur(x.price)}<small> once</small></div>
      <ul><li>${x.photos} headshots</li><li>${x.styles} styles</li><li>Usually ready in 20–30 minutes</li><li>High-resolution downloads</li><li>Full rights to use them</li></ul><a class="btn ${x.popular ? 'dark' : ''}" href="/start?pack=${k}" data-nav>Choose ${x.name}</a></div>`).join('')}</div>
    <div class="trust"><span>🔒 Your selfies are deleted 7 days after your photos are ready</span><span>💳 Secure payment with Stripe</span><span>🧑‍🎨 Your face model is private to you</span></div></section>
  <section class="sec faq"><h2>Questions</h2>
    <details><summary>What selfies should I upload?</summary><p>8 to 12 recent photos where your face is clear: different angles, different backgrounds, good light, no sunglasses or hats, only you in the photo. The better the selfies, the better the headshots.</p></details>
    <details><summary>Will they really look like me?</summary><p>We train a private model on your photos, so the headshots keep your face. Not every photo will be perfect, which is why you get dozens to choose from.</p></details>
    <details><summary>How long does it take?</summary><p>Usually 15–30 minutes, depending on your pack. You can close the page: your photos will be waiting in "My photos".</p></details>
    <details><summary>What happens to my photos?</summary><p>Your selfies are only used to make your headshots and are deleted 7 days after your photos are ready. We never use them for anything else.</p></details>
    <details><summary>Can I use the photos for work?</summary><p>Yes. They are yours: LinkedIn, CV, company website, press, print.</p></details></section>
  <footer class="foot">© ${new Date().getFullYear()} Headsmith · Made by Saint Michael Web Services Limited</footer>`;
}

function authBox(after) {
  return `<div class="card auth-in" style="max-width:440px"><h3 style="font-size:20px" id="atitle">Create your account</h3><p class="dim small">So you can come back to your photos any time.</p>
    <label for="ae">Email</label><input id="ae" type="email" autocomplete="email"><label for="ap">Password</label><input id="ap" type="password" autocomplete="new-password" placeholder="At least 8 characters">
    <div class="err hidden" id="aerr"></div><button class="btn dark" id="ago" style="width:100%;margin-top:16px">Continue</button><p class="small dim" style="margin-top:12px;text-align:center"><a href="#" id="asw">I already have an account</a><br><a href="/forgot" data-nav>Forgot password?</a></p></div>`;
}
function bindAuth(done) { let up = true;
  $('#asw').onclick = e => { e.preventDefault(); up = !up; $('#atitle').textContent = up ? 'Create your account' : 'Sign in'; $('#asw').textContent = up ? 'I already have an account' : 'I need a new account'; $('#ap').autocomplete = up ? 'new-password' : 'current-password'; };
  $('#ago').onclick = async () => { $('#ago').disabled = true; try { const j = await api(up ? 'register' : 'login', { body: { email: $('#ae').value, password: $('#ap').value } }); token = j.token; localStorage.setItem('hs_token', token); done(); } catch (e) { $('#aerr').textContent = e.message; $('#aerr').classList.remove('hidden'); $('#ago').disabled = false; } }; }
function forgotPage() {
  const t = new URLSearchParams(location.search).get('t'), reset = location.pathname === '/reset';
  $('#view').innerHTML = `${header()}<div class="wiz"><h1>${reset ? 'Choose a new password' : 'Forgot your password?'}</h1><p class="lead">${reset ? 'At least 8 characters.' : 'Type the e-mail you used. We will send you a link to choose a new password.'}</p>
    <div class="card auth-in" style="max-width:440px">${reset ? '<label for="fp">New password</label><input id="fp" type="password" autocomplete="new-password">' : '<label for="fe">Email</label><input id="fe" type="email" autocomplete="email">'}
    <div class="err hidden" id="ferr"></div><p class="small hidden" id="fok"></p><button class="btn dark" id="fgo" style="width:100%;margin-top:16px">${reset ? 'Save new password' : 'Send me a link'}</button><p class="small dim" style="margin-top:12px;text-align:center"><a href="/login" data-nav>Back to sign in</a></p></div></div>`;
  $('#fgo').onclick = async () => { $('#fgo').disabled = true; $('#ferr').classList.add('hidden');
    try { if (reset) { const j = await api('reset', { body: { t, password: $('#fp').value } }); token = j.token; localStorage.setItem('hs_token', token); go('/account'); }
      else { await api('forgot', { body: { email: $('#fe').value.trim() } }); $('#fok').textContent = 'If that e-mail has an account, a link is on its way. Check your inbox (and spam) in a minute.'; $('#fok').classList.remove('hidden'); $('#fgo').disabled = false; } }
    catch (e) { $('#ferr').textContent = e.message; $('#ferr').classList.remove('hidden'); $('#fgo').disabled = false; } };
}
function loginPage() { $('#view').innerHTML = `${header()}<div class="wiz"><h1>Sign in</h1><p class="lead">See your headshots.</p>${authBox()}</div>`; bindAuth(() => go('/account')); $('#asw').click(); }

// ---------- wizard ----------
async function wizard() {
  if (token) INFO = await api('info'); // knows if this account is a test account
  const want = new URLSearchParams(location.search).get('pack');
  let step = token ? 2 : 0, pack = INFO.packs[want] ? want : (ORDER && ORDER.pack) || 'pro';
  const steps = ['Pack', 'Account', 'Selfies', 'Styles', 'Pay'];
  const frame = (h, foot) => { $('#view').innerHTML = `${header()}<div class="wiz"><div class="prog">${steps.map((s, i) => `<i class="${i <= step ? 'on' : ''}" title="${s}"></i>`).join('')}</div>${h}</div>${foot ? `<div class="bar"><div class="bar-in">${foot}</div></div>` : ''}`; };
  const ensure = async () => { if (ORDER && ORDER.team && ORDER.status === 'draft') return; if (!ORDER || ORDER.status !== 'draft') ORDER = (await api('orders', { body: { pack } })).order; else if (ORDER.pack !== pack) ORDER = (await api('orders/' + ORDER.id, { method: 'PUT', body: { pack } })).order; };
  const draw = async () => {
    if (step === 0) { frame(`<h1>Choose your pack</h1><p class="lead">One payment. You can change it before paying.</p><div class="choose">${Object.entries(INFO.packs).map(([k, x]) => `<button class="ch ${k === pack ? 'on' : ''}" data-pk="${k}"><b>${x.name}</b>${x.popular ? ' <span class="pill">Popular</span>' : ''}<div class="p">${cur(x.price)}</div><span class="dim small">${x.photos} photos · ${x.styles} styles</span></button>`).join('')}</div>`,
        `<span class="dim">${INFO.packs[pack].name}: ${INFO.packs[pack].photos} headshots</span><button class="btn dark" id="nx">Continue</button>`);
      $$('[data-pk]').forEach(b => b.onclick = () => { pack = b.dataset.pk; draw(); }); $('#nx').onclick = async () => { step = token ? 2 : 1; if (token) await ensure(); draw(); }; return; }
    if (step === 1) { frame(`<h1>Your account</h1><p class="lead">We'll keep your photos here for you.</p>${authBox()}`); bindAuth(async () => { await ensure(); step = 2; draw(); }); return; }
    await ensure();
    if (step === 2) { const n = ORDER.photos;
      frame(`<h1>Upload your selfies</h1><p class="lead">8–12 photos is best. At least 6. Only you in each photo.</p>
        <div class="tips"><div class="tip good"><b>✓ Good selfies</b><ul><li>Close-ups: head and shoulders</li><li>Face clearly visible, in focus</li><li>Different angles and places</li><li>Natural daylight</li><li>Recent photos</li></ul></div><div class="tip bad"><b>✕ Avoid</b><ul><li>Sunglasses, hats, masks</li><li>Other people in the photo</li><li>Heavy filters</li><li>Blurry or dark photos</li><li>Full-body or far-away shots</li></ul></div></div>
        <div class="skipped" id="skipped" ${SKIP ? '' : 'hidden'}>${SKIP}</div><p class="upst" id="upst" role="status" hidden></p>
        <label class="drop" id="drop"><input type="file" id="fi" accept="image/*" multiple hidden><b style="font-size:18px">📷 Choose photos</b><p class="dim small">or drag them here · JPG, PNG or HEIC from your phone</p></label>
        <div class="thumbs" id="ths">${ORDER.thumbs.map((t, i) => `<div class="th"><img src="${t}" alt="Selfie ${i + 1}"><button data-rm="${i}" aria-label="Remove photo">✕</button></div>`).join('')}${REJ.map((r, i) => `<div class="th bad"><img src="${r.src}" alt=""><span class="why">${esc(r.msg)}</span><button data-rj="${i}" aria-label="Hide">✕</button></div>`).join('')}</div>
        <div class="count"><span id="cnt">${n} photo${n === 1 ? '' : 's'}</span><div class="meter"><i style="width:${Math.min(100, n / 10 * 100)}%"></i></div><span class="dim small">${n >= 8 ? 'Great' : n >= 6 ? 'Enough, more is better' : `${6 - n} more needed`}</span></div>`,
        `<button class="btn" id="bk">Back</button><span class="dim"></span><button class="btn dark" id="nx" ${n >= 6 ? '' : 'disabled'}>Continue</button>`);
      const add = async files => { if (busy) return; // one batch at a time; every chosen photo is taken in one go
        const all = [...files], imgs = all.filter(f => !f.type || /^image\//.test(f.type) || /\.(heic|heif|jpe?g|png|webp)$/i.test(f.name)), list = imgs.slice(0, 20 - ORDER.photos);
        const extra = []; if (imgs.length < all.length) extra.push(`<li>${all.length - imgs.length} × Not a photo (videos and documents can't be used)</li>`);
        if (list.length < imgs.length) extra.push(`<li>${imgs.length - list.length} × Over the limit: up to 20 photos per order</li>`);
        if (!list.length) { SKIP = `<b>No photos added</b><ul>${extra.join('')}</ul>`; toast('No photos added, see why above'); return draw(); }
        busy = true; SKIP = ''; const skipped = {}; let done = 0;
        const status = $('#upst'); status.hidden = false; $('#drop').classList.add('busy');
        for (const f of list) { status.textContent = `Checking and adding photo ${++done} of ${list.length}…`;
          const ph = document.createElement('div'); ph.className = 'th up'; $('#ths').appendChild(ph);
          try { const { data, hash } = await shrink(f);
            let r; try { r = await api(`orders/${ORDER.id}/photos`, { body: { data } }); } catch (e1) { await new Promise(ok => setTimeout(ok, 1200)); r = await api(`orders/${ORDER.id}/photos`, { body: { data } }); } // one retry on a network blip
            ORDER = r.order; seen.push(hash); ph.classList.remove('up'); ph.innerHTML = `<img src="${data}" alt="">`;
          } catch (e) { ph.remove(); REJ.push({ src: URL.createObjectURL(f), msg: e.kind ? e.message.split(':')[0] : 'Upload failed' }); const k = e.kind || 'other'; (skipped[k] = skipped[k] || { msg: e.kind ? e.message : ((e.message || 'Could not be uploaded') + ': check your internet and try this photo again'), n: 0 }).n++; } }
        busy = false; draw();
        const sk = Object.values(skipped); if (sk.length || extra.length) { const n = sk.reduce((a, b) => a + b.n, 0) + all.length - list.length;
          toast(`${n} photo${n > 1 ? 's' : ''} not added, see why below`);
          SKIP = `<b>${n} photo${n > 1 ? 's' : ''} not added (marked in red below)</b><ul>${sk.map(x => `<li>${x.n} × ${esc(x.msg)}</li>`).join('')}${extra.join('')}</ul><p>The AI needs clear, close photos of only you, so your headshots really look like you. Head-and-shoulders selfies work best.</p>`; draw(); } };
      faceDetector();
      $('#fi').onchange = e => { const files = [...e.target.files]; e.target.value = ''; add(files); }; /* reset so the same photos can be picked again */ const d = $('#drop');
      d.ondragover = e => { e.preventDefault(); d.classList.add('over'); }; d.ondragleave = () => d.classList.remove('over'); d.ondrop = e => { e.preventDefault(); d.classList.remove('over'); add(e.dataTransfer.files); };
      $$('[data-rj]').forEach(b => b.onclick = () => { REJ.splice(+b.dataset.rj, 1); draw(); });
      $$('[data-rm]').forEach(b => b.onclick = async () => { ORDER = (await api(`orders/${ORDER.id}/photos/${b.dataset.rm}`, { method: 'DELETE' })).order; draw(); });
      $('#bk').onclick = () => { step = 0; draw(); }; $('#nx').onclick = () => { step = 3; draw(); }; return; }
    if (step === 3 && ORDER.team) { frame(`<h1>Who is in the photos?</h1><p class="lead">${esc(ORDER.team)} picked the look for everyone: ${ORDER.styles.map(s => esc(INFO.styles[s] || s)).join(', ')}.</p>
        <div class="who">${[['man', 'A man'], ['woman', 'A woman'], ['person', 'Prefer not to say']].map(([k, n]) => `<button class="${ORDER.gender === k ? 'on' : ''}" data-g="${k}">${n}</button>`).join('')}</div>`, `<button class="btn" id="bk">Back</button><span class="dim">Team look</span><button class="btn dark" id="nx" ${ORDER.gender ? '' : 'disabled'}>Continue</button>`);
      $$('[data-g]').forEach(b => b.onclick = async () => { ORDER = (await api('orders/' + ORDER.id, { method: 'PUT', body: { gender: b.dataset.g } })).order; draw(); }); $('#bk').onclick = () => { step = 2; draw(); }; $('#nx').onclick = () => { step = 4; draw(); }; return; }
    if (step === 4 && ORDER.team) { frame(`<h1>Ready when you are</h1><p class="lead">${esc(ORDER.team)} has paid for your headshots.</p><div class="card"><div class="sum"><div><span>Headshots</span><span>${INFO.packs[ORDER.pack].photos}</span></div><div><span>Selfies</span><span>${ORDER.photos}</span></div><div><span>Team look</span><span>${ORDER.styles.map(s => esc(INFO.styles[s] || s)).join(', ')}</span></div></div></div>
        <p class="dim small" style="margin-top:14px">🔒 Your team admin sees your finished headshots, never your selfies. Selfies are deleted 7 days after your photos are ready.</p>`, `<button class="btn" id="bk">Back</button><span class="dim">Paid by your team</span><button class="btn gold" id="pay">Start my headshots</button>`);
      $('#bk').onclick = () => { step = 3; draw(); }; $('#pay').onclick = async () => { $('#pay').disabled = true; try { const j = await api(`orders/${ORDER.id}/checkout`, { body: {} }); go(j.url); } catch (e) { toast(e.message); $('#pay').disabled = false; } }; return; }
    if (step === 3) { const max = INFO.packs[ORDER.pack].styles, picked = ORDER.styles;
      frame(`<h1>Pick your styles</h1><p class="lead">Who is in the photos, and up to ${max} looks.</p>
        <div class="who">${[['man', 'A man'], ['woman', 'A woman'], ['person', 'Prefer not to say']].map(([k, n]) => `<button class="${ORDER.gender === k ? 'on' : ''}" data-g="${k}">${n}</button>`).join('')}</div>
        <div class="styles-g">${Object.entries(INFO.styles).map(([k, n], i) => `<button class="sty ${picked.includes(k) ? 'on' : ''}" data-s="${k}" aria-pressed="${picked.includes(k)}">${art(k, i)}<b>${esc(n)}</b><span class="ck">✓</span></button>`).join('')}</div>`,
        `<button class="btn" id="bk">Back</button><span class="dim">${picked.length} of ${max} styles</span><button class="btn dark" id="nx" ${picked.length && ORDER.gender ? '' : 'disabled'}>Continue</button>`);
      $$('[data-g]').forEach(b => b.onclick = async () => { ORDER = (await api('orders/' + ORDER.id, { method: 'PUT', body: { gender: b.dataset.g } })).order; draw(); });
      $$('[data-s]').forEach(b => b.onclick = async () => { const k = b.dataset.s, s = ORDER.styles.includes(k) ? ORDER.styles.filter(x => x !== k) : [...ORDER.styles, k];
        if (s.length > max) return toast(`Your ${INFO.packs[ORDER.pack].name} pack has ${max} styles. Pick a bigger pack for more.`); ORDER = (await api('orders/' + ORDER.id, { method: 'PUT', body: { styles: s } })).order; draw(); });
      $('#bk').onclick = () => { step = 2; draw(); }; $('#nx').onclick = () => { step = 4; draw(); }; return; }
    if (step === 4) { const pk = INFO.packs[ORDER.pack];
      frame(`<h1>Ready when you are</h1><p class="lead">Check your order. Your photos start as soon as you've paid.</p>
        <div class="card"><div class="sum"><div><span>${pk.name} pack</span><span>${pk.photos} headshots</span></div><div><span>Selfies</span><span>${ORDER.photos}</span></div><div><span>Styles</span><span>${ORDER.styles.map(s => esc((INFO.styles[s] || 'Your own style'))).join(', ')}</span></div><div><span>Ready</span><span>usually within an hour</span></div><div><span>Total</span><span>${cur(pk.price)}</span></div></div></div>
        <p class="dim small" style="margin-top:14px">🔒 Your selfies are only used for your headshots and are deleted 7 days after they're ready.</p>`,
        `<button class="btn" id="bk">Back</button><span class="dim">One payment, no subscription</span><button class="btn gold" id="pay">${INFO.tester ? 'Start free test (4 photos)' : `Pay ${cur(pk.price)} and start`}</button>`);
      $('#bk').onclick = () => { step = 3; draw(); };
      $('#pay').onclick = async () => { $('#pay').disabled = true; $('#pay').textContent = 'Opening secure payment…'; try { const j = await api(`orders/${ORDER.id}/checkout`, { body: {} }); if (j.url.startsWith('/')) go(j.url); else location.href = j.url; } catch (e) { toast(e.message); $('#pay').disabled = false; $('#pay').textContent = `Pay ${cur(pk.price)} and start`; } }; }
  };
  if (token) { try { const o = (await api('orders')).orders.find(x => x.status === 'draft'); if (o) { ORDER = o; if (!want) pack = o.pack; step = o.photos >= 6 ? (o.styles.length && o.gender ? 4 : 3) : 2; } } catch (_) { step = 0; } if (want) step = Math.min(step, 2); }
  draw();
}
// Face check (like Aragon's photo checks): the AI only learns a face well from close photos, so every selfie is
// checked in the browser: one face, big enough, not a repeat; then cropped to head and shoulders before upload.
const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
let FD = null, seen = [], busy = false, REJ = [], SKIP = ''; // REJ: photos that were not added, shown in the grid with the reason
function faceDetector() {
  if (!FD) FD = (async () => { try { const v = await import(MP + '/vision_bundle.mjs'); const files = await v.FilesetResolver.forVisionTasks(MP + '/wasm');
    return await v.FaceDetector.createFromOptions(files, { baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite' }, runningMode: 'IMAGE', minDetectionConfidence: 0.5 });
  } catch (e) { console.warn('face check unavailable', e); return null; } })();
  return FD;
}
class PhotoError extends Error { constructor(kind, msg) { super(msg); this.kind = kind; } }
function ahash(canvas) { const c = document.createElement('canvas'); c.width = c.height = 8; const x = c.getContext('2d'); x.drawImage(canvas, 0, 0, 8, 8);
  const d = x.getImageData(0, 0, 8, 8).data, g = []; for (let i = 0; i < 64; i++) g.push(d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]); const m = g.reduce((a, b) => a + b) / 64; return g.map(v => v > m ? 1 : 0); }
async function decode(file) {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (_) {}
  const url = URL.createObjectURL(file);
  try { const img = new Image(); img.decoding = 'async'; img.src = url; await img.decode();
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d').drawImage(img, 0, 0); return c;
  } catch (_) { throw new PhotoError('type', "Can't open this file: save it as JPG or PNG and try again"); } finally { URL.revokeObjectURL(url); }
}
async function shrink(file) { const bmp = await decode(file);
  const W = bmp.width, H = bmp.height; let sx = 0, sy = 0, sw = W, sh = H;
  const fd = await faceDetector();
  if (fd) {
    let faces = []; try { faces = fd.detect(bmp).detections.map(d => d.boundingBox).filter(b => b && b.width > 0).sort((a, b) => b.width * b.height - a.width * a.height); } catch (e) { console.warn(e); }
    if (!faces.length) throw new PhotoError('noface', 'No clear face found: use a photo where your face is clearly visible');
    const f = faces[0];
    if (faces[1] && faces[1].width > f.width * 0.6) throw new PhotoError('group', 'More than one person: use a photo with only you');
    if (f.width < 80 || f.width < Math.min(W, H) * 0.1) throw new PhotoError('small', 'Face too small (taken from far away): use a closer, head-and-shoulders selfie');
    // square crop: head and shoulders, face about 40% of the width
    const side = Math.min(W, H, Math.round(f.width * 2.6)), cx = f.originX + f.width / 2, cy = f.originY + f.height * 0.62;
    sw = sh = side; sx = Math.round(Math.max(0, Math.min(W - side, cx - side / 2))); sy = Math.round(Math.max(0, Math.min(H - side, cy - side / 2)));
  }
  const s = Math.min(1, 1024 / Math.max(sw, sh)), c = document.createElement('canvas'); c.width = Math.round(sw * s); c.height = Math.round(sh * s);
  c.getContext('2d').drawImage(bmp, sx, sy, sw, sh, 0, 0, c.width, c.height);
  const h = ahash(c); if (seen.some(o => o.reduce((n, v, i) => n + (v !== h[i]), 0) < 5)) throw new PhotoError('dup', 'Already added: choose a different photo');
  return { data: c.toDataURL('image/jpeg', 0.92), hash: h }; }

// ---------- one order: progress, then the gallery ----------
async function orderPage(oid) {
  if (!token) return go('/login');
  const paid = new URLSearchParams(location.search).get('paid');
  if (paid) { try { await api(`orders/${oid}/confirm`, { body: { session: paid } }); } catch (e) { toast(e.message); } history.replaceState(null, '', '/order/' + oid); }
  let o; try { o = (await api('orders/' + oid)).order; } catch (e) { toast(e.message); return go('/account'); }
  if (o.status === 'draft') return go('/start');
  if (o.status !== 'done') {
    const ph = ['paid', 'training', 'generating'], at = Math.max(0, ph.indexOf(o.status)), C = 2 * Math.PI * 64;
    $('#view').innerHTML = `${header()}<div class="wiz making">${o.status === 'failed' ? `<h1>Something went wrong</h1><p class="lead">${esc(o.error)}</p><a class="btn dark" href="/account" data-nav>My photos</a>` : `
      <div class="ring"><svg width="150" height="150"><circle cx="75" cy="75" r="64" stroke="#e4e6ea" stroke-width="10" fill="none"/><circle cx="75" cy="75" r="64" stroke="#0e1116" stroke-width="10" fill="none" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - o.progress / 100)}"/></svg><b>${o.progress}%</b></div>
      <h1>${o.status === 'generating' ? 'Making your headshots' : 'Learning your face'}</h1><p class="lead">This usually takes 15–30 minutes. You can close this page: your photos will be in "My photos", and this page updates by itself.</p>
      <div class="phases">${['Payment received', 'Learning your face', 'Making your photos'].map((t, i) => `<span class="${i < at ? 'done' : i === at ? 'on' : ''}">${i < at ? '✓ ' : ''}${t}</span>`).join('')}</div>
      <div class="thumbs" style="max-width:520px;margin:20px auto 0">${o.thumbs.slice(0, 8).map(t => `<div class="th"><img src="${t}" alt=""></div>`).join('')}</div>`}</div>`;
    if (o.status !== 'failed') pollT = setTimeout(() => location.pathname === '/order/' + oid && orderPage(oid), 4000); return;
  }
  let filter = 'all';
  const draw = () => { const list = o.results.filter(r => filter === 'all' || (filter === 'fav' ? r.fav : r.style === filter)), favs = o.results.filter(r => r.fav).length;
    $('#view').innerHTML = `${header()}<div class="wiz" style="max-width:1180px"><h1>Your headshots are ready 🎉</h1><p class="lead">${o.results.length} photos. Tap ☆ to keep your favourites, ⬇ to download.</p>
      ${o.test ? '<div class="demo-note"><b>Test order:</b> no payment, 4 photos only, to check the AI quality.</div>' : ''}${o.demo ? '<div class="demo-note"><b>Demo mode:</b> the AI isn\'t switched on here yet, so this gallery shows your own selfies. With the AI key set, these are your new headshots.</div>' : ''}
      <div class="filters"><button class="${filter === 'all' ? 'on' : ''}" data-f="all">All ${o.results.length}</button><button class="${filter === 'fav' ? 'on' : ''}" data-f="fav">☆ Favourites ${favs}</button>${(o.results.some(r => r.style === 'custom') ? [...o.styles, 'custom'] : o.styles).map(s => `<button class="${filter === s ? 'on' : ''}" data-f="${s}">${esc((INFO.styles[s] || 'Your own style'))}</button>`).join('')}
        <span style="margin-left:auto"></span><button class="btn sm" id="dla" ${list.length ? '' : 'disabled'}>⬇ Download ${filter === 'all' ? 'all' : 'these'}</button></div>
      ${o.notice ? `<div class="demo-note">${esc(o.notice)}</div>` : ''}${o.customLeft > 0 ? `<div class="redo"><div><b>Design your own style</b> Pick any outfit and background for 4 more photos. ${o.customLeft} left for this order.</div><div class="row"><select id="cuo" aria-label="Outfit">${Object.entries(OUTF).map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select><select id="cub" aria-label="Background">${Object.entries(BACKN).map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select><button class="btn sm gold" id="cug">Make 4 photos</button></div></div>` : ''}
      ${o.redo ? `<div class="redo"><div><b>Not quite you?</b> Get 4 more photos in one style, free (once per order).</div><div class="row"><select id="rds" aria-label="Style for the redo">${o.styles.map(s => `<option value="${s}">${esc((INFO.styles[s] || 'Your own style'))}</option>`).join('')}</select><button class="btn sm gold" id="rdo">Make 4 more</button></div></div>` : ''}
      <div class="gal">${list.map(r => `<div class="gi"><img src="${r.url}" alt="Headshot, ${esc((INFO.styles[r.style] || 'Your own style'))}" loading="lazy" data-z="${r.url}"><div class="acts"><button class="${r.fav ? 'on' : ''}" data-fv="${r.url}" aria-label="Favourite">${r.fav ? '★' : '☆'}</button><button data-ed="${r.url}" aria-label="Touch up">✎</button><a href="${r.url}?dl=1" download aria-label="Download">⬇</a></div></div>`).join('') || '<p class="dim">No photos here yet.</p>'}</div></div>`;
    $$('[data-f]').forEach(b => b.onclick = () => { filter = b.dataset.f; draw(); });
    $$('[data-fv]').forEach(b => b.onclick = async () => { o = (await api(`orders/${o.id}/fav`, { body: { url: b.dataset.fv } })).order; draw(); });
    $$('[data-z]').forEach(im => im.onclick = () => { const d = document.createElement('div'); d.className = 'lb'; d.innerHTML = `<img src="${im.dataset.z}" alt=""><button class="x" aria-label="Close">✕</button>`; d.onclick = () => d.remove(); document.body.appendChild(d); });
    $$('[data-ed]').forEach(b => b.onclick = () => touchUp(b.dataset.ed, o));
    if ($('#cug')) $('#cug').onclick = async () => { $('#cug').disabled = true; try { await api(`orders/${o.id}/custom`, { body: { outfit: $('#cuo').value, back: $('#cub').value, label: OUTF[$('#cuo').value] + ', ' + BACKN[$('#cub').value] } }); toast('Making 4 photos in your style, about 2 minutes'); orderPage(o.id); } catch (e) { toast(e.message); $('#cug').disabled = false; } };
    if ($('#rdo')) $('#rdo').onclick = async () => { $('#rdo').disabled = true; try { await api(`orders/${o.id}/redo`, { body: { style: $('#rds').value } }); toast('Making 4 more photos, about 2 minutes'); orderPage(o.id); } catch (e) { toast(e.message); $('#rdo').disabled = false; } };
    $('#dla').onclick = async () => { for (const r of list) { const a = document.createElement('a'); a.href = r.url + '?dl=1'; a.download = ''; document.body.appendChild(a); a.click(); a.remove(); await new Promise(x => setTimeout(x, 350)); } }; };
  draw();
}

async function account() {
  if (!token) return go('/login');
  let j; try { j = await api('orders'); } catch (e) { return go('/login'); }
  const L = { draft: 'Not paid yet', paid: 'Starting', training: 'Learning your face', generating: 'Making photos', done: 'Ready', failed: 'Needs attention' };
  $('#view').innerHTML = `${header()}<div class="wiz"><h1>My photos</h1><p class="lead">${esc(j.email)} · <a href="#" id="lo">Sign out</a></p>
    <div class="orders">${j.orders.map(o => `<a class="ord" href="${o.status === 'draft' ? '/start' : '/order/' + o.id}" data-nav>${o.results[0] ? `<img src="${o.results[0].url}" alt="">` : o.thumbs[0] ? `<img src="${o.thumbs[0]}" alt="">` : '<img alt="">'}<span><b>${INFO.packs[o.pack].name} pack</b><br><span class="dim small">${new Date(o.created).toLocaleDateString()} · ${o.results.length ? o.results.length + ' photos' : o.photos + ' selfies'}</span></span><span class="pill ${o.status === 'done' ? 'ok' : ''}" style="margin-left:auto">${L[o.status]}</span></a>`).join('') || '<div class="card"><p>No headshots yet.</p><br><a class="btn gold" href="/start" data-nav>Get your headshots</a></div>'}</div></div>`;
  $('#lo').onclick = async e => { e.preventDefault(); await api('logout', { body: {} }).catch(() => {}); token = null; localStorage.removeItem('hs_token'); go('/'); };
}

route();

// ---------- touch up: crop for LinkedIn or a CV, light, warmth, smoother skin, a round preview. In the browser, free. ----------
function touchUp(url, order) {
  const CROPS = { orig: ['Original', 0], sq: ['LinkedIn (square)', 1], cv: ['CV / passport (4:5)', 0.8], wide: ['Banner (16:9)', 16 / 9] };
  const st = { crop: 'sq', bright: 0, contrast: 0, warm: 0, smooth: 0, zoom: 1, y: 0, round: true };
  const d = document.createElement('div'); d.className = 'tu'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Touch up this photo');
  d.innerHTML = `<div class="tub"><div class="tuv"><canvas id="tuc"></canvas><div class="turing" id="tur"></div></div><div class="tup"><h3>Touch up</h3>
    <label>Shape<select id="tucr">${Object.entries(CROPS).map(([k, [l]]) => `<option value="${k}" ${k === st.crop ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    ${[['zoom', 'Zoom', 1, 2, 0.01], ['y', 'Move up / down', -0.3, 0.3, 0.01], ['bright', 'Brightness', -40, 40, 1], ['contrast', 'Contrast', -30, 30, 1], ['warm', 'Warmth', -30, 30, 1], ['smooth', 'Smooth skin', 0, 10, 1]].map(([k, l, a, b, sp]) => `<label>${l}<input type="range" data-k="${k}" min="${a}" max="${b}" step="${sp}" value="${st[k]}"></label>`).join('')}
    <label class="chk"><input type="checkbox" id="tuo" checked> Show the round profile-photo preview</label>
    <div class="row"><button class="btn dark" id="tud">Download</button><button class="btn ghost" id="tux">Close</button></div><p class="dim small">Your original stays as it is. This saves a new copy.</p>
    ${order && order.bgLeft > 0 ? `<div class="tubg"><h3>New background (AI)</h3><p class="dim small">Keeps you exactly the same in this photo and changes only what is behind you. ${order.bgLeft} left for this order.</p><div class="row"><select id="tubk" aria-label="New background">${Object.entries(BACKN).map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select><button class="btn sm gold" id="tubg">Change background</button></div></div>` : ''}</div></div>`;
  document.body.appendChild(d); const cv = d.querySelector('#tuc'), x = cv.getContext('2d'), img = new Image(); img.crossOrigin = 'anonymous';
  const draw = () => { if (!img.naturalWidth) return; const W = img.naturalWidth, H = img.naturalHeight, ar = CROPS[st.crop][1] || W / H;
    let cw = W, ch = cw / ar; if (ch > H) { ch = H; cw = ch * ar; } cw /= st.zoom; ch /= st.zoom; const cx = (W - cw) / 2, cy = Math.max(0, Math.min(H - ch, (H - ch) / 2 + st.y * H));
    const out = Math.max(800, Math.min(1600, cw)); cv.width = Math.round(out); cv.height = Math.round(out / ar);
    x.filter = `brightness(${100 + st.bright}%) contrast(${100 + st.contrast}%) sepia(${Math.max(0, st.warm) * 0.6}%) saturate(${100 + st.warm * 0.4}%) hue-rotate(${st.warm < 0 ? st.warm * 0.4 : 0}deg)`;
    x.drawImage(img, cx, cy, cw, ch, 0, 0, cv.width, cv.height);
    if (st.smooth) { x.save(); x.globalAlpha = st.smooth / 22; x.filter = `blur(${Math.round(cv.width / 450 * (1 + st.smooth / 4))}px) brightness(${100 + st.bright}%)`; x.drawImage(cv, 0, 0); x.restore(); }
    x.filter = 'none'; d.querySelector('#tur').hidden = !(st.round && CROPS[st.crop][1] === 1); };
  img.onload = draw; img.src = url;
  d.querySelectorAll('[data-k]').forEach(i => i.oninput = () => { st[i.dataset.k] = +i.value; draw(); });
  d.querySelector('#tucr').onchange = e => { st.crop = e.target.value; draw(); }; d.querySelector('#tuo').onchange = e => { st.round = e.target.checked; draw(); };
  const close = () => { d.remove(); removeEventListener('keydown', k); }, k = e => { if (e.key === 'Escape') close(); }; addEventListener('keydown', k);
  d.querySelector('#tux').onclick = close; d.onclick = e => { if (e.target === d) close(); };
  if (d.querySelector('#tubg')) d.querySelector('#tubg').onclick = async () => { const bt = d.querySelector('#tubg'); bt.disabled = true; bt.textContent = 'Changing the background… about 20 seconds';
    try { const j = await api(`orders/${order.id}/background`, { body: { url, back: d.querySelector('#tubk').value } }); toast('Done: your photo with the new background is in your gallery'); close(); orderPage(order.id); } catch (e) { toast(e.message); bt.disabled = false; bt.textContent = 'Change background'; } };
  d.querySelector('#tud').onclick = () => cv.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'headshot-' + st.crop + '.jpg'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('Downloaded'); }, 'image/jpeg', 0.94);
}

// ---------- teams: the admin buys places for the team in one look; each person joins with a link ----------
async function joinPage(code) {
  let t; try { t = await api('join/' + code); } catch (e) { $('#view').innerHTML = `${header()}<div class="wiz"><h1>Invite not found</h1><p class="lead">${esc(e.message)}</p></div>`; return; }
  const go2 = async () => { try { ORDER = (await api('join/' + code, { body: {} })).order; go('/start'); } catch (e) { toast(e.message); } };
  $('#view').innerHTML = `${header()}<div class="wiz"><p class="eyebrow">Headshots for your team</p><h1>${esc(t.name)} invited you</h1><p class="lead">Upload a few selfies and get ${t.photos} professional headshots in your team's look: ${t.styles.map(esc).join(', ')}. It's already paid for.</p>
    ${t.left ? (token ? `<button class="btn gold big" id="jg">Join and upload my selfies</button>` : `<div id="ab">${authBox()}</div>`) : '<p class="err">All the places in this team are taken. Ask your team admin to add more.</p>'}<p class="dim small" style="margin-top:14px">${t.left} place${t.left === 1 ? '' : 's'} left · your admin sees your finished headshots, never your selfies.</p></div>`;
  if (!t.left) return; if (token) $('#jg').onclick = go2; else bindAuth(go2);
}
async function teamPage() {
  if (!token) { $('#view').innerHTML = `${header()}<div class="wiz"><p class="eyebrow">Headsmith for teams</p><h1>Matching headshots for your whole team</h1><p class="lead">Your website, LinkedIn and pitch deck, with everyone in the same professional look. No photographer, no office day. Each person uploads selfies from home.</p>
      <div class="card"><div class="sum"><div><span>Per person</span><span>${cur(INFO.team.price)}</span></div><div><span>10+ people</span><span>10% off</span></div><div><span>25+ people</span><span>20% off</span></div><div><span>Each person gets</span><span>${INFO.packs[INFO.team.pack].photos} headshots</span></div></div></div><h2 style="margin-top:22px">Start your team</h2>${authBox()}</div>`; return bindAuth(() => teamPage()); }
  const q = new URLSearchParams(location.search); if (q.get('paid')) { try { await api(`teams/${q.get('t')}/confirm`, { body: { session: q.get('paid') } }); toast('Paid. Share the invite link with your team.'); } catch (e) { toast(e.message); } history.replaceState(null, '', '/team?t=' + q.get('t')); }
  const j = await api('teams'), open = q.get('t'), T = j.teams;
  const price = n => { const off = n >= 25 ? .2 : n >= 10 ? .1 : 0; return { each: INFO.team.price * (1 - off), off, total: INFO.team.price * (1 - off) * n }; };
  const teamCard = t => `<div class="card tcard"><div class="row" style="justify-content:space-between;align-items:center"><h2 style="margin:0">${esc(t.name)}</h2><span class="dim">${t.members.length} of ${t.seats} joined</span></div>
    ${t.status === 'paid' ? `<p>Send this link to your team. Each person signs up, uploads selfies, and gets their headshots.</p><div class="row"><input class="tin" readonly value="${esc(t.link)}" id="lk${t.id}" style="flex:1"><button class="btn dark" data-copy="${esc(t.link)}">Copy link</button></div>`
      : `<p>Ready to pay: ${t.seats} people × ${cur(t.price.each)}${t.price.off ? ` (${t.price.off * 100}% off)` : ''} = <b>${cur(t.price.total)}</b></p><button class="btn gold" data-pay="${t.id}">Pay and get the invite link</button>`}
    ${t.members.length ? `<table class="mt"><thead><tr><th>Person</th><th>Status</th><th>Headshots</th></tr></thead><tbody>${t.members.map(m => `<tr><td>${esc(m.email)}</td><td>${{ draft: m.photos ? `Uploading (${m.photos} selfies)` : 'Joined', paid: 'Starting', training: 'Learning their face', generating: 'Making photos', done: 'Ready', failed: 'Needs a retry' }[m.status] || esc(m.status)}${m.status !== 'done' && m.progress ? ` · ${m.progress}%` : ''}</td><td>${m.results.length ? `<div class="mrow">${m.results.slice(0, 4).map(u => `<a href="${u}?dl=1" download title="Download"><img src="${u}" alt="Headshot of ${esc(m.email)}" loading="lazy"></a>`).join('')}</div>` : '<span class="dim">–</span>'}</td></tr>`).join('')}</tbody></table>` : ''}
    <p class="dim small">Starred photos come first. Each person picks their favourites in their own gallery.</p></div>`;
  $('#view').innerHTML = `${header()}<div class="wiz" style="max-width:980px"><h1>Team headshots</h1>${T.map(teamCard).join('')}
    ${T.length ? '<details class="card auth-in"><summary><b>Set up another team</b></summary>' : '<div class="card auth-in"><h2 style="margin-top:0">Set up your team</h2>'}<label class="tl">Team or company name</label><input class="tin" id="tn" maxlength="80" placeholder="Acme Ltd">
      <label class="tl">How many people?</label><input class="tin" id="ts" type="number" min="3" max="500" value="5">
      <label class="tl">Your team's look (up to ${INFO.packs[INFO.team.pack].styles})</label><div class="styles-g">${Object.entries(INFO.styles).map(([k, n], i) => `<button class="sty" data-ts="${k}" aria-pressed="false">${art(k, i)}<b>${esc(n)}</b><span class="ck">✓</span></button>`).join('')}</div>
      <p id="tp" class="lead" style="margin:14px 0"></p><button class="btn dark" id="tmk">Continue</button>${T.length ? '</details>' : '</div>'}</div>`;
  let sty = []; const upd = () => { const n = Math.max(3, +$('#ts').value || 3), p = price(n); $('#tp').innerHTML = `${n} people × ${cur(p.each)}${p.off ? ` <span class="dim">(${p.off * 100}% off)</span>` : ''} = <b>${cur(p.total)}</b>`; }; upd(); $('#ts').oninput = upd;
  $$('[data-ts]').forEach(b => b.onclick = () => { const k = b.dataset.ts; if (sty.includes(k)) sty = sty.filter(x => x !== k); else if (sty.length < INFO.packs[INFO.team.pack].styles) sty.push(k); else return toast('Up to ' + INFO.packs[INFO.team.pack].styles + ' looks per team'); $$('[data-ts]').forEach(x => { const on = sty.includes(x.dataset.ts); x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); }); });
  $('#tmk').onclick = async () => { try { const r = await api('teams', { body: { name: $('#tn').value, seats: +$('#ts').value, styles: sty } }); history.replaceState(null, '', '/team?t=' + r.team.id); teamPage(); } catch (e) { toast(e.message); } };
  $$('[data-pay]').forEach(b => b.onclick = async () => { b.disabled = true; try { const r = await api(`teams/${b.dataset.pay}/checkout`, { body: {} }); if (r.url.startsWith('/')) { history.replaceState(null, '', r.url); teamPage(); } else location.href = r.url; } catch (e) { toast(e.message); b.disabled = false; } });
  $$('[data-copy]').forEach(b => b.onclick = () => navigator.clipboard.writeText(b.dataset.copy).then(() => toast('Invite link copied')));
  if (T.some(t => t.members.some(m => !['done', 'draft', 'failed'].includes(m.status)))) pollT = setTimeout(() => location.pathname === '/team' && teamPage(), 15000);
}
