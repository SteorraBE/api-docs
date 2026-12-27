'use strict'
;(()=>{
  const get=id=>document.getElementById(id)
  const zone=get('zone'),picker=get('maps'),run=get('convert'),link=get('downloadmap')
  let files=[],worker,url
  function state(id){
    for(const section of ['choose','working','ready'])get(section).hidden=id!==section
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
  run.onclick=()=>{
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
        get('summary').textContent=m.edition+' → SteorraBE · '+m.converted.toLocaleString()+' chunks'
        get('stats').textContent=m.missing+' unmapped block names · '+m.approx+' with property changes · '+m.clipped+' sections outside height range'
        get('reporttext').textContent=m.report
        state('ready')
        link.focus()
      }
      worker.postMessage({files,name:get('worldname').value.trim()})
    }catch(e){stop(e.message)}
  }
})()
