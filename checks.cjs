const {parseJob,day,key}=require('./core.js'), assert=require('node:assert/strict')
assert.equal(day(Date.parse('2026-12-19T18:30:00Z')),'2026-12-20')
assert.equal(key('https://www.linkedin.com/jobs/search/?currentJobId=123456789'),key('https://www.linkedin.com/jobs/view/test-123456789/'))
assert.equal(key('https://jobs.lever.co/abc/1/apply?ref=1'),key('https://jobs.lever.co/abc/1/'))
assert.throws(()=>key('javascript:alert(1)'))
const gh=(name,title)=>parseJob({location:{name},title,absolute_url:'https://job-boards.greenhouse.io/company/jobs/1'},'Example','greenhouse')
assert(gh('Bangalore, India','Java Developer Intern'))
assert(!gh('Delhi','Software Engineering Intern'))
assert(!gh('Remote India','Developer Intern'))
assert(!gh('Bengaluru','Senior Associate Engineer'))
assert(!gh('Bengaluru','Marketing Intern'))
assert(parseJob({categories:{location:'Remote - Bengaluru',commitment:'Intern'},text:'Software Engineer',applyUrl:'https://jobs.lever.co/ex/1/apply'},'Example','lever'))
console.log('10 checks passed')
const vm=require('node:vm'),fs=require('node:fs')
const store=()=>{const m={};return {get:async()=>({...m}),set:async obj=>Object.assign(m,obj),remove:async k=>delete m[k]}}
const local=store(),session=store(),event={addListener:()=>{}}
const ctx=vm.createContext({URL,importScripts:()=>{},chrome:{storage:{local,session},tabs:{onRemoved:event},runtime:{onInstalled:event,onMessage:event},alarms:{onAlarm:event}}})
for(const file of ['core.js','worker.js'])vm.runInContext(fs.readFileSync(__dirname+'/'+file,'utf8'),ctx)
async function test(){
const job=parseJob({categories:{location:'India',allLocations:['Bangalore']},workplaceType:'hybrid',text:'SDE Intern',applyUrl:'https://jobs.lever.co/demo/abc/apply'},'Example','lever')
assert(ctx.isHybrid(job))
assert(!ctx.isHybrid({loc:'Bengaluru',title:'Non-hybrid engineer'}))
const log='log:'+job.id
await local.set({jobs:[job],profile:{first:'Sample'},pdf:{name:'mock'}})
const s={tab:{id:3},url:job.url}
const token={auto:true,time:Date.now(),id:job.id,origin:new URL(job.url).origin}
assert(!await ctx.handle('prepare',s))
await session.set({fill3:token})
assert(!await ctx.handle('prepare',{...s,url:job.url.replace('abc','xyz')}))
assert((await ctx.handle('prepare',s)).pdf)
assert.equal((await local.get())[log].status,'Saved')
assert(await ctx.handle('begin',s))
assert(!await ctx.handle('begin',s))
assert.equal((await local.get())[log].status,'Check receipt')
await ctx.handle('receipt',{...s,url:job.url.replace('abc','xyz')})
assert.equal((await local.get())[log].status,'Check receipt')
await ctx.handle('receipt',s)
assert.equal((await local.get())[log].status,'Confirmed')
await session.set({fill3:token})
assert(!await ctx.handle('prepare',s))
assert.equal(ctx.changed({status:'Confirmed',date:'2026-12-19'},'Interview').applied,'2026-12-19')
console.log('Hybrid, session, receipt, duplicate and date checks passed')
}
test().then(cancelled).catch(e=>{console.error(e);process.exitCode=1})
async function cancelled(){
 const j=gh('Bengaluru','Software Intern')
 await local.set({jobs:[j],profile:{first:'Sample'},pdf:{name:'v2.pdf',revision:'2'}})
 await session.set({fill5:{id:j.id,time:Date.now(),origin:new URL(j.url).origin,run:'run:test',auto:true},'run:test':{signature:'stale',until:Date.now()+60000}})
 const s={tab:{id:5},url:j.url}
 assert(!await ctx.handle('prepare',s))
 await session.remove('run:test')
 assert(!await ctx.handle('prepare',s))
 console.log('Changed PDF and cancelled run checks passed')
}
