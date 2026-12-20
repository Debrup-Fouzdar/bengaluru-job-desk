function setTheme(t){
 document.documentElement.dataset.theme=t
 const button=document.getElementById('theme')
 if(button)button.textContent=t==='dark'?'Light mode':'Dark mode'
}
chrome.storage.local.get('theme').then(({theme})=>setTheme(theme||'dark'))
chrome.storage.onChanged.addListener((c,a)=>{if(a==='local'&&c.theme)setTheme(c.theme.newValue)})
document.addEventListener('DOMContentLoaded',()=>{
 const button=document.getElementById('theme')
 if(button)button.onclick=async()=>{
 const theme=document.documentElement.dataset.theme==='light'?'dark':'light'
 await chrome.storage.local.set({theme});setTheme(theme)
 }
})
