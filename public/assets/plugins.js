'use strict'
;(()=>{
  const get=id=>document.getElementById(id)
  const form=get('pform'), views=get('pviews'), search=get('psearch'), category=get('pcategory')
  const endpoint='/api/plugins/'
  let entries=[],user=null,view='browse',configured=false,busy=false,offline=false
  for (const name of ['Administration','Chat','Economy','Gameplay','Protection','Utilities','Worlds','Other']){
    category.add(new Option(name,name))
    form.elements.category.add(new Option(name,name))
  }
  const staff=()=>user && ['owner','staff'].includes(user.role)
  const date=n=>new Date(n).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})
  function notice(message,error=false){
    get('pnotice').textContent=message
    get('pnotice').dataset.error=error
  }
  async function request(body){
    const response=await fetch(endpoint,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'})
    if (response.status===404 && !body) return {configured:false,entries:[]}
    if (!response.headers.get('content-type')?.includes('application/json')) throw Error('The directory service is unavailable.')
    const data=await response.json()
    if (!response.ok) throw Error(data.error || 'The request failed. Try again.')
    return data
  }
  function select(next){
    view=next
    category.value=search.value=''
    get('pformpanel').hidden=true
    renderDirectory()
  }
  function showAccount(){
    get('plogin').hidden=!!user || !configured
    get('plogout').hidden=!user
    get('puser').textContent=user?'@'+user.login+(staff()?' · '+user.role:''):''
    get('pcount').textContent=entries.filter(p=>p.status==='pending').length
    for(const button of views.children){
      const key=button.dataset.view
      button.hidden=key==='mine'?!user:key!=='browse'&&!staff()
      if(button.hidden && key===view)view='browse'
    }
    get('psend').disabled=!user
    get('pformstatus').textContent=user?'':configured?'Sign in above to submit a release.':'Submissions are not open yet.'
  }
  async function reload(message=''){
    try{
      const data=await request()
      configured=data.configured
      entries=data.entries
      user=data.user
      offline=false
      notice(message)
    }catch(err){
      entries=[]
      user=null
      configured=false
      offline=true
      notice(err.message,true)
    }
    showAccount()
    renderDirectory()
  }
  async function save(body,message){
    if (busy)return
    busy=true
    const buttons=[...document.querySelectorAll('#plugins button')].filter(b=>!b.disabled)
    buttons.forEach(b=>b.disabled=true)
    try{
      await request(body)
      if(body.action==='submit'){form.reset();select('mine')}
      if(body.action==='logout')select('browse')
      await reload(message)
    }catch(err){
      notice(err.message,true)
      get('pnotice').scrollIntoView({block:'center'})
    }finally{
      busy=false
      buttons.forEach(b=>b.disabled=false)
      get('psend').disabled=!user
    }
  }
  function moderation(container,p){
    const pending=p.status==='pending'
    const review=document.createElement('form')
    const notes=document.createElement('input')
    notes.placeholder=pending?'Reason required for rejection':'Reason for unpublishing'
    notes.setAttribute('aria-label','Review note for '+p.name)
    notes.maxLength=240
    const row=document.createElement('div')
    row.className='prow'
    const action=(key,label)=>{
      const b=document.createElement('button')
      b.type='button'
      b.textContent=label
      b.className='btn '+(key==='approve'?'primary':'preject')
      b.onclick=()=>{
        notes.setCustomValidity(key!=='approve' && notes.value.trim().length<3?'Enter a reason of at least three characters.':'')
        if (!notes.reportValidity())return
        if(!confirm(label+' '+p.name+' '+p.tag+'?'))return
        save({action:key,id:p.id,revision:p.revision,reason:notes.value.trim()},
          p.name+({approve:' is now public.',reject:' was rejected.',unpublish:' was unpublished.'})[key])
      }
      row.append(b)
    }
    if(pending){action('approve','Approve');action('reject','Reject')}
    else action('unpublish','Unpublish')
    review.onsubmit=e=>e.preventDefault()
    review.append(notes,row)
    container.append(review)
  }
  function card(p){
    const node=get('ptemplate').content.firstElementChild.cloneNode(true)
    const find=s=>node.querySelector(s)
    find('h2').textContent=p.name
    find('small').textContent=p.tag+' · API '+p.api+' · submitted by @'+p.author
    find('.pbadge').textContent=p.category
    find('.pdesc').textContent=p.description
    const details=[]
    if (view!=='browse')details.push(p.status.toUpperCase()+' · submitted '+date(p.created))
    if (view==='browse')details.push('Approved '+date(p.reviewed))
    if (staff() && view!=='browse'){
      details.push(p.repo)
      for(const d of p.history||[])details.push(d.status+' by @'+d.reviewer+' · '+date(d.reviewed)+(d.reason?' — '+d.reason:''))
    }else if(view==='mine' && p.reason) details.push('Staff note — '+p.reason)
    if(p.digest){
      const checksum=document.createElement('details')
      const title=document.createElement('summary')
      title.textContent='Release checksum'
      checksum.append(title,document.createTextNode(p.digest))
      find('.plinks').before(checksum)
    }
    find('.pdetails').textContent=details.join('\n')
    const base='https://github.com/'+p.repo
    find('.psource').href=base+'/tree/'+encodeURIComponent(p.tag)
    find('.prelease').href=base+'/releases/tag/'+encodeURIComponent(p.tag)
    find('.pdownload').href=p.url
    if(p.digest)find('.pdownload').title=p.digest
    if(staff() && (view==='review'||view==='browse'))moderation(find('.padmin'),p)
    return node
  }
  function renderDirectory(){
    for(const b of views.children)b.setAttribute('aria-pressed',String(b.dataset.view===view))
    const q=search.value.trim().toLowerCase()
    const list=entries.filter(p=>{
      if(view==='mine')return p.authorId===user?.id
      if(view==='review')return p.status==='pending'
      if(view==='history')return p.status!=='pending'
      return p.status==='approved'
    }).filter(p=>(!category.value || category.value===p.category) &&
      [p.name,p.author,p.repo,p.description,p.tag,p.category].join(' ').toLowerCase().includes(q))
    list.sort((a,b)=>get('psort').value==='name'?a.name.localeCompare(b.name):(b.reviewed||b.created)-(a.reviewed||a.created))
    get('plist').replaceChildren(...list.map(card))
    get('pmeta').textContent=list.length?list.length+' '+({browse:'approved',mine:'submitted',review:'pending',history:'reviewed'})[view]+' release'+(list.length===1?'':'s'):''
    const empty=get('pempty')
    empty.hidden=list.length>0
    const filters=!!(category.value||q)
    get('pclear').hidden=!filters
    const [title,copy]=offline?['Directory unavailable','Use the refresh button to try again.']:
      filters?['No matching plugins','Try another name, author or category.']:
      ({browse:['No approved plugins yet',configured?'Submit a release for staff review to get the directory started.':'The directory is waiting for setup. You can preview the submission form above.'],
        mine:['No submissions yet','Submit a plugin to track its review here.'],
        review:['All caught up','New submissions will appear here for staff review.'],
        history:['No decisions yet','Approved, rejected and unpublished releases will appear here.']})[view]
    empty.querySelector('h2').textContent=title
    empty.querySelector('p').textContent=copy
  }
  views.onclick=e=>{
    const b=e.target.closest('button')
    if(b && !b.hidden)select(b.dataset.view)
  }
  get('preload').onclick=async()=>{
    if(busy)return
    busy=true
    get('preload').disabled=true
    try{await reload()}finally{busy=false;get('preload').disabled=false}
  }
  get('pclear').onclick=()=>select(view)
  get('submitPlugin').onclick=()=>{
    get('pformpanel').hidden=false
    if(configured && !user){
      get('plogin').focus()
      return
    }
    form.elements.name.focus()
    get('pformpanel').scrollIntoView({block:'center'})
  }
  get('cancelPlugin').onclick=()=>get('pformpanel').hidden=true
  get('plogout').onclick=()=>save({action:'logout'},'Signed out.')
  form.onsubmit=e=>{
    e.preventDefault()
    if(user)save({...Object.fromEntries(new FormData(form)),action:'submit'},'Submitted for staff review.')
  }
  search.oninput=category.onchange=get('psort').onchange=renderDirectory
  const failed=new URLSearchParams(location.search).has('signin')
  if(failed)history.replaceState(null,'','/plugins/')
  showAccount()
  reload(failed?'GitHub sign-in failed or expired. Please try again.':'')
})()
