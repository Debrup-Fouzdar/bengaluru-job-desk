// Runs only after the user clicks the extension while viewing the linked Gmail draft.
async function attachInCompose(to,subject,pdf){
 if(location.origin!=='https://mail.google.com')return 'Open the Gmail draft first.'
 const inputs=[...document.querySelectorAll('input[name=subjectbox]')].filter(x=>x.value===subject&&x.getClientRects().length)
 if(inputs.length!==1)return 'Check the subject or attach the PDF manually.'
 const scope=inputs[0].closest('[role=dialog]')||document.body
 const emails=new Set([...scope.querySelectorAll('[email],[data-hovercard-id],input[name=to]')].map(x=>x.getAttribute('email')||x.getAttribute('data-hovercard-id')||x.value).filter(x=>x&&x.includes('@')).map(x=>x.trim().toLowerCase()))
 if(emails.size!==1||!emails.has(to.toLowerCase()))return 'Cannot verify the recipient. Attach manually.'
 if(scope.querySelector('[download_url],a[href*="attid="]')||scope.innerText.includes(pdf.name))return 'Check existing attachments before adding a PDF.'
 const boxes=[...scope.querySelectorAll('[contenteditable=true][role=textbox]')].filter(x=>x.getClientRects().length)
 if(boxes.length!==1)return 'Cannot identify the message editor. Attach manually.'
 const dt=new DataTransfer()
 dt.items.add(new File([Uint8Array.from(atob(pdf.content.split(',')[1]),c=>c.charCodeAt(0))],pdf.name,{type:'application/pdf'}))
 for(const type of ['dragenter','dragover','drop'])boxes[0].dispatchEvent(new DragEvent(type,{dataTransfer:dt,bubbles:true,cancelable:true}))
 await new Promise(r=>setTimeout(r,1800))
 return scope.innerText.includes(pdf.name)?'PDF name visible. Check upload completion and recipient before sending.':'Could not confirm upload. Check attachments and add manually if missing.'
}
