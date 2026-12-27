const $=s=>document.querySelector(s), root=document.documentElement
const toggle=$('#theme'), modal=$('dialog'), field=$('#query'), results=$('#results'), hamb=$('#hamb')
toggle.onclick=()=>{
  root.classList.toggle('light')
  localStorage.setItem('steorra-theme',root.className)
  toggle.setAttribute('aria-pressed',root.classList.contains('light'))
}
function nav(open){
  document.body.classList.toggle('navopen',open)
  hamb.setAttribute('aria-expanded',open)
}
hamb.onclick=()=>nav(!document.body.classList.contains('navopen'))
document.addEventListener('click',e=>{
  if(!e.target.closest('aside, #hamb')||e.target.closest('aside a'))nav(false)
})
const current=$('aside .current')
if(current&&current.offsetTop>innerHeight-160)$('aside').scrollTop=current.offsetTop-130
document.querySelectorAll('.copy').forEach(button=>button.onclick=async()=>{
  const text=button.closest('.snippet').querySelector('code').textContent
  try{await navigator.clipboard.writeText(text)}
  catch{
    const tmp=document.createElement('textarea')
    tmp.value=text
    document.body.append(tmp)
    tmp.select()
    const ok=document.execCommand('copy')
    tmp.remove()
    if(!ok)return
  }
  button.querySelector('span').textContent='Copied!'
  setTimeout(()=>button.querySelector('span').textContent='Copy',1500)
})
const filter=$('.filter')
if(filter)filter.oninput=()=>{
  let count=0
  document.querySelectorAll('.typegroup').forEach(group=>{
    const q=filter.value.trim().toLowerCase()
    let matches=0
    group.querySelectorAll('a').forEach(a=>{
      a.hidden=!(group.id+'.'+a.innerText).toLowerCase().includes(q)
      if(!a.hidden)matches++
    })
    count+=matches
    group.hidden=!matches
  })
  $('#empty').hidden=count>0
}
let rows=[],index=0,entries
const normalize=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'')
function active(i,scroll=true){
  if(!rows.length)return
  index=(i+rows.length)%rows.length
  rows.forEach((r,j)=>r.classList.toggle('active',j===index))
  if(scroll)rows[index].scrollIntoView({block:'nearest'})
}
function render(){
  if(!entries)return
  results.replaceChildren()
  let q=normalize(field.value)
  const found=q?entries.map(([title,tag,path,desc])=>{
    const key=normalize(title),word=normalize(title.split('.').pop())
    const rank=key===q?0:word===q?1:key.startsWith(q)?2:word.startsWith(q)?3:key.includes(q)?4:normalize(desc).includes(q)?5:10
    return {title,tag,path,rank}
  }).filter(r=>r.rank<10).sort((a,b)=>a.rank-b.rank||a.title.length-b.title.length).slice(0,35):entries.slice(0,7).map(([title,tag,path])=>({title,tag,path}))
  rows=found.map(({title,tag,path},i)=>{
    const row=document.createElement('a')
    row.className='searchrow'
    row.href=path
    row.append($('#resulticon').content.cloneNode(true),document.createTextNode(title))
    const small=document.createElement('small')
    small.textContent=tag
    row.append(small)
    row.onmouseenter=()=>active(i,false)
    row.onclick=()=>modal.close()
    results.append(row)
    return row
  })
  if(!rows.length)results.innerHTML='<p>No matching guides or symbols. Try a class or method name.</p>'
  results.scrollTop=0
  active(0,false)
}
async function search(){
  nav(false)
  if(!modal.open)modal.showModal()
  field.value=''
  field.focus()
  if(!entries){
    results.innerHTML='<p>Loading documentation…</p>'
    try{entries=await (await fetch('/assets/search.json')).json()}
    catch{results.innerHTML='<p>Could not load the index. Close and reopen search to retry.</p>';return}
  }
  render()
}
field.oninput=render
$('.searchbtn').onclick=search
$('#dismiss').onclick=()=>modal.close()
modal.onclick=e=>{if(e.target===modal)modal.close()}
document.addEventListener('keydown',e=>{
  if(((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k')||(!modal.open&&e.key==='/'&&!e.target.matches('input,textarea'))){
    e.preventDefault();search();return
  }
  if(e.key==='Escape')nav(false)
  if(!modal.open)return
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault();active(index+(e.key==='ArrowDown'?1:-1))
  }
  if(e.key==='Enter'&&e.target===field&&rows[index]){e.preventDefault();rows[index].click()}
})
