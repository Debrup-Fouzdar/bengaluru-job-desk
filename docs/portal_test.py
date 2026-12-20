"""Exercise imports on intercepted pages only. No portal credentials or network calls."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    page = browser.new_page()
    page.route("**/*", lambda r: r.fulfill(content_type="text/html",body="<main></main>"))
    pools = {}
    for source, path, company, location in [
        ("LinkedIn", "jobs/view/", "artdeco-entity-lockup__subtitle", "artdeco-entity-lockup__caption"),
        ("Naukri", "job-listings-intern-", "comp-name", "locWdth"),
        ("Wellfound", "jobs/", "companyName", "location"),
    ]:
        page.goto(f"https://{source.lower()}.com/search")
        for script in ["core.js","portal.js"]:
            page.add_script_tag(path=str(root / script))
        cards = []
        for i in range(15):
            city = "Mumbai" if i==13 else "Bengaluru · Hybrid"
            status = "Applied" if i==12 else "Closed" if i==14 else "3 hours ago"
            if i==14:
                status="Applications closed"
            cards.append(f'<article><a href="/{path}{11000000+i}?ref=x">Frontend Intern</a>'
                         f'<div class="{company}">{source} Labs {i}</div><div class="{location}">{city}</div>'
                         f'<div>4-8 LPA</div><div>{status}</div></article>')
        page.locator("main").evaluate("(m,s)=>m.innerHTML=s", "".join(cards))
        jobs = page.evaluate("s=>{const now=Date.now();return readCards(s).map(r=>parseCard(r,s,now)).filter(Boolean)}", source)
        assert len(jobs)==12,(source,len(jobs))
        assert jobs[0]["pay"]==[400000,800000]
        pools["cards:"+source]=jobs
    page.unroute("**/*")
    page.add_init_script("""window.chrome??={};let d={},cb=[];chrome.storage={local:{
    get:async()=>d,set:async x=>{Object.assign(d,x);cb.forEach(f=>f(x,'local'))}},
    onChanged:{addListener:f=>{cb.push(f)}}};chrome.runtime={id:'mock'}""")
    page.goto((root/"desk.html").as_uri())
    page.evaluate("""p=>chrome.storage.local.set({...p,checked:Date.now(),total:1,failed:[],
      jobs:Array.from({length:12},(_,i)=>({id:'https://jobs.lever.co/demo/'+i,
      url:'https://jobs.lever.co/demo/'+i+'/apply',loc:'Bengaluru',source:'Lever',
      company:'Employer '+i,title:'Frontend Intern'}))})""",pools)
    page.wait_for_selector("article",timeout=4000)
    assert page.locator("article").count()==10
    page.click("#openMore")
    assert page.locator("article").count()==12
    for source in ("LinkedIn","Naukri","Wellfound"):
        column=page.locator(f'[data-portal="{source}"] > .portalRows')
        assert column.locator(".portalJob").count()==10
        assert "Labs 0" in column.inner_text()
        page.once("dialog",lambda d:d.accept())
        column.get_by_text("✓ Applied",exact=True).first.click()
        page.wait_for_function("s=>!document.querySelector('[data-portal='+s+'] > .portalRows').innerText.includes('Labs 0')",arg=source,timeout=2500)
        assert column.locator(".portalJob").count()==10
        assert "Labs 10" in column.inner_text()
    page.click('#freshPortals')
    page.wait_for_function("()=>document.querySelectorAll('#stats section > .portalRows .portalJob').length===3")
    for source in ("LinkedIn","Naukri","Wellfound"):
        column=page.locator(f'[data-portal="{source}"] > .portalRows')
        assert 'Labs 11' in column.inner_text() and 'Labs 10' not in column.inner_text()
    page.click('#freshPortals')
    page.wait_for_function("()=>!document.querySelectorAll('#stats section > .portalRows .portalJob').length")
    page.click('#previousPortals')
    assert page.locator('#stats section > .portalRows .portalJob').count()==30
    page.click('#previousPortals')
    page.evaluate('''async()=>{const copy={...(await chrome.storage.local.get(null))['cards:LinkedIn'][5],source:'Wellfound',id:'new-id',entrySignal:true}
       await chrome.storage.local.set({'cards:Wellfound':[copy]})}''')
    assert page.locator('#stats section > .portalRows .portalJob').count()==0
    print('New batches, previous results and cross-portal duplicates passed')
    browser.close()
    print("Three imports, four sets of ten, application exclusions and backfill passed")
