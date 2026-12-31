# Headsmith as a brand-new customer: landing, pick pack, account, upload selfies, styles, pay (Stripe mock), AI (fal mock), gallery, favourites, downloads.
# node tools/mocks.js & ; FAL_KEY=x FAL_API=http://localhost:4995/ STRIPE_SECRET_KEY=x STRIPE_API=http://localhost:4996/ PUBLIC_URL=http://localhost:3993 DATA_DIR=/tmp/hsd PORT=3993 node server.js
from playwright.sync_api import sync_playwright
from PIL import Image
import random,os,json,urllib.request
U='http://localhost:3993'; ok=lambda c,m: print(('PASS ' if c else 'FAIL ')+m)
os.makedirs('/tmp/hs_selfies',exist_ok=True); files=[]
for i in range(9):
    im=Image.effect_noise((900,1200),60+i*5).convert('RGB'); f=f'/tmp/hs_selfies/s{i}.jpg'; im.save(f,quality=92); files.append(f)
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for tag,vp in [('desk',{'width':1300,'height':860}),('phone',{'width':390,'height':844})]:
        ctx=br.new_context(viewport=vp,accept_downloads=True); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.route('https://fonts.googleapis.com/**',lambda r:r.fulfill(status=200,content_type='text/css',body=''))
        pg.goto(U+'/'); ok('without the photoshoot' in pg.text_content('h1'),tag+' landing'); ok(pg.locator('.pk').count()==3,tag+' 3 packs'); pg.screenshot(path=f'/tmp/hs_{tag}_home.png',full_page=True)
        pg.click('.pk >> nth=0 >> a'); pg.wait_for_selector('[data-pk]'); ok('on' in pg.get_attribute('[data-pk=starter]','class'),tag+' pack from pricing preselected'); pg.click('#nx')
        pg.fill('#ae',f'qa{random.randint(1,999999)}@x.io'); pg.fill('#ap','secret123'); pg.click('#ago'); pg.wait_for_selector('#drop'); ok(pg.is_disabled('#nx'),tag+' cannot continue without selfies')
        pg.set_input_files('#fi',files[:4]); pg.wait_for_function("document.querySelectorAll('.th img').length===4"); ok(pg.is_disabled('#nx'),tag+' 4 selfies is not enough')
        pg.set_input_files('#fi',files[4:]); pg.wait_for_function("document.querySelectorAll('.th img').length===9",timeout=20000); pg.screenshot(path=f'/tmp/hs_{tag}_up.png',full_page=True)
        pg.click('[data-rm="0"]'); pg.wait_for_function("document.querySelectorAll('.th img').length===8"); ok(True,tag+' remove a selfie'); pg.click('#nx')
        pg.wait_for_selector('[data-g]'); ok(pg.is_disabled('#nx'),tag+' styles: needs a choice'); pg.click('[data-g=woman]'); pg.wait_for_selector('[data-g=woman].on')
        for s in ['corporate','office','outdoor','cafe']: pg.click(f'[data-s={s}]'); pg.wait_for_selector(f'[data-s={s}].on')
        pg.click('[data-s=doctor]'); pg.wait_for_timeout(300); ok('4 styles' in pg.text_content('#toast') and 'on' not in (pg.get_attribute('[data-s=doctor]','class') or ''),tag+' starter pack limited to 4 styles')
        pg.screenshot(path=f'/tmp/hs_{tag}_styles.png',full_page=True); pg.click('#nx'); pg.wait_for_selector('#pay'); ok('$29' in pg.text_content('#pay'),tag+' review shows $29')
        pg.click('#pay'); pg.wait_for_url('**/order/**'); pg.wait_for_selector('.gal',timeout=60000); ok(True,tag+' paid → AI ran → gallery')
        z=json.loads(urllib.request.urlopen('http://localhost:4995/zipcheck').read()); ok(z['ok'] and z['files']==8 and z['trigger']=='TOK',tag+f' fal got a valid zip of the 8 selfies {z}')
        ok(pg.locator('.gi').count()==40,tag+f' 40 headshots for Starter ({pg.locator(".gi").count()})'); pg.screenshot(path=f'/tmp/hs_{tag}_gal.png')
        pg.click('[data-fv] >> nth=0'); pg.wait_for_selector('[data-fv].on'); pg.click('[data-f=fav]'); ok(pg.locator('.gi').count()==1,tag+' favourites filter')
        pg.click('[data-f=office]'); ok(pg.locator('.gi').count()==10,tag+' style filter (10 per style)')
        with pg.expect_download() as d: pg.click('.gi >> nth=0 >> a')
        ok(open(d.value.path(),'rb').read(2)==b'\xff\xd8',tag+' download a headshot')
        pg.click('.gi >> nth=0 >> [data-ed]'); pg.wait_for_selector('.tu canvas'); pg.wait_for_function("document.querySelector('#tuc').width>0")
        w,h=pg.evaluate("[document.querySelector('#tuc').width,document.querySelector('#tuc').height]"); ok(w==h,tag+f' touch up: LinkedIn square crop {w}x{h}')
        pg.select_option('#tucr','cv'); w,h=pg.evaluate("[document.querySelector('#tuc').width,document.querySelector('#tuc').height]"); ok(abs(w/h-0.8)<0.02,tag+' touch up: CV 4:5 crop')
        pg.locator('[data-k=bright]').fill('20'); pg.locator('[data-k=smooth]').fill('5')
        with pg.expect_download() as d: pg.click('#tud')
        ok(open(d.value.path(),'rb').read(2)==b'\xff\xd8' and d.value.suggested_filename=='headshot-cv.jpg',tag+' touch up: download edited copy'); pg.screenshot(path=f'/tmp/hs_{tag}_tu.png')
        ok(pg.locator('#tubg').count()==1 and '6 left' in pg.inner_text('.tubg'),tag+' touch up: AI background change offered (6 per order)')
        n0=pg.evaluate("fetch('/api/orders',{headers:{Authorization:'Bearer '+localStorage.getItem('hs_token')}}).then(r=>r.json()).then(j=>j.orders[0].results.length)")
        pg.select_option('#tubk','office'); pg.click('#tubg'); pg.wait_for_selector('.tu',state='detached',timeout=30000); pg.wait_for_selector('.gi')
        n1=pg.evaluate("fetch('/api/orders',{headers:{Authorization:'Bearer '+localStorage.getItem('hs_token')}}).then(r=>r.json()).then(j=>[j.orders[0].results.length,j.orders[0].bgLeft])")
        ok(n1[0]==n0+1 and n1[1]==5,tag+f' AI background: new photo added, 5 left ({n0} -> {n1})')
        pg.goto(U+'/account'); pg.wait_for_selector('.ord'); ok('Ready' in pg.text_content('.ord'),tag+' my photos lists the order')
        ok(not errs,tag+' no page errors '+str(errs[:3])); ctx.close()
    br.close()
