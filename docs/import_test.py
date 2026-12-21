"""Test the popup-to-dashboard flow on three intercepted portal layouts."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
cases = [
    ("Naukri", "https://www.naukri.com/backend-jobs-in-bangalore",
     """<ul><li><div class="srp-jobtuple-wrapper"><div class="internship-tuple">
     <h2><a href="/job-listings-intern-example-121225503973">Software Developer Intern</a></h2>
     <a class="comp-name" href="/sample-jobs">Example Labs</a>
     <div>Unpaid</div><div class="loc-wrap">Bengaluru</div></div></div></li></ul>""",
     ["Software Developer Intern"]),
    ("LinkedIn", "https://www.linkedin.com/jobs/search-results/?currentJobId=123456789",
     """<div role="button">Another role in Bengaluru</div>
     <div><a href="/company/example/life/">Example Labs</a>
     <div><p><a href="/jobs/view/123456789/?ref=x">SDE-I (Backend)</a></p></div>
     <p>Bengaluru, Karnataka, India · 2 months ago · 100 applicants</p></div>""",
     ["SDE-I (Backend)"]),
    ("Wellfound", "https://wellfound.com/location/bangalore",
     """<div><a href="/company/sample"><img alt="Logo"></a>
     <a href="/company/sample">Example Labs</a>
     <div><div><a href="/jobs/1234-java">Java Developer</a><div>Internship</div></div>
     <div>In office • Bengaluru</div><div>2 days ago</div></div>
     <div><div><a href="/jobs/1235-test">QA Intern</a></div><div>In office • Chennai</div></div>
     <div><div><a href="/jobs/1236-senior">Senior Engineer</a></div>
     <div>In office • Bengaluru</div><div>6 years of experience</div></div></div>""",
     ["Java Developer"]),
]
with sync_playwright() as w:
    browser=w.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    context=browser.new_context()
    context.set_default_timeout(4000)
    portal=context.new_page()
    popup=context.new_page()
    desk=context.new_page()
    storage={}
    errors=[]
    for page in (popup,desk):
        page.on('pageerror',lambda err:errors.append(str(err)))
    for name,url,markup,expected in cases:
        portal.route('**/*',lambda r:r.fulfill(content_type='text/html',body=markup))
        portal.goto(url)
        portal.add_script_tag(path=str(root/"portal.js"))
        cards=portal.evaluate("s=>readCards(s)",name)
        if name=="Wellfound":
            portal.evaluate("filterWellfound(['/jobs/1234-java'])")
            assert portal.get_by_text("Java Developer").is_visible()
            assert not portal.get_by_text("Senior Engineer").is_visible()
            portal.get_by_text("Show all").click()
            assert portal.get_by_text("Senior Engineer").is_visible()
        popup.goto('about:blank')
        popup.add_init_script("""window.chrome??={};chrome.tabs={query:async()=>[{id:1,url:window.name}]};
            chrome.storage={local:{get:async()=>window.data,set:async x=>Object.assign(window.data,x)},
            onChanged:{addListener:()=>{}}};window.data={};
            chrome.scripting={executeScript:async({func,args})=>[{result:func.name==='readCards'?window.cards:[]}]}""")
        popup.evaluate("url=>window.name=url",url)
        popup.goto((root/'popup.html').as_uri())
        popup.evaluate('rows=>{window.cards=rows}',cards)
        popup.click('#importJobs')
        popup.wait_for_function("()=>!document.querySelector('#importJobs').disabled")
        key='cards:'+name
        storage[key]=popup.evaluate("k=>window.data[k]",key)
        assert [j['title'] for j in storage[key]]==expected,(name,popup.inner_text('#msg'),errors)
        print(name, 'popup import passed')
    portal.goto("https://www.linkedin.com/jobs/search-results/?currentJobId=88888888")
    portal.set_content("""<div>Unable to load the page. Job id provided may not be valid or the job posting has been removed.</div>
    <div role="button" componentkey="job-card-component-ref-88888888">Backend Intern<br>Removed<br>Bengaluru</div>
    <div role="button" componentkey="job-card-component-ref-99999999">Selected, Software Engineer Intern (Verified job)<br>Software Engineer Intern<br>New Labs<br>Bengaluru (Hybrid)<br>300K INR/yr - 600K INR/yr<br>1 day ago</div>
    <div role="button" componentkey="job-card-component-ref-77777777">Frontend Intern<br>Old Labs<br>Bengaluru<br>Applied</div>""")
    for script in ['core.js','portal.js']:
        portal.add_script_tag(path=str(root/script))
    found=portal.evaluate("readCards('LinkedIn').map(c=>parseCard(c,'LinkedIn')).filter(Boolean)")
    assert len(found)==1 and found[0]['title']=='Software Engineer Intern' and found[0]['company']=='New Labs' and found[0]['pay']==[300000,600000],found
    portal.evaluate("url=>hideSeenRows('LinkedIn',[url])",found[0]['url'])
    assert not portal.get_by_text('New Labs').is_visible()
    portal.get_by_text('Show hidden repeats').click()
    assert portal.locator('[componentkey$="99999999"]').is_visible()
    print("LinkedIn button cards survive a failed detail pane")
    def import_linkedin():
        popup.evaluate("url=>window.name=url",portal.url)
        popup.goto((root/'popup.html').as_uri())
        popup.evaluate('rows=>{window.cards=rows}',portal.evaluate("readCards('LinkedIn')"))
        popup.click('#importJobs')
        popup.wait_for_function("()=>!document.querySelector('#importJobs').disabled")
    import_linkedin()
    assert popup.locator('a[href*="/jobs/view/99999999/"]').count()==1,popup.inner_text("body")
    assert not popup.locator('#portal').is_visible()
    portal.goto("https://www.linkedin.com/jobs/view/456789123/")
    portal.set_content("""<main><div><div><a href="/company/sample">Example Tech</a></div><p>Software Engineer Intern</p><p>Greater Bengaluru Area · 2 weeks ago · Over 100 people clicked apply</p></div><div>On-site</div><button>Apply</button><h2>About the job</h2><p>Training provided</p></main>""")
    for script in ['core.js','portal.js']:
        portal.add_script_tag(path=str(root/script))
    direct=portal.evaluate("readCards('LinkedIn')")
    assert len(direct)==1 and direct[0]['company']=='Example Tech' and direct[0]['title']=='Software Engineer Intern',direct
    import_linkedin()
    assert popup.input_value('[name=company]')=='Example Tech'
    print("LinkedIn direct links and standalone job passed")
    portal.goto("https://wellfound.com/role/l/software-engineer/bangalore#jobdesk-filter")
    portal.set_content(cases[-1][2])
    portal.evaluate("()=>{window.chrome??={};chrome.storage={local:{getKeys:async()=>[],get:async()=>({})}}}")
    for script in ['core.js','portal.js','wellfound.js']:
        portal.add_script_tag(path=str(root/script))
    portal.get_by_text('Show all').wait_for()
    assert not portal.get_by_text('Senior Engineer').is_visible()
    assert portal.get_by_text('Java Developer').is_visible()
    portal.evaluate("""()=>document.body.insertAdjacentHTML('beforeend','<section><a href="/company/demo">Demo</a><div><a href="/jobs/555555-frontend">Frontend Developer</a><div>Bengaluru</div><div>1 year of exp</div></div></section>')""")
    portal.get_by_text('Frontend Developer').wait_for(state='hidden')
    portal.get_by_text('Show all').click()
    assert portal.get_by_text('Senior Engineer').is_visible()
    print('Wellfound automatic filter, late results and undo passed')
    desk.add_init_script("""window.chrome??={};window.data={};chrome.runtime={id:'test'};
        chrome.storage={local:{get:async()=>window.data,set:async x=>Object.assign(window.data,x)},onChanged:{addListener:()=>{}}}""")
    desk.goto((root/'desk.html').as_uri())
    desk.evaluate('async state=>{window.data=state;await render()}',storage)
    for name,*_ in cases:
        assert desk.locator('[data-portal="'+name+'"] > .portalRows .portalJob').count()==1
    link=desk.evaluate("portalAddress('Naukri',{roles:'Backend',kind:'both'})")
    assert link=='https://www.naukri.com/backend-jobs-in-bangalore?k=backend&l=bangalore&experience=0&qproductJobSource=2&naukriCampus=true'
    assert 'qinternshipFlag=true' in desk.evaluate("portalAddress('Naukri',{roles:'Backend',kind:'internships'})")
    desk.fill('#profile [name=college]', '   Test College')
    assert desk.input_value('#profile [name=college]')=='Test College'
    desk.evaluate("""async()=>{const j=window.data['cards:Wellfound'][0]
        j.minMonths=12
        await render()}""")
    rows=desk.locator('[data-portal="Wellfound"] .portalJob')
    assert rows.count()==0
    desk.fill('#prefs [name=experience]','1')
    desk.evaluate("document.querySelector('#prefs').requestSubmit()")
    desk.wait_for_function("()=>window.data.prefs?.experience==='1'")
    assert rows.count()==1
    assert 'software-engineer/bangalore#jobdesk-filter' in desk.evaluate("portalAddress('Wellfound',{})")
    assert 'Software+Developer+Intern+Bengaluru' in desk.evaluate("portalAddress('LinkedIn',{})")
    assert 'Fresher' in desk.evaluate("portalAddress('LinkedIn',{kind:'jobs'})")
    assert not errors,errors
    print('Three dashboard columns and Naukri routing passed')
    browser.close()
