// Send-only Gmail API. Tokens are kept by chrome.identity, never stored in the job log.
const authScopes=['https://www.googleapis.com/auth/gmail.send','https://www.googleapis.com/auth/userinfo.email']
function b64(s){
 const b=new TextEncoder().encode(s)
 let out=''
 for(let i=0;i<b.length;i+=8192)out+=String.fromCharCode(...b.subarray(i,i+8192))
 return btoa(out)
}
function mime(j,pdf){
 if(!/^[a-z0-9_.+%-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(j.to)||/[\r\n]/.test(j.subject))throw Error('Check the recipient or subject.')
 if(!pdf?.content)throw Error('Choose a PDF first.')
 const encoded=pdf.content.split(',')[1]
 if(!encoded?.startsWith('JVBERi')&&!encoded?.startsWith('JVBER'))throw Error('Check the PDF attachment.')
 const filename=pdf.name.replace(/[^a-zA-Z0-9._ -]/g,'_').replace(/\.pdf$/i,'').slice(0,90)+'.pdf'
 const boundary='jobdesk_'+crypto.randomUUID()
 const wrap=x=>x.match(/.{1,76}/g).join('\r\n')
 const subj=Array.from(j.subject).join('').match(/.{1,10}/gu).map(x=>'=?UTF-8?B?'+b64(x)+'?=').join('\r\n ')
 const msg=['To: '+j.to,'Subject: '+subj,'MIME-Version: 1.0','Content-Type: multipart/mixed; boundary="'+boundary+'"','','--'+boundary,'Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',wrap(b64(j.message)),'--'+boundary,'Content-Type: application/pdf; name="'+filename+'"','Content-Disposition: attachment; filename="'+filename+'"','Content-Transfer-Encoding: base64','',wrap(encoded),'--'+boundary+'--',''].join('\r\n')
 return btoa(msg).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
}
async function connectGmail(){
 if(!chrome.runtime.getManifest().oauth2?.client_id)throw Error('Set up the Chrome OAuth client in Gmail settings first, or use Open Gmail draft.')
 const {token}=await chrome.identity.getAuthToken({interactive:true,scopes:authScopes})
 const headers={Authorization:'Bearer '+token}
 const res=await fetch('https://www.googleapis.com/oauth2/v2/userinfo',{headers,redirect:'error'})
 if(!res.ok){await chrome.identity.removeCachedAuthToken({token});throw Error('Could not verify Google account. Reconnect Gmail.')}
 const user=await res.json()
 if(!user.email||user.email.toLowerCase()!==data.profile?.email.trim().toLowerCase())throw Error('Google account differs from your saved application email. Check your Chrome profile.')
 $('connection').textContent='Connected · '+user.email
 return {headers,email:user.email}
}
$('connect').onclick=()=>connectGmail().catch(e=>alert(e.message))
$('localManifest').onclick=()=>{
 const id=$('client').value.trim()
 if(!/^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/i.test(id))return alert('Use a Chrome Extension client ID, never a client secret.')
 const manifest=chrome.runtime.getManifest()
 manifest.oauth2={client_id:id,scopes:authScopes}
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([JSON.stringify(manifest,null,2)],{type:'application/json'}))
 a.download='manifest.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
$('extId').textContent=chrome.runtime.id||''
async function sendGmail(j){
 const btn=$('sendPdf')
 if(btn.disabled)return
 btn.disabled=true
 try{
 const pdf=data.pdf,raw=mime(j,pdf),auth=await connectGmail()
 if(!confirm('Send this email now?\nFrom '+auth.email+'\nTo '+j.to+'\n'+j.subject+'\nPDF: '+pdf.name+'\n\n'+j.message))return
 await navigator.locks.request('job:'+j.id,async()=>{
 const state=await db.get(['log:'+j.id,'pdf','profile'])
 const old=state['log:'+j.id]
 if(old&&!['Saved','Draft'].includes(old.status))throw Error('Already attempted. Check your application log.')
 if(state.pdf?.content!==pdf.content||state.profile?.email.toLowerCase()!==auth.email.toLowerCase())throw Error('Applicant or PDF changed. Review again.')
 const item={...j,resume:pdf.name,attempt:day()}
 await record(item,'Check receipt')
 let response
 try{
 response=await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send',{method:'POST',headers:{...auth.headers,'Content-Type':'application/json'},body:JSON.stringify({raw}),redirect:'error',signal:AbortSignal.timeout(45000)})
 }catch{throw Error('Delivery uncertain. Check Gmail Sent before retrying.')}
 if(!response.ok){
 if(response.status>=400&&response.status<500)await record(item,'Draft')
 throw Error('Gmail returned '+response.status+'. Check Sent and your Gmail setup.')
 }
 const result=await response.json()
 if(!result.id)throw Error('Check Gmail Sent before retrying.')
 await record({...item,messageId:result.id,note:'Sent via Gmail. Employer response pending.'},'Confirmed')
 $('compose').close();mode='past';await render();notice('Sent with '+pdf.name+' to '+j.to)
 })
 }catch(err){alert(err.message)}finally{btn.disabled=false}
}
