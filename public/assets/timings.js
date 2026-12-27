(() => {
  const el = id => document.getElementById(id)
  const sample = `=== Steorra Timings Report ===
Sampling window: 1m 0s (1200 tick samples, profiler paused)
TPS: 20.00  MSPT (avg/min/max): 18.50 / 5.20 / 78.30 ms
Last 1200 ticks: p95 32.04 ms / p99 46.50 ms | Over 50 ms: 9
JVM resources (8 logical processors)
Process CPU (avg / latest / peak): 28.40% / 19.20% / 48.00% (2.27 cores avg)
Heap (used / peak / committed / max): 783.0 MiB / 942.0 MiB / 1024.0 MiB / 2048.0 MiB
Heap change: +62.0 MiB  Non-heap: 93.0 MiB  Direct buffers: 41.0 MiB
GC: 4 collections, 36 ms (0.06% of window)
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
    for (const group of groups) {
      const rows = group.rows.filter(row => (group.title+' '+row[0]).toLowerCase().includes(query))
      if (!rows.length) continue
      add(target,'h3',group.title)
      const table = add(add(target,'div',null,'gridbox'),'table')
      table.setAttribute('aria-label',group.title)
      const head = table.createTHead().insertRow()
      for (const label of ['Section','Calls','Total','Avg','Min','Max','Share']) add(head,'th',label)
      const body = table.createTBody()
      for (const values of rows) {
        const row = body.insertRow()
        for (const value of values) add(row,'td',value)
        const bar = add(row.lastChild,'span',null,'meter')
        add(bar,'i').style.width = Math.min(100,parseFloat(values[6]))+'%'
      }
    }
    if (!target.childElementCount) add(target,'p',groups.some(g=>g.rows.length) ? 'No matching sections.' : 'No section rows in this report.')
  }
  function analyze() {
    const text = el('report').value.replace(/\x1b\[[0-9;]*m/g,'').replace(/§[0-9a-z]/gi,'')
    const windowInfo = text.match(/Sampling window:\s*([^\r\n]*?\(\d+ tick samples, profiler (?:paused|running)\))/)
    const tick = text.match(/TPS: +([\d.]+) +MSPT \(avg\/min\/max\): +([\d.]+) \/ ([\d.]+) \/ ([\d.]+) ms/)
    if (text.split('=== Steorra Timings Report ===').length>2) return error('Paste just one timings report at a time.')
    if (!windowInfo || (!tick && !text.includes('No tick samples recorded yet.'))) {
      return error('Paste a complete Steorra /timings report including the sampling window and tick stats.')
    }
    const recent = text.match(/Last (\d+) ticks: p95 ([\d.]+) ms \/ p99 ([\d.]+) ms \| Over 50 ms: (\d+)/)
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
    el('metrics').replaceChildren()
    el('details').replaceChildren()
    function metric(label,value) {
      const card = add(el('metrics'),'div',null,'metric')
      add(card,'small',label)
      add(card,'b',value || '—')
    }
    function detail(label,value) {
      const item = add(el('details'),'div')
      add(item,'small',label)
      add(item,'span',value)
    }
    metric('TPS',tick?.[1])
    metric('Average MSPT',tick?.[2])
    metric('Average CPU',cpu?.[1])
    metric('Heap used',heap?.[1])
    if (tick) detail('Min / max tick',tick[3]+' / '+tick[4]+' ms')
    else detail('No tick samples','Run /timings on and let the server tick before collecting a new report.')
    if (recent) {
      detail('Ticks over 50 ms',recent[4]+' of last '+recent[1])
      detail('P95 / P99 tick',recent[2]+' / '+recent[3]+' ms')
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
    if (queue) detail('Chunk and world queues',queue[1])
    for (const [,world,loaded,retained,pending,failed] of text.matchAll(/^World (.+?) loaded=(\d+) retained=(\d+) pendingSaves=(\d+) failedTransfers=(\d+)$/gm)) {
      detail(world,loaded+' loaded chunks, '+retained+' retained, '+pending+' pending saves, '+failed+' failed transfers')
    }
    el('sections').value=''
    renderRows()
    error('')
    el('importer').hidden=true
    el('dashboard').hidden=false
    el('reset').focus()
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
  el('sections').oninput=renderRows
  el('analyze').onclick=analyze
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
    el('report').select()
  }
  const id=new URLSearchParams(location.search).get('id')
  if (id!==null) loadShared(id)
})()
