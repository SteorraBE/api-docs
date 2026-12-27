'use strict'
function journal(bytes,visit){
  const r=new Reader(bytes,true)
  let fragments=[]
  while(r.left){
    const room=32768-(r.p%32768)
    if(room<7){r.take(Math.min(room,r.left));continue}
    const sum=r.u32(),size=r.u16(),type=r.u8()
    if(type===0 && !size){r.take(Math.min(room-7,r.left));continue}
    check(size<=room-7 && type>=1 && type<=4,'Invalid LevelDB journal record.')
    const data=r.take(size)
    verifyLevel(bytes.subarray(r.p-size-1,r.p),sum)
    if(type===1 || type===2)check(!fragments.length)
    else check(fragments.length)
    fragments.push(data)
    if(type===1 || type===4){
      visit(new Reader(join(fragments),true))
      fragments=[]
    }
  }
  check(!fragments.length,'Truncated LevelDB journal.')
}
function manifest(bytes) {
  const live=new Map()
  let log=0,prev=0
  journal(bytes,r=>{
    while(r.left){
      const tag=r.varint()
      switch(tag){
        case 1:r.take(r.varint());break
        case 2:log=r.varint();break
        case 3:case 4:r.varint();break
        case 5:r.varint();r.take(r.varint());break
        case 6:r.varint();live.delete(r.varint());break
        case 7:{
          r.varint()
          const id=r.varint()
          live.set(id,r.varint())
          r.take(r.varint());r.take(r.varint())
          break
        }
        case 9:prev=r.varint();break
        default:throw Error('Unsupported LevelDB manifest field '+tag)
      }
    }
  })
  return {live,log,prev}
}
function snappy(data){
  const r=new Reader(data,true),size=r.varint()
  check(size<=16*MiB)
  const out=new Uint8Array(size)
  let p=0
  while(r.left){
    const tag=r.u8(),type=tag&3
    let n=(tag>>>2)+1
    if(!type){
      if(n>60){
        const bytes=n-60
        n=1
        for(let i=0;i<bytes;i++)n+=r.u8()*256**i
      }
      check(p+n<=size)
      out.set(r.take(n),p);p+=n
    }else{
      const offset=type===1 ? (tag&224)*8+r.u8() : type===2 ? r.u16() : r.u32()
      if(type===1)n=4+((tag>>>2)&7)
      check(offset>0 && offset<=p && p+n<=size)
      for(let j=0;j<n;j++,p++)out[p]=out[p-offset]
    }
  }
  check(p===size)
  return out
}
async function readTable(bytes,add){
  const footer=new Reader(bytes.subarray(-48),true)
  check(footer.v.getBigUint64(40,true)===0xdb4775248b80fb57n,'Unsupported LevelDB table format.')
  footer.varint();footer.varint()
  async function block(handle){
    const off=handle.varint(),n=handle.varint()
    check(n<=16*MiB && off+n+5<=bytes.length)
    const data=bytes.subarray(off,off+n),type=bytes[off+n]
    verifyLevel(bytes.subarray(off,off+n+1),new Reader(bytes.subarray(off+n+1),true).u32())
    if(type===0)return data
    if(type===1)return snappy(data)
    if(type===2 || type===4)return expand(data,type===2?'deflate':'deflate-raw',16*MiB)
    throw Error('Unsupported LevelDB compression '+type)
  }
  function* entries(data){
    const r=new Reader(data,true)
    const end=data.length-4*(1+r.v.getUint32(data.length-4,true))
    let key=new Uint8Array()
    while(r.p<end){
      const shared=r.varint(),next=r.varint(),len=r.varint()
      check(shared<=key.length && shared+next<=65536)
      key=join([key.subarray(0,shared),r.take(next)])
      yield [key,r.take(len)]
    }
    check(r.p===end)
  }
  for(const [,handle] of entries(await block(footer))){
    for(const [key,value] of entries(await block(new Reader(handle,true)))){
      if(key.length!==18 && key.length!==22)continue
      const seq=new Reader(key.subarray(-8),true).u64()
      add(key.subarray(0,-8),seq>>8n,Number(seq&255n),value)
    }
  }
}
async function bedrock(entries,root){
  const db=root+'db/'
  const name=utf8.decode(await entries.get(db+'CURRENT')()).trim()
  check(/^MANIFEST-\d+$/.test(name) && entries.has(db+name),'Bedrock manifest missing. Export the complete world.')
  const {live,log,prev}=manifest(await entries.get(db+name)())
  const chunks=new Map()
  let memory=0
  function add(key,seq,type,value){
    if(key.length!==10 && key.length!==14)return
    const r=new Reader(key,true)
    const x=r.i32(),z=r.i32()
    if(key.length===14 && r.i32()!==0)return
    if(r.u8()!==47)return
    const y=r.i8()
    check(type===0 || type===1)
    if(chunks.size>200000)throw Error("Too many chunks in this Bedrock world.")
    const id=x+','+z
    if(!chunks.has(id))chunks.set(id,{x,z,sections:new Map()})
    const section=chunks.get(id).sections
    const old=section.get(y)
    if(old && old.seq>=seq)return
    memory+=value.length+96
    check(memory<320*MiB,'Bedrock subchunks exceed the 320 MiB working limit.')
    section.set(y,{seq,data:type?value.slice():null})
  }
  let done=0
  const tables=new Map(),logs=[]
  for(const [path,read] of entries){
    if(!path.startsWith(db))continue
    const m=/^(\d+)\.(ldb|sst|log)$/.exec(path.slice(db.length))
    if(!m)continue
    const id=Number(m[1])
    if(m[2]!=='log')tables.set(id,read)
    else if(id>=log || id===prev)logs.push(read)
  }
  for(const [id,size] of live){
    check(tables.has(id),'Missing LevelDB table '+id)
    const bytes=await tables.get(id)()
    check(size===bytes.length,'LevelDB table size mismatch.')
    await readTable(bytes,add)
    progress('Reading Bedrock tables',++done,live.size,0,40)
  }
  for(const read of logs)journal(await read(),r=>{
    let seq=r.u64()
    const count=r.u32()
    for(let i=0;i<count;i++){
      const type=r.u8(),key=r.take(r.varint())
      check(type<2)
      add(key,seq++,type,type?r.take(r.varint()):new Uint8Array())
    }
    check(!r.left)
  })
  let count=0
  for(const [id,c] of chunks){
    const sections=new Map()
    for(const [y,v] of c.sections)if(v.data)sections.set(y,bedrockSection(v.data,y))
    if(sections.size)saveChunk(c.x,c.z,sections)
    chunks.delete(id)
    progress('Converting Bedrock chunks',++count,count+chunks.size,40,55)
  }
}
function bedrockSection(bytes,y){
  const r=new Reader(bytes,true)
  const version=r.u8()
  check([8,9].includes(version),'Unsupported Bedrock subchunk version '+version+'. Save the world in a recent Bedrock client first.')
  const count=r.u8(),layers=[]
  check(count<=8)
  if(version===9)check(r.i8()===y,'Bedrock section coordinates disagree.')
  for(let i=0;i<count;i++){
    const header=r.u8(),bits=header>>1
    check(!(header&1) && [0,1,2,3,4,5,6,8,16].includes(bits),'Unsupported Bedrock block storage.')
    const per=bits?Math.floor(32/bits):4096
    const words=new Reader(r.take(bits?4*Math.ceil(4096/per):0),true).v
    const n=bits?r.i32():1
    check(n>0 && n<=65536)
    const ids=[]
    for(let j=0;j<n;j++){
      const entry=r.nbt()
      ids.push(resolve(entry.name,entry.states||{},false))
    }
    const layer=new Uint32Array(4096)
    for(let j=0;j<4096;j++){
      const ix=bits?(words.getUint32(4*Math.floor(j/per),true)>>>((j%per)*bits))&((1<<bits)-1):0
      check(ix<n,'Bedrock palette index out of range.')
      layer[j]=ids[ix]
    }
    layers.push(layer)
  }
  return layers.length?layers:[empty]
}
