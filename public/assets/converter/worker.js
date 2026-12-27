'use strict'
importScripts('fflate.js','binary.js','terrain.js','java.js','leveldb.js','worldpainter.js')
let last=0
function progress(label,i,total,start=0,range=100){
  if(i<total && Date.now()-last<125)return
  last=Date.now()
  postMessage({label,percent:Math.floor(start+range*i/total),converted})
}
async function convert(files,name,choices){
  check(/^[a-zA-Z0-9_-]{1,48}$/.test(name) && !/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(name),'Use a valid world folder name.')
  check(files.length && files.reduce((n,file)=>n+file.size,0)<=512*MiB,'Select up to 512 MiB of world data.')
  progress('Reading block palette',0,1)
  await loadPalette()
  if(choices)for(const [source,target] of choices){
    check(definitions.has(target),'Invalid replacement block.')
    replacements.set(source,target)
  }
  let edition,notes=''
  if(files.length===1 && /[.]world$/i.test(files[0].name) && files[0].size>=2 && new Reader(await slice(files[0],0,2)).u16()===0x1f8b){
    edition='WorldPainter'
    notes=await worldPainter(files[0])
  }else{
    let entries
    if(files.every(f=>/^r\.-?\d+\.-?\d+\.mca$/i.test(f.name))){
      entries=new Map(files.map(f=>['region/'+f.name,async()=>{
        check(f.size<=128*MiB,'A single region may contain up to 128 MiB.')
        return new Uint8Array(await f.arrayBuffer())
      }]))
      check(entries.size===files.length,'Duplicate region filenames.')
    }else{
      check(files.length===1,'Select one .world, ZIP or .mcworld, or a group of Java .mca files.')
      entries=await archive(files[0])
    }
    const paths=[...entries.keys()].filter(p=>!/(^|\/)(DIM-?\d+|dimensions)\//i.test(p))
    const roots=new Set()
    for(const p of paths){
      const match=/^(.*?)(?:region\/r\.-?\d+\.-?\d+\.mca|db\/CURRENT)$/i.exec(p)
      if(match)roots.add(match[1])
    }
    check(roots.size,'No Overworld found. Include the Java region folder or Bedrock db folder with CURRENT in the archive.')
    check(roots.size===1,'Multiple worlds found. Export just one world.')
    const root=[...roots][0]
    const java=paths.filter(p=>p.startsWith(root+'region/') && /r\.-?\d+\.-?\d+\.mca$/i.test(p))
    const isBedrock=entries.has(root+'db/CURRENT')
    check(!(java.length && isBedrock),'Mixed editions in the same archive.')
    if(isBedrock)await bedrock(entries,root)
    else await javaRegions(java.map(p=>[p,entries.get(p)]))
    edition=isBedrock?'Bedrock':'Java'
  }
  check(converted>0,'No supported Overworld terrain was found.')
  if(defaults.size && !choices && !notes){
    postMessage({review:[...defaults],blocks:[...definitions.keys()].sort(),notes})
    await new Promise(resolve=>{onmessage=resolve})
  }
  check(spawn,'No suitable spawn surface found. Include land in your export.')
  progress('Packaging regions',1,1,95,3)
  const report=[
    'SteorraBE terrain conversion',edition+' · '+converted+' chunks · '+regions.size+' regions',
    'Suggested spawn: '+[spawn.x,spawn.y,spawn.z].join(', ')+' (verify before opening the world)',
    'Overworld blocks only, Y -64 through 319. Biomes set to plains. No entities, block entity data, inventories, players, lighting or scheduled ticks.',
    ...(notes?[notes]:[]),
    'Sections outside height range: '+clipped,
    ...[...defaults].map(([key,value])=>key+' -> '+(replacements.get(key)??value)),
    'Unmapped palette names replaced with air ('+missing.size+', first 4096):',...[...missing].sort(),
    'Blocks with defaulted or ignored properties ('+approx.size+', first 4096):',...[...approx].sort()
  ].join('\n')
  const settings=['world:','  name: "'+name+'"','  generator: void','  persistent: true','  spawn:',
    '    x: '+spawn.x,'    y: '+spawn.y,'    z: '+spawn.z,''].join('\n')
  const output={
    'world-settings.yml':encode(settings),
    'conversion-report.txt':encode(report),
    'INSTALL.txt':encode('Stop SteorraBE and back up the server. Copy worlds/'+name+' into the server worlds folder under a new name. Merge world-settings.yml into the world section of steorra.yml. Do not overwrite existing terrain. Restart and verify the suggested spawn and conversion report before opening to players.')
  }
  for(const [file,region] of regions){
    output['worlds/'+name+'/regions/'+file]=join([region.header,...region.slots.values()])
    regions.delete(file)
  }
  check(Object.keys(output).length<65535,'Too many output regions. Convert fewer regions at a time.')
  const data=fflate.zipSync(output,{level:0})
  postMessage({data,converted,name,edition,notes,report,spawn,missing:missing.size,approx:approx.size,clipped},[data.buffer])
}
onmessage=({data})=>convert(data.files,data.name,data.choices).catch(error=>{
  postMessage({error:error instanceof RangeError?'Invalid or incomplete world data. Check the archive and export again.':error.message || 'Could not read world.'})
})
