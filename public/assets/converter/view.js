'use strict'
;(()=>{
  const get=id=>document.getElementById(id)
  const zone=get('zone'),picker=get('maps'),run=get('convert'),link=get('downloadmap')
  let files=[],worker,url
  function state(id){
    for(const section of ['choose','working','review','ready'])get(section).hidden=id!==section
  }
  function select(items){
    if(!items.length)return
    files=Array.from(items)
    get('filename').textContent=files.length===1?files[0].name:files.length+' regions selected'
    get('filehint').textContent=(files.reduce((n,f)=>n+f.size,0)/1048576).toFixed(2)+' MiB · Click to change'
    get('maperror').textContent=''
    run.disabled=false
  }
  function stop(message=''){
    worker?.terminate()
    worker=null
    state('choose')
    get('maperror').textContent=message
  }
  zone.onclick=()=>picker.click()
  picker.onchange=()=>select(picker.files)
  zone.ondragover=e=>{e.preventDefault();zone.classList.add('drag')}
  zone.ondragleave=()=>zone.classList.remove('drag')
  zone.ondrop=e=>{e.preventDefault();zone.classList.remove('drag');select(e.dataTransfer.files)}
  get('cancel').onclick=()=>stop()
  get('resetmap').onclick=()=>{
    URL.revokeObjectURL(url)
    link.removeAttribute('href')
    stop()
    zone.focus()
  }
  function review({review:rows,blocks,notes,early}){
    state('review')
    const selected=new Map(rows),options=document.createDocumentFragment()
    for(const id of blocks)options.append(new Option(id.replace(/^minecraft:/,''),id))
    get('replacehint').textContent=(notes?notes+' ':'')+rows.length+(rows.length===1?' unmapped type. ':' unmapped types. ')+"Each choice uses the block's default state for every occurrence."+(early?'':' Changes rerun conversion.')
    let page=0
    function render(){
      get('choices').replaceChildren()
      for(const [source] of rows.slice(page*6,page*6+6)){
        const label=document.createElement('label'),select=document.createElement('select')
        label.textContent=source
        select.append(options.cloneNode(true))
        select.value=selected.get(source)
        select.onchange=()=>selected.set(source,select.value)
        label.append(select)
        get('choices').append(label)
      }
      get('pages').hidden=rows.length<=6
      get('prev').disabled=page===0
      get('nextpage').disabled=(page+1)*6>=rows.length
      get('pagecount').textContent=(page+1)+' / '+Math.ceil(rows.length/6)
    }
    get('prev').onclick=()=>{page--;render()}
    get('nextpage').onclick=()=>{page++;render()}
    get('applyblocks').onclick=()=>{
      state('working')
      if(early)worker.postMessage({choices:[...selected]})
      else if(rows.some(([key,id])=>selected.get(key)!==id)){
        worker.terminate()
        start([...selected])
      }else worker.postMessage({continue:true})
    }
    render()
    get('choices').querySelector('select').focus()
  }
  get('backmaps').onclick=()=>stop()
  run.onclick=()=>start()
  function start(choices){
    get('stage').textContent='Preparing conversion'
    state('working')
    get('maperror').textContent=''
    get('stage').textContent='Opening world…'
    const progress=get('working').querySelector('progress')
    progress.value=0
    try{
      worker=new Worker('/assets/converter/worker.js')
      worker.onerror=()=>stop('Converter unavailable. Reload the site and try again in a current desktop browser.')
      worker.onmessage=({data:m})=>{
        if(m.error)return stop(m.error)
        if(m.review)return review(m)
        if(!m.data){
          progress.value=m.percent
          get('stage').textContent=m.label+' · '+m.percent+'% · '+m.converted.toLocaleString()+' chunks'
          return
        }
        worker.terminate()
        worker=null
        url=URL.createObjectURL(new Blob([m.data],{type:'application/zip'}))
        link.href=url
        link.download=m.name+'-SteorraBE.zip'
        get('summary').textContent=m.edition+' → SteorraBE · '+m.converted.toLocaleString()+(m.converted===1?' chunk':' chunks')
        get('stats').textContent=(m.notes?m.notes+' ':'')+m.missing+(m.missing===1?' type':' types')+' replaced with air · '+m.approx+' with property changes · '+m.clipped+' sections outside height range'
        get('reporttext').textContent=m.report
        state('ready')
        link.focus()
      }
      worker.postMessage({files,choices,name:get('worldname').value.trim()})
    }catch(e){stop(e.message)}
  }
})()
