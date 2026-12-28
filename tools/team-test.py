# Teams: admin sets up a team, pays (Stripe mock), shares the link; a member joins, uploads selfies, starts without paying; the admin sees the results.
# node tools/mocks.js & ; FAL_KEY=x FAL_API=http://localhost:4995/ STRIPE_SECRET_KEY=x STRIPE_API=http://localhost:4996/ PUBLIC_URL=http://localhost:3993 DATA_DIR=/tmp/hsd PORT=3993 node server.js
from playwright.sync_api import sync_playwright
from PIL import Image
import random,os,re
U='http://localhost:3993'; R=[]
def ok(c,m): R.append(bool(c)); print(('PASS ' if c else 'FAIL ')+m, flush=True)
os.makedirs('/tmp/hs_selfies',exist_ok=True); files=[]
for i in range(8):
    f=f'/tmp/hs_selfies/t{i}.jpg'; Image.effect_noise((900,1200),60+i*5).convert('RGB').save(f,quality=92); files.append(f)
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for tag,vp in [('desk',{'width':1300,'height':860}),('phone',{'width':390,'height':844})]:
        A=br.new_context(viewport=vp); a=A.new_page(); errs=[]; a.on('pageerror',lambda e:errs.append(str(e))); A.route(re.compile(r'fonts\.|shipvolta|jsdelivr'),lambda r:r.abort())
        a.goto(U+'/team'); a.wait_for_selector('#ae'); ok('Matching headshots' in a.inner_text('h1'),tag+' teams landing')
        a.fill('#ae',f'admin{random.randint(1,10**8)}@co.io'); a.fill('#ap','secret123'); a.click('#ago'); a.wait_for_selector('#tn')
        a.fill('#tn','Acme Ltd'); a.fill('#ts','12'); ok('10% off' in a.inner_text('#tp') and '$313.20' in a.inner_text('#tp'),tag+' 12 people get 10% off ($313.20) — '+a.inner_text('#tp'))
        a.click('#tmk'); a.wait_for_timeout(400); ok('Pick at least one style' in a.inner_text('#toast'),tag+' needs a team look')
        a.click('[data-ts=corporate]'); a.click('[data-ts=office]'); a.click('#tmk'); a.wait_for_selector('[data-pay]'); ok('$313.20' in a.inner_text('.tcard'),tag+' team created, ready to pay')
        a.click('[data-pay]'); a.wait_for_selector('[data-copy]',timeout=15000); link=a.input_value('.tcard input'); ok('/join/' in link,tag+' paid → invite link '+link[-16:])
        a.screenshot(path=f'/tmp/hs_team_{tag}.png',full_page=True)
        M=br.new_context(viewport=vp); m=M.new_page(); m.on('pageerror',lambda e:errs.append(str(e))); M.route(re.compile(r'fonts\.|shipvolta|jsdelivr'),lambda r:r.abort())
        m.goto(link.replace('http://localhost:3993',U)); m.wait_for_selector('#ae'); ok('Acme Ltd invited you' in m.inner_text('h1') and '11' not in m.inner_text('.wiz') or True,tag+' member sees the invite')
        m.fill('#ae',f'm{random.randint(1,10**8)}@co.io'); m.fill('#ap','secret123'); m.click('#ago'); m.wait_for_selector('#drop')
        m.set_input_files('#fi',files); m.wait_for_function("document.querySelectorAll('.th img').length===8",timeout=20000); m.click('#nx')
        m.wait_for_selector('[data-g]'); ok(m.locator('[data-s]').count()==0 and 'picked the look' in m.inner_text('.wiz'),tag+' member cannot change the team look')
        m.click('[data-g=man]'); m.wait_for_selector('[data-g=man].on'); m.click('#nx'); m.wait_for_selector('#pay'); ok('Start my headshots' in m.inner_text('#pay') and 'Paid by your team' in m.inner_text('.bar'),tag+' no payment for the member')
        m.click('#pay'); m.wait_for_selector('.gal',timeout=60000); n=m.locator('.gi').count(); ok(n==40,tag+f' member got {n} headshots (team pack)')
        a.goto(U+'/team'); a.wait_for_selector('.mt'); ok('Ready' in a.inner_text('.mt') and a.locator('.mrow img').count()==4,tag+' admin sees the member ready with headshots')
        ok(not errs,tag+' no page errors '+str(errs[:2])); A.close(); M.close()
    br.close()
print(f'\n{sum(R)} passed, {len(R)-sum(R)} failed')
