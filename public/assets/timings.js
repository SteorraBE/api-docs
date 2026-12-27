(() => {
  const el = id => document.getElementById(id)
  const sample = `=== Steorra Timings Report ===
Sampling window: 1m 0s (1200 tick samples, profiler paused)
TPS: 20.00  MSPT (avg/min/max): 18.50 / 5.20 / 78.30 ms
Last 1200 ticks: p95 32.04 ms / p99 46.50 ms | Over 50 ms: 9
Tick peaks (ms): 22 23 33 25 28 30 32 24 29 22 25 27 33 42 55 46 34 29 26 20 24 23 25 23 27 29 31 58 78.3 62 39 32 28 23 22 29 24 30 28 34 41 55 36 27 25 30 32 28 35 49 60 52 37 26 27 26 26 23 21 27
JVM resources (8 logical processors)
Process CPU (avg / latest / peak): 28.40% / 19.20% / 48.00% (2.27 cores avg)
Heap (used / peak / committed / max): 783.0 MiB / 942.0 MiB / 1024.0 MiB / 2048.0 MiB
Heap change: +62.0 MiB  Non-heap: 93.0 MiB  Direct buffers: 41.0 MiB
GC: 4 collections, 36 ms (0.06% of window)
World activity
World world loaded=168 retained=81 pendingSaves=2 failedTransfers=0
Chunk tasks queued=4 active=1
Tick breakdown (main tick thread)
Tick 1200 22200.00 18.500 5.200 78.300 100.0%
Tick > World 1200 13500.00 11.250 2.000 50.900 60.8%
Tick > World > Chunks 1200 8100.00 6.750 0.200 39.100 36.5%
Tick > Plugins 1200 5400.00 4.500 1.000 18.400 24.3%
Tick > Players 1200 2940.00 2.450 0.100 12.500 13.2%
Off-tick activity (network I/O, commands, plugin lifecycle, async tasks)
Network (total 3600.00 ms)
(total) 12000 3600.00 0.300 0.001 5.300 100.0%
Compression 6000 2160.00 0.360 0.010 4.100 60.0%`
  let groups = []
  function add(parent, tag, value, cls) {
    const node = document.createElement(tag)
    if (value != null) node.textContent = value
    if (cls) node.className = cls
    parent.append(node)
    return node
  }
  function renderRows() {
    const target = el('groups')
    target.replaceChildren()
    const query = el('sections').value.trim().toLowerCase()
    let remaining=500
    for (const group of groups) {
      if (remaining<=0) break
      const rows = group.rows.filter(row => (group.title+' '+row[0]).toLowerCase().includes(query))
      if (!rows.length) continue
      add(target,'h3',group.title)
      const table = add(add(target,'div',null,'gridbox'),'table')
      table.setAttribute('aria-label',group.title)
      const head = table.createTHead().insertRow()
      for (const label of ['Section','Calls','Total','Avg','Min','Max','Share']) add(head,'th',label)
      const body = table.createTBody()
      for (const values of rows.slice(0,remaining)) {
        remaining--
        const row = body.insertRow()
        for (const value of values) add(row,'td',value)
        const bar = add(row.lastChild,'span',null,'meter')
        add(bar,'i').style.width = Math.min(100,parseFloat(values[6]))+'%'
      }
    }
    if (!remaining) add(target,'p','Showing the first 500 rows. Filter by name to narrow the results.')
    if (!target.childElementCount) add(target,'p',groups.some(g=>g.rows.length) ? 'No matching sections.' : 'No section rows in this report.')
  }
  const readable = path => path.replace(/^Tick > /,'').replace(/([a-z])([A-Z])/g,'$1 $2').replaceAll(' > ',' › ')
  const num = value => Number(value).toLocaleString('en-US',{maximumFractionDigits:2})
  function showChart(tick, recent, peaks) {
    const chart = el('chart')
    chart.replaceChildren()
    const history = recent && peaks.length === Math.min(60, Number(recent[1])) && peaks.length > 0 && peaks.every(v => Number.isFinite(v) && v >= 0)
    el('period').textContent = recent ? 'Last '+num(recent[1])+' ticks · 50 ms target' : 'Recent ticks · 50 ms target'
    const note = el('chartNote')
    if (!tick) {
      el('period').textContent='No tick measurements'
      note.textContent='A new recording will show how long game updates take.'
      return
    }
    const values = history ? peaks : [Number(tick[2]),...(recent?[Number(recent[2]),Number(recent[3])]:[]),Number(tick[4])]
    const labels = history ? [] : ['Average',...(recent?['95th','99th']:[]),'Worst']
    const max = Math.max(60, ...values) * 1.12
    const plot = add(chart,'div',null,'plot')
    const guide = add(plot,'span','50 ms','guide')
    guide.style.bottom=(5000/max)+'%'
    const bars = add(plot,'div',null,'bars')
    const legend = add(chart,'div',null,'legend')
    const caption = history ? 'Each bar shows the slowest tick in a group of up to '+Math.ceil(Number(recent[1])/values.length)+'. Amber bars passed 50 ms.' : 'This report has no timeline. These bars compare summary values.'
    note.textContent=caption
    if(history) {
      add(legend,'span','Earlier')
      add(legend,'span','Most recent')
    }
    values.forEach((v,i)=>{
      const bar = add(bars,'div',null,v>50?'late':'')
      const label = (history?'Group '+(i+1)+' of '+values.length:labels[i])+' · '+num(v)+' ms'
      bar.style.height=Math.max(1,100*v/max)+'%'
      bar.title=label
      bar.onmouseenter=()=>{note.textContent=label}
      bar.onmouseleave=()=>{note.textContent=caption}
      if (!history) add(legend,'span',labels[i]+' '+num(v))
    })
    plot.setAttribute('role','img')
    plot.setAttribute('aria-label',caption+' Worst tick '+tick[4]+' ms.')
  }

  function showOverview(tick,recent,cpu,heap,peaks) {
    const average=Number(tick?.[2])
    const slow=Number(recent?.[4])
    const short=recent && Number(recent[1])<100
    const delay=average>50
    const spikes=slow>0 || Number(tick?.[4])>50
    const title=el('verdict')
    title.textContent=!tick?'No ticks recorded yet':short?'A short recording':delay?'The server is falling behind':
      spikes?'Slow ticks despite a good average':recent?'The server is keeping up':'Average tick time is on target'
    title.dataset.tone=!tick||short?'neutral':delay||spikes?'warn':'ok'
    el('explain').textContent=!tick?'The recording ended before a game update was measured.':
      'The server has 50 ms per update to keep up with 20 ticks per second. '+
      (recent?num(slow)+' of the last '+num(recent[1])+' ticks took longer.':'The slowest took '+num(tick[4])+' ms.')
    el('metrics').replaceChildren()
    function metric(label,value,hint) {
      const card=add(el('metrics'),'div',null,'metric')
      add(card,'small',label)
      add(card,'strong',value || '—')
      add(card,'small',hint)
    }
    metric('Estimated speed',tick?num(tick[1])+' TPS':null,'Target 20 ticks per second')
    metric('Average tick',tick?num(average)+' ms':null,tick?'Worst '+num(tick[4])+' ms':'Target 50 ms or less')
    metric('Average CPU',cpu?.[1],cpu?'Peak '+cpu[3]:'No processor data')
    metric('Java memory',heap?.[1],heap?'Heap limit '+heap[4]:'No memory data')
    showChart(tick,recent,peaks)
    const rank=el('ranking')
    rank.replaceChildren()
    const top=(groups.find(g=>g.title==='Main tick thread')?.rows || [])
      .filter(row=>/^Tick > [^>]+$/.test(row[0]) && +row[2]>0)
      .sort((a,b)=>Number(b[2])-Number(a[2]))
    for (const row of top.slice(0,4)) {
      const item=add(rank,'button',null,'rank')
      const line=add(item,'span',null,'tools')
      add(line,'span',readable(row[0]))
      add(line,'b',row[6])
      add(add(item,'span',null,'meter'),'i').style.width=Math.min(100,parseFloat(row[6]))+'%'
      item.onclick=()=>{
        el('technical').open=true
        el('sections').value=row[0]
        renderRows()
        el('sections').focus()
        el('technical').scrollIntoView()
      }
    }
    el('rankNote').textContent=top.length?'Select a task for details. The largest share alone doesn’t explain a spike.':'No individual tick tasks were recorded.'
    const lead=top[0]?.[0].slice(7)
    const hints={
      BlockUpdates:'Compare the same area with farms and hoppers idle.',
      Mobs:'Compare a crowded area with a quiet one.',
      Plugins:'Open the plugin rows below. Compare the same activity on a test server with one plugin disabled.',
      World:'Compare exploring new chunks with standing still in an already loaded area.',
      WorldMaintenance:'Check pending saves and compare a recording during autosave with one between saves.',
      Scheduler:'Inspect recurring tasks. Check for plugins that do heavy work on every tick.',
      EventBus:'Open the event rows and check which listeners run most often.'
    }
    el('advice').textContent=!tick||short?'Run /timings on, play for a minute, then run /timings off and open a new report.':
      spikes||delay?(lead?readable(lead)+' used the largest share of recorded tick time. ':'')+
        (Object.hasOwn(hints,lead)?hints[lead]:'Record the same action again and compare the slow ticks with a quiet minute.'):
      'Save this report as a baseline. If players still feel lag, record during the problem and check their connection latency.'
  }
  function analyze() {
    const text = el('report').value.replace(/\x1b\[[0-9;]*m/g,'').replace(/§[0-9a-z]/gi,'')
    if (!text.trim()) return error('Paste a report, open a file or explore the sample to get started.')
    if (text.includes('Steorra timings') && !text.includes('Sampling window:')) return error('That’s the quick summary. Run /timings full and paste the complete output here.')
    const windowInfo = text.match(/Sampling window:\s*([^\r\n]*?\(\d+ tick samples, profiler (?:paused|running)\))/)
    const tick = text.match(/TPS: +([\d.]+) +MSPT \(avg\/min\/max\): +([\d.]+) \/ ([\d.]+) \/ ([\d.]+) ms/)
    if (text.split('=== Steorra Timings Report ===').length>2) return error('Paste just one timings report at a time.')
    if (!windowInfo || (!tick && !text.includes('No tick samples recorded yet.'))) {
      return error('Run /timings full and paste the complete report including the sampling window and tick stats.')
    }
    const recent = text.match(/Last (\d+) ticks: p95 ([\d.]+) ms \/ p99 ([\d.]+) ms \| Over 50 ms: (\d+)/)
    if (tick && !tick.slice(1).every(v=>Number.isFinite(Number(v)))) return error('Check the tick measurements and paste a complete report.')
    const peaks = recent ? text.match(/^Tick peaks \(ms\): ([0-9. ]+)$/m)?.[1].trim().split(/ +/).map(Number) || [] : []
    const cpu = text.match(/Process CPU .*?: ([^\r\n]+?) \/ (.+?) \/ (.+?) \((.+?) cores avg\)/)
    const heap = text.match(/Heap \(used .*?: (.+?) \/ (.+?) \/ (.+?) \/ ([\d.]+ MiB|n\/a)/)
    const memory = text.match(/Heap change: (.+?) +Non-heap: (.+?) +Direct buffers: (.+)/)
    const gc = text.match(/GC: (.+? collections, .+? ms) \((.+?) of window\)/)
    groups = []
    let group
    for (const line of text.split(/\r?\n/)) {
      const heading = line.match(/^(.+) \(total [\d.]+ ms\)\s*$/)
      if (line.includes('Tick breakdown (main tick thread)') || heading) {
        group = {title:heading ? 'Off-tick · '+heading[0] : 'Main tick thread',rows:[]}
        groups.push(group)
      } else if (group && line.trimEnd().endsWith('%')) {
        const parts = line.trim().split(/\s+/)
        const values = parts.splice(-6)
        if (parts.length && values.length===6 && values.slice(0,5).every(v=>/^\d+(\.\d+)?$/.test(v)) && /^\d+(\.\d+)?%$/.test(values[5]))
          group.rows.push([parts.join(' '),...values])
      }
    }
    el('window').textContent = (el('report').value===sample?'Sample · ':'')+windowInfo[1]
    showOverview(tick,recent,cpu,heap,peaks)
    for (const section of el('dashboard').querySelectorAll('details')) section.open=false
    el('details').replaceChildren()
    el('worldData').replaceChildren()
    function detail(label,value,parent='details') {
      const item=add(el(parent),'div')
      add(item,'small',label)
      add(item,'span',value)
    }
    if (tick) detail('Fastest / slowest tick',tick[3]+' / '+tick[4]+' ms')
    else detail('No tick samples','Run /timings on and let the server tick before collecting a new report.')
    if (recent) {
      detail('Ticks over 50 ms',recent[4]+' of last '+recent[1])
      detail('95th / 99th percentile',recent[2]+' / '+recent[3]+' ms')
    }
    if (cpu) detail('Latest / peak CPU',cpu[2]+' / '+cpu[3])
    if (heap) detail('Peak / committed / max heap',heap.slice(2).join(' / '))
    if (memory) {
      detail('Heap change',memory[1])
      detail('Non-heap / direct buffers',memory[2]+' / '+memory[3])
    }
    if (gc) detail('Garbage collection',gc[1]+' ('+gc[2]+')')
    const postGc = text.match(/^Post-GC heap .*? (\d+ MiB)$/m)
    if (postGc) detail('Post-GC heap',postGc[1])
    const queue = text.match(/^Chunk tasks (.+)$/m)
    if (queue) detail('Chunk and world queues',queue[1],'worldData')
    for (const [,world,loaded,retained,pending,failed] of text.matchAll(/^World (.+?) loaded=(\d+) retained=(\d+) pendingSaves=(\d+) failedTransfers=(\d+)$/gm)) {
      detail(world,loaded+' loaded chunks, '+retained+' retained, '+pending+' pending saves, '+failed+' failed transfers','worldData')
    }
    el('worlds').hidden=!el('worldData').childElementCount
    el('sections').value=''
    el('groups').replaceChildren()
    error('')
    el('importer').hidden=true
    el('dashboard').hidden=false
    el('verdict').focus()
    window.scrollTo(0,0)
  }
  function error(message) { el('problem').textContent=message }
  function clearLink() {
    const url = new URL(location.href)
    if (url.searchParams.has('id')) {
      url.searchParams.delete('id')
      history.replaceState(null,'',url)
    }
  }
  async function loadShared(id) {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) {
      clearLink()
      return error('Invalid report ID. Check the link or paste the report below.')
    }
    el('loading').hidden=false
    el('importer').hidden=true
    const controller=new AbortController()
    const timer=setTimeout(()=>controller.abort(),15000)
    try {
      const response=await fetch('https://api.mclo.gs/1/raw/'+id,{
        signal:controller.signal, credentials:'omit', referrerPolicy:'no-referrer', redirect:'error'
      })
      if (response.status===404) return error('Report not found. It may have expired. Run /timings paste again.')
      if (!response.ok) throw new Error()
      const data=await response.blob()
      if (data.size>2097152) return error('This report exceeds the 2 MiB limit.')
      el('report').value=await data.text()
      analyze()
    } catch {
      error('Could not load the report from mclo.gs. Retry the link or paste the report here.')
    } finally {
      clearTimeout(timer)
      el('loading').hidden=true
      if (el('dashboard').hidden) {
        el('importer').hidden=false
        clearLink()
      }
    }
  }
  async function read(file) {
    if (!file) return
    if (file.size>2097152) return error('Choose a text report up to 2 MiB.')
    try { el('report').value=await file.text() }
    catch { return error('Unable to read this file. Paste its contents instead.') }
    analyze()
  }
  el('technical').ontoggle=()=>{if(el('technical').open)renderRows()}
  el('sections').oninput=renderRows
  el('analyze').onclick=()=>{
    const value=el('report').value.trim()
    if (!/^https?:\/\//i.test(value)) return analyze()
    try {
      const url=new URL(value)
      const viewerHost=url.origin===location.origin || url.hostname==='api-docs-xi.vercel.app'
      const id=url.hostname==='mclo.gs'?url.pathname.match(/^\/([\w-]+)\/?$/)?.[1]:
        viewerHost && url.pathname.match(/^\/timings\/?$/) ? url.searchParams.get('id') : null
      if (id) {
        const target=new URL(location.href)
        target.searchParams.set('id',id)
        history.replaceState(null,'',target)
        return loadShared(id)
      }
    } catch {}
    error('Use a Steorra timings link or an mclo.gs report link.')
  }
  el('demo').onclick=()=>{el('report').value=sample;analyze()}
  el('openfile').onclick=()=>el('picker').click()
  el('picker').onchange=e=>{read(e.target.files[0]);e.target.value=''}
  el('drop').ondragover=e=>{e.preventDefault();el('drop').classList.add('drag')}
  el('drop').ondragleave=()=>el('drop').classList.remove('drag')
  el('drop').ondrop=e=>{
    e.preventDefault()
    el('drop').classList.remove('drag')
    read(e.dataTransfer.files[0])
  }
  el('reset').onclick=()=>{
    clearLink()
    el('dashboard').hidden=true
    el('importer').hidden=false
    el('report').value=''
    el('report').focus()
  }
  const id=new URLSearchParams(location.search).get('id')
  if (id!==null) loadShared(id)
})()
