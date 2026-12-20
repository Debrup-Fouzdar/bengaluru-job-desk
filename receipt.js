let running=false
async function fillForm(auto=false){
 if(running)return
 running=true
 try{
 const expected=location.href,details=await chrome.runtime.sendMessage('prepare')
 if(!details)return
 for(let i=0;i<60&&!document.querySelector('form input:is([type=email],[name=email],#email)');i++)await new Promise(r=>setTimeout(r,250))
 if(location.href!==expected)return
 const msg=await assist(expected,details.profile,details.pdf,auto||details.auto)
 if(details.auto)await chrome.runtime.sendMessage({type:"report",text:msg})
 const banner=document.createElement('button')
 banner.type='button';banner.textContent='Job desk · '+msg+'  ×'
 banner.style.cssText='position:fixed;bottom:12px;left:12px;max-width:350px;padding:14px;background:#075e52;color:white;z-index:2147483647;border:0;border-radius:12px;cursor:pointer'
 banner.onclick=()=>banner.remove()
 document.body.append(banner);setTimeout(()=>banner.remove(),11000)
 return msg
 }finally{running=false}
}
chrome.runtime.onMessage.addListener((m,s,reply)=>{
 if(m==='fill'||m==='auto'){fillForm(m==='auto').then(reply,()=>reply('Review the form manually.'));return true}
})
document.addEventListener('submit',e=>{
 if(e.isTrusted&&e.target.querySelector('input:is([type=email],[name=email],#email)'))chrome.runtime.sendMessage('submitted')
},true)
fillForm()
let loops=0
const timer=setInterval(()=>{
 if(++loops>1800)return clearInterval(timer)
 const text=document.body?.innerText.trim()||''
 if(text.length<4000&&!document.querySelector('input[type=email]')&&/thank you for applying|application (has been |was )?(successfully )?(submitted|received)|we.ve received your application/i.test(text)){
 chrome.runtime.sendMessage('receipt');clearInterval(timer)
 }
},2000)
