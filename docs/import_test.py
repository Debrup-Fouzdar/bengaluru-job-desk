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
    assert not errors,errors
    print('Three dashboard columns and Naukri routing passed')
    browser.close()
