'use strict'
function javaState(name,props={}){
  const id=resolve(name,props,true)
  const water=props.waterlogged==='true'?resolve('minecraft:water',{},true):0
  return [id,water]
}
function oldBlock(id,data){
  const state=legacy[id+':'+data]||legacy[id+':0']||'legacy:'+id+':'+data
  const [name,spec]=state.split('[')
  const props=Object.fromEntries(spec?spec.slice(0,-1).split(',').map(pair=>pair.split('=')):[])
  return javaState(name,props)
}
function javaSection(s) {
  const main=new Uint32Array(4096),extra=new Uint32Array(4096)
  let wet=false,read
  if(s.Blocks){
    check(s.Blocks.length===4096 && (!s.Data || s.Data.length===2048) && (!s.Add || s.Add.length===2048))
    const nibble=(data,i)=>data?(data[i>>1]>>((i&1)*4))&15:0
    const cache=new Map()
    read=i=>{
      const block=s.Blocks[i]+(nibble(s.Add,i)<<8),data=nibble(s.Data,i),key=block*16+data
      if(!cache.has(key))cache.set(key,oldBlock(block,data))
      return cache.get(key)
    }
  }else{
    const palette=s.block_states?.palette || s.Palette
    if(!palette){
      check(!s.block_states && !s.BlockStates,'Missing Java section palette.')
      return [empty]
    }
    check(palette.length>0 && palette.length<=4096)
    const ids=palette.map(v=>javaState(v.Name,v.Properties))
    const words=s.block_states?.data || s.BlockStates
    if(ids.length===1){
      main.fill(ids[0][0])
      if(!ids[0][1])return [main]
      extra.fill(ids[0][1])
      return [main,extra]
    }
    const bits=Math.max(4,Math.ceil(Math.log2(ids.length))),per=Math.floor(64/bits)
    const padded=words?.byteLength===Math.ceil(4096/per)*8
    check(padded || words?.byteLength===bits*512,'Invalid Java section data length.')
    const word=j=>words.getUint32((j^1)*4)
    read=i=>{
      const pos=padded?Math.floor(i/per)*64+(i%per)*bits:i*bits
      const shift=pos%32,j=pos>>>5
      let value=word(j)>>>shift
      if(shift+bits>32)value|=word(j+1)<<(32-shift)
      const pair=ids[value&((1<<bits)-1)]
      check(pair,'Java block palette index out of range.')
      return pair
    }
  }
  for(let i=0;i<4096;i++){
    const dest=((i&15)<<8)|(i&240)|(i>>>8)
    const pair=read(i)
    main[dest]=pair[0]
    if(pair[1]){extra[dest]=pair[1];wet=true}
  }
  return wet?[main,extra]:[main]
}
async function javaRegions(regions){
  let done=0
  for(const [file,read] of regions){
    const [,rx,rz]=/r\.(-?\d+)\.(-?\d+)\.mca$/i.exec(file)
    const data=await read()
    check(data.length>=8192,'Truncated region '+file)
    const view=new DataView(data.buffer,data.byteOffset,data.length)
    for(let i=0;i<1024;i++){
      const address=view.getUint32(i*4)
      if(!address)continue
      const offset=(address>>>8)*4096
      check(offset>=8192 && offset+5<=data.length)
      const n=view.getUint32(offset),type=data[offset+4]
      check(n>1 && n+4<=(address&255)*4096 && offset+4+n<=data.length)
      check([1,2,3].includes(type),'Unsupported Java compression or external chunk in '+file+'. Export with zlib compression.')
      let bytes=data.subarray(offset+5,offset+4+n)
      if(type!==3)bytes=await expand(bytes,type===1?'gzip':'deflate',16*MiB)
      const root=new Reader(bytes).nbt()
      const c=root.Level||root
      const x=Number(rx)*32+i%32,z=Number(rz)*32+(i>>5)
      check(c.xPos===x && c.zPos===z,'Chunk coordinates disagree with '+file+'. Keep the original region filenames.')
      const sections=new Map()
      const source=c.sections||c.Sections||[]
      check(source.length<=256,"Too many sections in a Java chunk.")
      for(const s of source){
        if(s.Blocks || s.Palette || s.block_states)sections.set(s.Y,javaSection(s))
      }
      if(sections.size)saveChunk(x,z,sections)
      if(i%16===0)progress('Converting Java chunks',done*1024+i,regions.length*1024,0,95)
    }
    done++
  }
}
