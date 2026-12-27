'use strict'
;(()=>{
  const get=id=>document.getElementById(id)
  const form=get('pform'), views=get('pviews'), search=get('psearch')
  const endpoint='/api/plugins/'
  let entries=[],user=null,view='browse',configured=false,busy=false,offline=false
  const categories=['Administration','Chat','Economy','Gameplay','Protection','Utilities','Worlds','Other']
  const version=get('pversion'), detail=get('pdetail'), sort=get('psort')
  let profiles={}, projects=[], category='', grid=false, preview=false, route='', active=''
  const latest=new Set()
  let saved=new Set()
  try{saved=new Set(JSON.parse(localStorage.getItem('steorra.saved')||'[]'))}catch{}
  for(const name of categories)form.elements.category.add(new Option(name,name))
  function el(tag,cls='',text=''){
    const node=document.createElement(tag)
    node.className=cls
    node.textContent=text
    return node
  }
  const icon=i=>get('ptiles').content.children[i].cloneNode(true)
  function link(text,href,cls='',i){
    const a=el('a',cls,text)
    a.href=href
    if(i!==undefined)a.prepend(icon(i))
    return a
  }
  function button(text,cls,click,i){
    const b=el('button',cls,text)
    b.type='button'
    b.onclick=click
    if(i!==undefined)b.prepend(icon(i))
    return b
  }
  const idOf=p=>String(p.profileId||p.authorId)
  const keyOf=p=>[idOf(p),p.repo,p.name].join('/').toLowerCase()
  const projectUrl=(p,pin=true)=>'#project/'+encodeURIComponent(keyOf(p))+(pin?'/'+encodeURIComponent(p.id||p.tag):'')
  const authorUrl=p=>'#user/'+idOf(p)
  const releaseTime=p=>p.reviewed||p.created
  const newest=(a,b)=>releaseTime(b)-releaseTime(a)
  function group(){
    const groups=new Map()
    for(const p of entries.filter(p=>p.status==='approved').sort(newest)){
      const key=keyOf(p)
      if(!groups.has(key))groups.set(key,[])
      groups.get(key).push(p)
    }
    projects=[...groups.values()]
    latest.clear()
    for(const v of projects)latest.add(v[0])
  }
  function select(next){
    get('pformpanel').hidden=true
    category=search.value=version.value=''
    if(location.hash==='#'+next)navigate()
    else location.hash=next
  }
  function navigate(){
    const [page,value]=location.hash.slice(1).split('/')
    route=page||'browse'
    try{active=decodeURIComponent(value||'')}catch{active=''}
    if(route==='review'||route==='history'){active=route==='history'?'history':'pending';route='staff'}
    view=['browse','saved','mine','staff'].includes(route)?route:'browse'
    get('pformpanel').hidden=true
    showAccount()
    renderDirectory()
  }
  function showAccount(){
    get('plogin').hidden=!!user || !configured
    get('plogout').hidden=!user||preview
    const account=get('puser')
    account.hidden=!user||preview
    if(user){
      account.href='#user/'+user.id
      account.replaceChildren(avatar(user.id),'@'+user.login+(staff()?' · '+user.role:''))
    }
    get('pcount').textContent=entries.filter(p=>p.status==='pending').length
    for(const b of views.children){
      const key=b.dataset.view
      b.hidden=key==='mine'?!user||preview:key==='staff'&&!staff()
      if(b.hidden && key===view)view='browse'
    }
    get('psend').disabled=!user||preview
    get('pformstatus').textContent=preview?'Preview only. Submissions are disabled.':user?'':configured?'Sign in above to submit a release.':'Submissions are not open yet.'
  }
  let flags={},profileHidden=false,selectedId='',staffTab=''
  const stamp=n=>new Date(n).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})
  function staffDemo(){
    const base=samples().map((p,i)=>({...p,id:'sample'+i,authorId:p.profileId,created:p.reviewed-3600000,
      revision:2,history:[{reviewer:'PreviewStaff',status:'approved',reviewed:p.reviewed}]}))
    const pending=[1,4,5].map((i,j)=>({...base[i],id:'update'+i,tag:'v1.3.0',revision:1,status:'pending',
      history:[],reviewed:null,created:Date.now()-(3-j)*3600000}))
    return [...pending,...base]
  }
  function demoDecision(body){
    if(!staff() || !preview)throw Error('Preview is unavailable.')
    const reviewer='PreviewStaff', reviewed=Date.now()
    if(['hideProfile','restoreProfile'].includes(body.action)){
      flags[body.profileId]={hidden:body.action==='hideProfile',revision:body.revision+1,reason:body.reason,reviewer,reviewed}
    }else{
      const p=entries.find(p=>p.id===body.id)
      if(!p || p.revision!==body.revision)throw Error('Refresh the preview.')
      if(body.action==='note'){
        p.notes=[...(p.notes||[]),{text:body.reason,reviewer,created:reviewed}]
      }else{
        const status={approve:'approved',reject:'rejected',unpublish:'removed'}[body.action]
        if(!status)throw Error('This action is disabled in preview.')
        p.status=status
        p.reviewed=reviewed
        p.history.push({status,reviewer,reviewed,reason:body.reason})
      }
      p.revision++
    }
    group()
    navigate()
  }
  function staffInput(label,hint,action,submit,destructive=false){
    const box=el('form','sinput')
    const input=el('input')
    input.placeholder=hint
    input.required=true
    input.minLength=3
    input.maxLength=240
    input.setAttribute('aria-label',label)
    const send=el('button','btn'+(destructive?' preject':''),action)
    box.append(el('strong','',label),input,send)
    box.onsubmit=e=>{
      e.preventDefault()
      if(input.value.trim().length<3){input.setCustomValidity('Enter at least three characters.');input.reportValidity();return}
      submit(input.value.trim())
    }
    input.oninput=()=>input.setCustomValidity('')
    return box
  }
  function inspectCreator(p){
    const id=idOf(p), data=profiles[id]||{}, state=flags[id]||{}
    const node=el('article','pentry')
    const title=el('div','prow')
    title.append(avatar(id),link('@'+p.author,authorUrl(p),'pauthor'),el('span','pbadge',state.hidden?'Hidden':'Visible'))
    node.append(title,el('h2','',data.display||p.author),el('p','',data.bio||'No custom bio.'))
    if(state.reviewed)node.append(el('small','', (state.hidden?'Hidden':'Restored')+' by @'+state.reviewer+' · '+stamp(state.reviewed)+' — '+state.reason))
    node.append(el('small','','Only the custom name and bio are affected. The GitHub handle, avatar and projects stay visible.'))
    if(data.display||data.bio||state.hidden){
      const label=state.hidden?'Restore profile text':'Hide profile text'
      node.append(staffInput('Internal reason','Visible only to staff',label,reason=>{
        if(confirm(label+' for @'+p.author+'?'))save({action:state.hidden?'restoreProfile':'hideProfile',profileId:id,revision:state.revision||0,reason},label+' · @'+p.author)
      },!state.hidden))
    }
    node.append(el('strong','','Published projects'))
    for(const v of projects.filter(v=>idOf(v[0])===id))node.append(link(v[0].name,projectUrl(v[0]),'pauthor'))
    return node
  }
  function inspectRelease(p){
    const node=card(p)
    const admin=node.querySelector('.padmin')
    node.querySelector('.picon').replaceWith(tile(p))
    const line=el('div','saudit')
    line.append(el('small','','Submitted '+stamp(p.created)+' · '+p.repo))
    if(!preview)line.append(el('small','','Asset #'+p.assetId+' · '+p.url.split('/').pop()))
    const previous=projects.find(v=>keyOf(v[0])===keyOf(p))?.[0]
    if(p.status==='pending'){
      line.append(el('strong','',previous?'Version update · '+p.tag:'New submission · '+p.tag))
      if(previous){
        line.append(el('small','','Only '+p.tag+' is under review here. Previously approved versions remain available.'))
        line.append(link('Current release · '+previous.tag,projectUrl(previous),'pauthor'))
        if(!preview)line.append(link('Compare source on GitHub','https://github.com/'+p.repo+'/compare/'+encodeURIComponent(previous.tag)+'...'+encodeURIComponent(p.tag),'pauthor'))
      }
      line.append(el('p','','Check the submitter, tagged source, JAR and API compatibility before approving.'))
    }
    for(const d of p.history||[])line.append(el('small','',d.status+' by @'+d.reviewer+' · '+stamp(d.reviewed)+(d.reason?' — '+d.reason:'')))
    admin.before(line)
    if(['pending','approved'].includes(p.status)){
      admin.append(el('strong','','Decision message · visible to submitter'))
      moderation(admin,p)
    }
    const notes=el('div','saudit')
    for(const n of p.notes||[])notes.append(el('small','','@'+n.reviewer+' · '+stamp(n.created)),el('p','',n.text))
    node.append(notes,staffInput('Private staff note','Visible only to staff','Add note',reason=>
      save({action:'note',id:p.id,revision:p.revision,reason},'Staff note added.')))
    return node
  }
  function renderStaff(){
    if(!staff())return
    const tab=['pending','approved','history','profiles'].includes(active)?active:'pending'
    const filter=get('sfilter'), query=get('squery')
    const records={
      pending:entries.filter(p=>p.status==='pending').sort((a,b)=>a.created-b.created),
      approved:entries.filter(p=>p.status==='approved').sort(newest),
      history:entries.filter(p=>p.status!=='pending').sort(newest)
    }
    records.profiles=[...new Map(records.approved.slice().reverse().map(p=>[idOf(p),p])).values()].sort((a,b)=>a.author.localeCompare(b.author))
    get('srole').textContent=preview?'Practice with sample data. Reload the page to reset.':'Signed in as @'+user.login+' · '+user.role
    for(const b of get('stabs').children){
      b.setAttribute('aria-pressed',String(tab===b.dataset.tab))
      b.querySelector('strong').textContent=records[b.dataset.tab].length
      b.onclick=()=>select('staff/'+b.dataset.tab)
    }
    const creators=tab==='profiles'
    if(tab!==staffTab){
      staffTab=tab
      query.value=''
      selectedId=location.hash.split('/')[2]||''
      const names=creators?['All profiles','Hidden','Visible']:tab==='history'?['All decisions','Approved','Rejected','Removed']:['All categories',...categories]
      filter.replaceChildren(...names.map((name,i)=>new Option(name,i?name:'')))
    }
    const q=query.value.trim().toLowerCase()
    const list=records[tab].filter(p=>{
      const status=creators?(flags[idOf(p)]?.hidden?'Hidden':'Visible'):tab==='history'?p.status:p.category
      return (!filter.value||filter.value.toLowerCase()===status.toLowerCase()) &&
        [p.name,p.author,p.repo,p.tag,idOf(p),profiles[idOf(p)]?.display,...(p.history||[]).map(d=>d.reviewer)].join(' ').toLowerCase().includes(q)
    })
    const chosen=list.find(p=>p.id===selectedId)||list[0]
    selectedId=chosen?.id||''
    get('smeta').textContent=list.length+(creators?' profile':' release')+(list.length===1?'':'s')+(tab==='pending'?' · Oldest first':'')
    const inspect=get('sinspect')
    get('slist').replaceChildren(...list.map(p=>{
      const b=button('','sitem',()=>{
        selectedId=p.id
        renderStaff()
        if(matchMedia('(max-width:760px)').matches)inspect.scrollIntoView({block:'start'})
      })
      b.setAttribute('aria-pressed',String(p===chosen))
      const info=el('span','')
      info.append(el('strong','',creators?'@'+p.author:p.name+' · '+p.tag),
        el('small','',creators?(flags[idOf(p)]?.hidden?'Hidden':'Visible'): '@'+p.author+' · '+(tab==='history'?p.status:'API '+p.api)))
      b.append(creators?avatar(idOf(p)):tile(p),info)
      return b
    }))
    inspect.replaceChildren(chosen?(creators?inspectCreator(chosen):inspectRelease(chosen)):
      el('div','pentry',q||filter.value?'No matching records.':tab==='pending'?'All caught up. No releases are waiting for review.':'No records yet.'))
  }
  get('squery').oninput=get('sfilter').onchange=renderStaff
  get('srefresh').onclick=()=>preview?renderStaff():get('preload').click()
  function samples(){
    const rows=[
      ['MultiWorld','Worlds','Create persistent worlds, manage their visibility and travel between them with a Bedrock world picker.','KanadeBlue','124839201'],
      ['Harbor','Protection','Protect builds with shared claims, trusted visitors and configurable borders.','Rainforge','demo1'],
      ['Copper Ledger','Economy','Player balances, shop payments and a searchable transaction history.','VoxelSmith','demo2'],
      ['Campfire','Chat','Keep conversations local with proximity chat, custom channels and staff tools.','Rainforge','demo1'],
      ['Trail Guide','Gameplay','Set waypoints, explore trails and find your way home.','VoxelSmith','demo2'],
      ['Beacon','Administration','Manage server announcements and schedule restarts from a single menu.','Rainforge','demo1']
    ]
    const list=rows.map(([name,category,description,author,profileId],i)=>({
      name,category,description,author,profileId,repo:author+'/'+name.replaceAll(' ','-'),status:'approved',
      api:i===4?'1.0':'1.1',tag:i===1?'v1.2.0':'v1.0.0',reviewed:Date.now()-86400000*(i+1),
      overview:i===0?'Create flat, survival-flat or overworld destinations. Only administrators can open the picker or run MultiWorld commands.\n\n/mw create lobby flat 42\n/mw publish lobby\n/mw tp lobby':''
    }))
    return [...list,{...list[1],api:'1.0',tag:'v1.1.0',reviewed:Date.now()-86400000*12}]
  }
  async function reload(message=''){
    try{
      const data=await request()
      configured=data.configured
      preview=!configured && ['localhost','127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).has('preview')
      entries=preview?staffDemo():data.entries
      profiles=preview?{demo1:{display:'Rainforge',bio:'Building protection and chat tools for Bedrock.'},demo2:{display:'VoxelSmith',bio:'Developer of Copper Ledger and Trail Guide.'}}:data.profiles||{}
      flags=data.moderation||{}
      profileHidden=data.profileHidden
      user=preview?{id:'preview',login:'PreviewStaff',role:'staff'}:data.user
      offline=false
      notice(message)
    }catch(err){
      entries=[]
      user=null
      configured=preview=false
      profiles={}
      offline=true
      notice(err.message,true)
    }
    get('pdemo').hidden=!preview
    group()
    navigate()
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
  async function save(body,message){
    if (busy)return
    busy=true
    const buttons=[...document.querySelectorAll('#plugins button')].filter(b=>!b.disabled)
    buttons.forEach(b=>b.disabled=true)
    try{
      if(preview){demoDecision(body);notice('Preview · '+message);return}
      await request(body)
      if(body.action==='submit'){form.reset();select('mine')}
      if(body.action==='logout'){form.reset();select('browse')}
      await reload(message)
    }catch(err){
      notice(err.message,true)
      get('pnotice').scrollIntoView({block:'center'})
    }finally{
      busy=false
      buttons.forEach(b=>b.disabled=false)
      get('psend').disabled=!user||preview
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
      b.textContent=label+' '+p.tag
      b.className='btn '+(key==='approve'?'primary':'preject')
      b.onclick=()=>{
        notes.setCustomValidity(key!=='approve' && notes.value.trim().length<3?'Enter a reason of at least three characters.':'')
        if (!notes.reportValidity())return
        if(!confirm(label+' '+p.name+' '+p.tag+'? This decision applies only to this release.'))return
        save({action:key,id:p.id,revision:p.revision,reason:notes.value.trim()},
          p.name+' '+p.tag+({approve:' is now public.',reject:' was rejected.',unpublish:' was unpublished.'})[key])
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
    if(view==='mine' && p.status==='pending'){
      const live=projects.find(v=>keyOf(v[0])===keyOf(p))?.[0]
      details.push(p.tag+' is awaiting staff approval.'+(live?' '+live.tag+' remains available.':''))
    }
    if (view==='staff')details.length=0
    else if (staff() && view!=='browse'){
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
    if(p.overview && view!=='browse')find('.pdesc').after(el('p','poverview',p.overview))
    if(preview && view==='staff')find('.plinks').remove()
    if(staff() && view==='browse')find('.padmin').append(button('Manage release','btn',()=>{
      staffTab=''
      select('staff/approved/'+p.id)
    }))
    return node
  }
  function avatar(id){
    const box=el('span','pavatar')
    box.append(icon(15))
    if(/^\d+$/.test(id)){
      const img=el('img')
      img.alt=''
      img.referrerPolicy='no-referrer'
      img.onload=()=>box.replaceChildren(img)
      img.src='https://avatars.githubusercontent.com/u/'+id+'?s=160'
    }
    return box
  }
  function tile(p){
    const i=categories.indexOf(p.category)+1
    const box=el('span','ptile tone'+i)
    box.append(icon(i))
    return box
  }
  function bookmark(p){
    const key=(preview?'sample:':'')+keyOf(p)
    const b=button('','pmark',()=>{
      if(saved.has(key))saved.delete(key)
      else saved.add(key)
      try{localStorage.setItem('steorra.saved',JSON.stringify([...saved]))}
      catch{notice('Bookmarks will only last until this page closes.',true)}
      if(view==='saved')renderDirectory()
      else sync()
    },9)
    function sync(){
      b.setAttribute('aria-pressed',String(saved.has(key)))
      b.title=(saved.has(key)?'Unsave ':'Save ')+p.name
      b.setAttribute('aria-label',b.title)
    }
    sync()
    return b
  }
  function summary(versions){
    const p=versions[0], node=el('article','pproject'), body=el('div','pbody')
    const title=el('div','prow ptitle')
    const heading=el('h2')
    heading.append(link(p.name,projectUrl(p,!latest.has(p))))
    title.append(heading,link('@'+p.author,authorUrl(p),'pauthor'))
    const meta=el('div','prow pstats')
    meta.append(el('span','pbadge',p.category),el('span','pchip','API '+p.api),
      el('span','',versions.length+(versions.length===1?' version':' versions')),el('span','','Updated '+date(p.reviewed)))
    body.append(title,el('p','',p.description),meta)
    node.append(tile(p),body,bookmark(p))
    return node
  }
  function profile(id){
    const owned=projects.filter(v=>idOf(v[0])===id)
    const self=user && user.id===id
    if(!self && !owned.length)return false
    const login=self?user.login:owned[0][0].author, data=profiles[id]||{}
    const header=el('section','pintro')
    const info=el('div','pbody')
    info.append(el('h2','',data.display||login),el('small','','@'+login+' · GitHub'))
    if(flags[id]?.hidden || self && profileHidden)info.append(el('small','',' · Profile text hidden from visitors'))
    if(data.bio)info.append(el('p','',data.bio))
    header.append(avatar(id),info)
    if(!preview)header.append(link('GitHub','https://github.com/'+encodeURIComponent(login),'btn',11))
    detail.append(header)
    if(self && !preview){
      const edit=el('form','pedit pentry')
      const fields=[['display','Display name',40],['bio','Short bio',200]]
      for(const [key,label,max] of fields){
        const row=el('label','',label)
        const input=el('input')
        input.name=key
        input.maxLength=max
        input.value=data[key]||''
        row.append(input)
        edit.append(row)
      }
      const submit=el('button','btn primary','Save profile')
      edit.append(el('small','','Your GitHub handle stays visible. Your profile becomes public when you have an approved project.'),submit)
      edit.hidden=true
      header.append(button('Edit profile','btn',()=>{edit.hidden=!edit.hidden}))
      edit.onsubmit=e=>{
        e.preventDefault()
        save({action:'profile',...Object.fromEntries(new FormData(edit))},'Profile saved.')
      }
      detail.append(edit)
    }
    detail.append(el('h2','psection','Projects ('+owned.length+')'))
    for(const group of owned)detail.append(summary(group))
    if(!owned.length)detail.append(el('p','','No published projects yet.'))
    document.title='@'+login+' · SteorraBE Plugins'
    return true
  }
  function project(key){
    const versions=projects.find(v=>keyOf(v[0])===key)
    if(!versions)return false
    const selected=location.hash.split('/')[2]
    const p=selected?versions.find(v=>encodeURIComponent(v.id||v.tag)===selected):versions[0]
    if(!p)return false
    const header=el('section','pintro'), body=el('div','pbody')
    body.append(el('h2','',p.name),link('@'+p.author,authorUrl(p),'pauthor'),el('p','',p.description))
    header.append(tile(p),body,bookmark(p))
    body.append(el('small','',p.tag+' · API '+p.api+' · Approved '+date(p.reviewed)))
    if(!preview)header.append(link('Download '+p.tag,p.url,'btn primary',12))
    if(user && user.id===idOf(p))header.append(button('Submit new version','btn',()=>{
      form.reset()
      for(const name of ['name','category','description','overview','api'])form.elements[name].value=p[name]||''
      form.elements.name.readOnly=true
      form.dataset.repo=p.repo
      get('pformpanel').querySelector('h2').textContent='New version of '+p.name
      get('pformpanel').hidden=false
      form.elements.url.focus()
      get('pformpanel').scrollIntoView({block:'center'})
    }))
    const layout=el('div','ppage'),main=el('div'),sidebar=el('div','pentry pside')
    if(p.overview)main.append(el('h2','psection','Overview'),el('p','poverview',p.overview))
    main.append(el('h2','psection','Versions ('+versions.length+')'))
    for(const release of versions){
      const row=card(release)
      row.querySelector('h2').replaceChildren(link(release.tag+' · API '+release.api,projectUrl(release)))
      if(release===p)row.classList.add('pselected')
      row.querySelector('small').remove()
      row.querySelector('.pbadge').remove()
      if(preview)row.querySelector('.plinks').remove()
      main.append(row)
    }
    const creator=link('@'+p.author,authorUrl(p),'prow pauthor')
    creator.prepend(avatar(idOf(p)))
    sidebar.append(el('strong','','Submitted by'),creator,el('strong','','Category'),el('span','',p.category),
      el('strong','','Supported API versions'),el('span','',[...new Set(versions.map(v=>v.api))].join(', ')))
    if(!preview)sidebar.append(link('Repository','https://github.com/'+p.repo,'btn',11))
    layout.append(main,sidebar)
    detail.append(header,layout)
    document.title=p.name+' · SteorraBE Plugins'
    return true
  }
  function clearFilters(){
    category=search.value=version.value=''
    renderDirectory()
  }
  function renderDirectory(){
    document.title='Plugins · SteorraBE'
    for(const b of views.children)b.setAttribute('aria-pressed',String(b.dataset.view===view))
    const dashboard=view==='staff' && !!staff()
    get('pstaff').hidden=!dashboard
    if(!dashboard){
      staffTab=''
      get('slist').replaceChildren()
      get('sinspect').replaceChildren()
      if(!staff()){staffTab=selectedId=get('squery').value='';get('srole').textContent=''}
    }
    const subpage=route==='user'||route==='project'||dashboard
    detail.hidden=!subpage
    get('pbrowser').hidden=subpage
    get('plugins').classList.toggle('subpage',subpage)
    detail.replaceChildren()
    if(dashboard){document.title='Staff · SteorraBE Plugins';renderStaff();return}
    if(subpage){
      detail.append(link('All plugins','#browse','prow pback',10))
      if(!(route==='user'?profile(active):project(active)))
        detail.append(el('h2','psection',offline?'Directory unavailable':'This page isn’t available.'))
      return
    }
    const grouped=view==='browse'||view==='saved'
    const records=grouped?projects.filter(v=>view!=='saved'||saved.has((preview?'sample:':'')+keyOf(v[0]))):
      entries.filter(p=>user && p.authorId===user.id).map(p=>[p])
    const selected=version.value
    version.replaceChildren(new Option('All versions',''))
    for(const api of [...new Set(records.flat().map(p=>p.api))].sort((a,b)=>b.localeCompare(a,undefined,{numeric:true})))
      version.add(new Option(api,api))
    version.value=selected
    const q=search.value.trim().toLowerCase()
    const matches=records.map(group=>group.filter(p=>(!version.value||p.api===version.value)&&
      [p.name,p.author,p.repo,p.description,p.tag,p.category,profiles[idOf(p)]?.display].join(' ').toLowerCase().includes(q))).filter(v=>v.length)
    get('pcategories').replaceChildren(...['',...categories].map((name,i)=>{
      const b=button(name||'All categories','prow',()=>{category=name;renderDirectory()},i)
      b.setAttribute('aria-pressed',String(category===name))
      b.append(el('small','',String(matches.filter(v=>!name||v[0].category===name).length)))
      return b
    }))
    const list=matches.filter(v=>!category || v[0].category===category)
    list.sort((a,b)=>sort.value==='name'?a[0].name.localeCompare(b[0].name):
      sort.value==='versions'?b.length-a.length||newest(a[0],b[0]):newest(a[0],b[0]))
    get('plist').classList.toggle('grid',grid)
    get('plist').replaceChildren(...list.map(v=>grouped?summary(v):card(v[0])))
    get('pmeta').textContent=list.length+(grouped?' project':' release')+(list.length===1?'':'s')+(view==='saved'?' saved on this device':'')
    const empty=get('pempty')
    empty.hidden=list.length>0
    const filters=!!(category||q||version.value)
    get('pclear').hidden=!filters
    const [title,copy]=offline?['Directory unavailable','Use the refresh button to try again.']:
      filters?['No matching plugins','Try another name, creator or category.']:
      ({browse:['No published plugins yet',configured?'Submit a release to get the directory started.':'The directory is waiting for setup.'],
        saved:['No saved projects','Use the bookmark on a project to save it on this device.'],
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
    try{if(preview)navigate();else await reload()}finally{busy=false;get('preload').disabled=false}
  }
  get('pclear').onclick=get('preset').onclick=clearFilters
  const modes=[...get('pmode').children]
  modes.forEach((b,i)=>b.onclick=()=>{
    grid=i===1
    modes.forEach(m=>m.setAttribute('aria-pressed',String(m===b)))
    renderDirectory()
  })
  window.addEventListener('hashchange',()=>{
    navigate()
    window.scrollTo(0,0)
  })
  get('submitPlugin').onclick=()=>{
    if(form.dataset.repo)form.reset()
    get('pformstatus').textContent=user?'':get('pformstatus').textContent
    delete form.dataset.repo
    form.elements.name.readOnly=false
    get('pformpanel').querySelector('h2').textContent='Submit a plugin'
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
    if(form.dataset.repo && !form.elements.url.value.toLowerCase().startsWith('https://github.com/'+form.dataset.repo.toLowerCase()+'/releases/download/')){
      get('pformstatus').textContent='Choose a new JAR from '+form.dataset.repo+'.'
      return
    }
    if(user)save({...Object.fromEntries(new FormData(form)),action:'submit'},'Version submitted for staff review. It will appear in the directory only after approval.')
  }
  search.oninput=version.onchange=sort.onchange=renderDirectory
  const failed=new URLSearchParams(location.search).has('signin')
  if(failed)history.replaceState(null,'','/plugins/')
  showAccount()
  get('pmeta').textContent='Loading plugins…'
  reload(failed?'GitHub sign-in failed or expired. Please try again.':'')
})()
