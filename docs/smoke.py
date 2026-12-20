from playwright.sync_api import sync_playwright
from pathlib import Path
import tempfile, os
d=str(Path(__file__).resolve().parents[1].resolve())
with sync_playwright() as w:
 c=w.chromium.launch_persistent_context(tempfile.mkdtemp(),executable_path=os.getenv('CHROMIUM'),headless=True,args=['--disable-dev-shm-usage'])
 c.set_default_timeout(4500)
 c.add_init_script("""window.memory={};let listeners=[],onChange=(...args)=>listeners.forEach(f=>f(...args));window.chrome=window.chrome||{};chrome.runtime={sendMessage:async()=>true};chrome.tabs={create:async x=>window.opened=x.url};chrome.storage={local:{set:async x=>{Object.assign(memory,x);onChange(x,'local')},remove:async keys=>{for(let k of [keys].flat())delete memory[k];onChange({},'local')},get:async()=>memory},onChanged:{addListener:f=>listeners.push(f)}}""")
 url='https://desk.test/desk.html'
 def serve(r):
  name=r.request.url.split('/')[-1]
  if name=='test-worker.js':
   return r.fulfill(content_type='application/javascript',body='''let data, listener
self.chrome={runtime:{onStartup:{addListener(){}},onInstalled:{addListener(){}}},
storage:{onChanged:{addListener:f=>listener=f},local:{get:async()=>data,set:async changes=>{Object.assign(data,changes);postMessage(changes)}}}}
importScripts("core.js","exceljs.min.js","excel.js")
onmessage=e=>{data=e.data;listener({"log:example":{}},'local')}''')
  path=Path(d)/name
  if path.is_file():return r.fulfill(path=str(path))
  r.abort()
 c.route('https://desk.test/**',serve)
 page=c.new_page();page.on("pageerror",lambda e:print("ERROR",e));page.goto(url);page.wait_for_selector('#fields input')
 for k,v in [('first','Test'),('last','User'),('email','test@example.com'),('phone','1234567890'),('city','Bengaluru'),('college','Test College')]:
  page.fill('#profile [name='+k+']',v)
 page.locator('#profile button').first.click()
 page.click('#theme');assert page.locator('html').get_attribute('data-theme')=='light';page.click('#theme');assert page.locator('html').get_attribute('data-theme')=='dark'
 for name in ('one.pdf','two.pdf'):
  page.set_input_files('#pdf',{'name':name,'mimeType':'application/pdf','buffer':b'%PDF-test'})
  page.wait_for_function('name=>document.getElementById("file").textContent.includes(name)',arg=name)
 print('profile and replacement pass')
 page.evaluate("""async()=>chrome.storage.local.set({checked:Date.now(),total:1,failed:[],jobs:[{title:'Developer Intern',company:'Example',source:'Lever',loc:'Bengaluru',id:'https://jobs.lever.co/example/1',url:'https://jobs.lever.co/example/1/apply'}]})""")
 page.wait_for_selector('article')
 page.select_option('#age','24');assert page.locator('article').count()==0;page.select_option('#age','')
 page.select_option('#method','auto')
 page.click('#pick')
 assert '(1)' in page.inner_text('#run')
 page.select_option('#method','manual')
 page.get_by_text('Save',exact=True).click();page.click('#saved');page.wait_for_selector('article')
 page.on('dialog',lambda a:a.accept());page.get_by_text('Mark applied').click();page.click('#past');page.wait_for_selector('article');print('tracker pass')
 page.evaluate('''()=>{
    window.showSaveFilePicker=async()=>(await navigator.storage.getDirectory()).getFileHandle('test.xlsx',{create:true})
    window.excelWorker=new Worker('test-worker.js')
    excelWorker.onmessage=e=>chrome.storage.local.set(e.data)
    excelWorker.onerror=e=>{throw new Error(e.message)}
    chrome.storage.onChanged.addListener(changes=>{
      if(Object.keys(changes).some(k=>k.startsWith('log:')))excelWorker.postMessage(memory)
    })
 }''')
 page.click('#sync');page.wait_for_function('()=>!!memory.workbookHash');page.evaluate('window.oldHash=memory.workbookHash')
 page.locator('article select').select_option('Interview')
 page.wait_for_function('()=>memory.workbookHash!==window.oldHash')
 assert page.evaluate('''async()=>{
   const file=await excelHandle()
   const book=await new ExcelJS.Workbook().xlsx.load(await (await file.getFile()).arrayBuffer())
   const sheet=book.getWorksheet('Applications')
   return sheet.rowCount===2 && sheet.getCell('D2').value==='Interview' && !!sheet.getCell('C2').value
 }''')
 page.evaluate('''async()=>{
    window.oldHash=memory.workbookHash
    await chrome.storage.local.set({'log:second':{id:'second',company:'Example Two',title:'Backend Intern',source:'Wellfound',date:day(),status:'Confirmed',loc:'Bengaluru'}})
 }''')
 page.wait_for_function('()=>memory.workbookHash!==window.oldHash')
 assert page.evaluate('''async()=>{
    const book=await new ExcelJS.Workbook().xlsx.load(await (await (await excelHandle()).getFile()).arrayBuffer())
    const sheet=book.getWorksheet('Applications')
    return sheet.rowCount===3 && sheet.getCell('A3').value==='Example Two' && book.getWorksheet('Daily progress').getCell('F2').value===2
 }''')
 page.evaluate('''async()=>{
    const f=await excelHandle(),w=await f.createWritable()
    await w.write('external edit');await w.close()
    excelWorker.postMessage(memory)
 }''')
 page.wait_for_function("()=>memory.excelMessage.includes('edited outside')")
 assert page.evaluate("async()=>await (await (await showSaveFilePicker()).getFile()).text()")=='external edit'
 print('Background Excel status, application date, single row and external edit protection passed')
 page.click('#newmail')
 for k,v in [('company','NewCo'),('title','React Intern'),('loc','Hybrid Bengaluru'),('to','hiring@example.com')]:
  page.fill('#emailForm [name='+k+']',v)
 assert 'React Intern at NewCo' in page.input_value('#emailForm [name=subject]')
 page.click('#emailForm .go');page.wait_for_selector('text=Mark sent')
 assert 'mail.google.com' in page.evaluate('window.opened')
 page.select_option('#work','hybrid')
 assert page.locator('article').count()==1
 page.select_option('#work','')
 with page.expect_download() as dl:page.click('#excel')
 from zipfile import ZipFile
 with ZipFile(dl.value.path()) as z:
  assert z.testzip() is None
  assert b'Daily progress' in z.read('xl/workbook.xml')
  assert b'Interview' in z.read('xl/sharedStrings.xml')
 print('Gmail, hybrid filter, Excel export passed')
 page.evaluate('''()=>{chrome.runtime.getManifest=()=>({oauth2:{client_id:'mock'}});chrome.identity={getAuthToken:async()=>({token:'mock'})};window.fetch=async (url,options)=>{if(url.endsWith('userinfo'))return {ok:true,json:async()=>({email:'test@example.com'})};window.sample=JSON.parse(options.body).raw;return {ok:true,json:async()=>({id:'mock-id'})}}}''')
 page.click('#newmail')
 for k,v in [('company','Sample'),('title','Support Intern'),('loc','Bengaluru'),('to','hiring@example.com')]:
  page.fill('#emailForm [name='+k+']',v)
 page.click('#sendPdf');page.wait_for_function('()=>!!window.sample')
 from email import policy,message_from_bytes
 from base64 import urlsafe_b64decode
 msg=message_from_bytes(urlsafe_b64decode(page.evaluate('sample')+'==='),policy=policy.default)
 assert msg['To']=='hiring@example.com' and 'Support Intern' in msg['Subject']
 att=list(msg.iter_attachments())[0]
 assert att.get_filename()=='two.pdf' and att.get_payload(decode=True)==b'%PDF-test'
 page.wait_for_selector('#compose',state='hidden')
 print('Mock Gmail API, recipient, subject and latest attachment passed')
 page.click('#remove');page.wait_for_function('()=>document.querySelector("#view").disabled')
 p=c.new_page();p.route('https://jobs.lever.co/**',lambda r:r.fulfill(content_type='text/html',body='<form onsubmit="event.preventDefault();document.title=\'sent\'"><input name=name><input type=email name=email><input type=file name=resume><button>Apply</button></form>'))
 p.goto('https://jobs.lever.co/example/1/apply')
 p.add_script_tag(path=d+'/apply.js')
 for send in [False,True]:
  p.evaluate("""send=>assist(location.href,{first:'A',last:'B',email:'a@example.com'},{name:'test.pdf',content:'data:application/pdf;base64,JVBERg=='},send)""",send)
  assert (p.title()=='sent')==send
  assert p.locator('[type=file]').evaluate('x=>x.files.length')==1
 p.reload();p.add_script_tag(path=d+'/apply.js')
 print('switch mode passed')
 for extra,send,expected in [("",False,False),("<input type=checkbox>",True,True),("<div class=captcha></div>",True,False),("",True,True)]:
  p.evaluate('x=>{document.title="";document.querySelector("form").insertAdjacentHTML("beforeend",x)}',extra)
  print(p.evaluate("""send=>assist(location.href,{first:'A',last:'B',email:'a@example.com'},{name:'test.pdf',content:'data:application/pdf;base64,JVBERg=='},send)""",send))
  assert (p.title()=='sent')==expected
  p.reload();p.add_script_tag(path=d+'/apply.js')
 p.evaluate("""()=>{chrome.runtime.onMessage={addListener:()=>{},removeListener:()=>{}};document.querySelector('form').insertAdjacentHTML('beforeend','<label>Start date?<input required name=start></label>');window.attempt=assist(location.href,{first:'A',last:'B',email:'a@example.com'},{name:'test.pdf',content:'data:application/pdf;base64,JVBERg=='},true)}""")
 p.wait_for_function("()=>document.activeElement.name==='start'")
 assert p.title()!='sent'
 p.fill('[name=start]','Tomorrow')
 box=p.locator('body > div').last.bounding_box()
 p.mouse.click(box['x']+50,box['y']+box['height']-34)
 p.wait_for_function("()=>document.title==='sent'")
 print('Required question pause and resume passed')
 watcher=Path(d,'popup.js').read_text().split('function watchReceipt(')[1]
 p.add_script_tag(content='function watchReceipt('+watcher)
 p.evaluate('''async()=>{await chrome.storage.local.set({tracked:{status:'Saved'}});watchReceipt(location.href,'tracked');document.body.insertAdjacentHTML('beforeend','<div role="alert">Your application was submitted.</div>')}''')
 p.wait_for_function("async()=>(await chrome.storage.local.get('tracked')).tracked.status==='Confirmed'")
 print('Portal receipt watcher passed')
 c.close()
