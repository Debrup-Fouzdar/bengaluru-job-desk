let chain=Promise.resolve()
function serialize(fn){const result=chain.then(fn);chain=result.catch(()=>{});return result}
importScripts('core.js')
let pending
async function scan(){
 const jobs=new Map(),failed=[],list=[]
 for(const [site,boards] of Object.entries(sources))for(const [slug,company] of Object.entries(boards))list.push({site,slug,company})
 const total=list.length
 async function run(){
 while(list.length){
 const {site,slug,company}=list.shift(),lev=site==='lever'
 try{
 const res=await fetch(lev?'https://api.lever.co/v0/postings/'+slug+'?mode=json':'https://boards-api.greenhouse.io/v1/boards/'+slug+'/jobs',{signal:AbortSignal.timeout(13000),credentials:'omit',cache:'no-store',redirect:'error'})
 if(!res.ok)throw Error()
 const data=await res.json()
 for(const raw of lev?data:data.jobs){
 const j=parseJob(raw,company,site)
 if(j)jobs.set(j.id,j)
 }
 }catch{failed.push(company)}
 }}
 await Promise.all(Array.from({length:5},run))
 const result={failed,total,checked:Date.now()}
 if(failed.length<total)result.jobs=[...jobs.values()].sort((a,b)=>b.score-a.score)
 await chrome.storage.local.set(result)
}
function refresh(){return pending??=scan().finally(()=>pending=null)}
chrome.runtime.onInstalled.addListener(()=>{chrome.alarms.create('jobs',{periodInMinutes:1440});refresh();chrome.tabs.create({url:'desk.html'})})
chrome.alarms.onAlarm.addListener(a=>{if(a.name==='jobs')refresh()})
chrome.runtime.onMessage.addListener((m,s,reply)=>{
 if(m==='scan'){refresh().then(()=>reply('done'),()=>reply('failed'));return true}
 if(m?.type==='report'&&s.tab&&s.frameId===0){
 const k='fill'+s.tab.id
 serialize(async()=>{const t=(await chrome.storage.session.get(k))[k];if(t&&!t.submitted&&t.id===key(s.url))await chrome.storage.session.set({[k]:{...t,done:String(m.text).slice(0,250)}})}).then(()=>reply(true),()=>reply(false))
 return true
 }
 if(!s.tab||s.frameId!==0||!['prepare','begin','submitted','receipt'].includes(m))return
 serialize(()=>handle(m,s)).then(v=>reply(v||null),()=>reply(null))
 return true
})
async function handle(m,s){
 const token='fill'+s.tab.id,session=chrome.storage.session,db=chrome.storage.local
 const a=(await session.get(token))[token],url=new URL(s.url)
 if(!a||a.origin!==url.origin||!hosts.includes(url.hostname)||Date.now()-a.time>3600000)return
 const log='log:'+a.id
 const state=await db.get([log,'profile','pdf','jobs'])
 const prev=state[log]
 if(prev&&!['Saved','Check receipt'].includes(prev.status))return
 if(m==='receipt'){
 const path=new URL(a.id).pathname
 if(!a.submitted||Date.now()-a.submitted>300000||!(url.pathname===path||url.pathname.startsWith(path+'/')))return
 if(prev?.status!=='Check receipt')return
 await db.set({[log]:changed(prev,'Confirmed',day(a.submitted))})
 await session.remove(token);return
 }
 if(key(s.url)!==a.id||a.submitted)return
 if(a.run&&m!=='submitted'){
 const grant=(await session.get(a.run))[a.run]
 if(!grant||grant.until<Date.now()||grant.signature!==JSON.stringify([state.profile,state.pdf?.revision||state.pdf?.date,state.pdf?.name]))return
 }
 if(m==='prepare'&&a.used)return
 const job=state.jobs?.find(j=>j.id===a.id)||prev
 if(!job||!city(job.loc)||!['Lever','Greenhouse'].includes(job.source))return
 if(m==='prepare'){
 if(prev?.status==='Check receipt'||!state.profile||!state.pdf)return
 if(!prev)await db.set({[log]:changed(job,'Saved')})
 await session.set({[token]:{...a,used:true}})
 return {profile:state.profile,pdf:state.pdf,auto:!!a.auto}
 }
 if(m==='begin'&&(!a.used||!a.auto))return
 if((m==='submitted'||m==='begin')&&prev?.status==='Saved'){
 await session.set({[token]:{...a,submitted:Date.now()}})
 await db.set({[log]:changed({...job,resume:state.pdf?.name,attempt:day()},'Check receipt')});return true
 }
}
chrome.tabs.onRemoved.addListener(id=>chrome.storage.session.remove(['fill'+id,'draft'+id]))
