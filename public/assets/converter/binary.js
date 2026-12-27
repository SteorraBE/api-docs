'use strict'
const utf8 = new TextDecoder()
const encode = text => new TextEncoder().encode(text)
const MiB = 1024 ** 2
function check(ok, message = 'Invalid or truncated world data.') {
  if (!ok) throw new Error(message)
}
function join(parts) {
  const out = new Uint8Array(parts.reduce((n,b)=>n+b.length,0))
  let p=0
  for (const b of parts) { out.set(b,p); p+=b.length }
  return out
}
function crcTable(poly) {
  return Uint32Array.from({length:256},(_,n)=>{
    for(let j=0;j<8;j++) n=(n>>>1)^((n&1)?poly:0)
    return n
  })
}
const standard=crcTable(0xedb88320), castagnoli=crcTable(0x82f63b78)
function crc(data,table=standard) {
  let c=-1
  for(let i=0;i<data.length;i++) c=(c>>>8)^table[(data[i]^c)&255]
  return ~c>>>0
}
function verifyLevel(data,expected) {
  const c=crc(data,castagnoli)
  check((((c>>>15)|(c<<17))+0xa282ead8>>>0)===expected,'LevelDB checksum failed. Export again with the world closed.')
}
class Reader {
  constructor(bytes,le=false) {
    this.b=bytes
    this.v=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
    this.p=0
    this.le=le
    this.nodes=0
  }
  get left(){return this.b.length-this.p}
  take(n){check(n>=0 && n<=this.left);this.p+=n;return this.b.subarray(this.p-n,this.p)}
  u8(){return this.v.getUint8(this.p++)}
  i8(){return this.v.getInt8(this.p++)}
  u16(){this.p+=2;return this.v.getUint16(this.p-2,this.le)}
  i32(){this.p+=4;return this.v.getInt32(this.p-4,this.le)}
  u32(){return this.i32()>>>0}
  u64(){this.p+=8;return this.v.getBigUint64(this.p-8,this.le)}
  varint(){
    let n=0
    for(let i=0;i<=49;i+=7){
      const v=this.u8()
      n+=(v&127)*2**i
      if(v<128){check(Number.isSafeInteger(n));return n}
    }
    throw Error('Invalid LevelDB integer.')
  }
  str(){return utf8.decode(this.take(this.u16()))}
  nbt(){check(this.u8()===10,'Expected a compound NBT tag.');this.str();return this.tag(10,0)}
  tag(t,d) {
    check(++this.nodes<=1500000 && d<64,'NBT structure exceeds the safety limit.')
    switch(t){
      case 1:return this.i8()
      case 2:return this.u16()<<16>>16
      case 3:return this.i32()
      case 4:return this.u64()
      case 5:this.take(4);return
      case 6:this.take(8);return
      case 7:return this.take(this.i32())
      case 8:return this.str()
      case 9:{
        const type=this.u8(),size=this.i32(),values=[]
        check(size>=0 && size<=500000)
        for(let i=0;i<size;i++)values.push(this.tag(type,d+1))
        return values
      }
      case 10:{
        const obj=Object.create(null)
        for(let type;(type=this.u8());)obj[this.str()]=this.tag(type,d+1)
        return obj
      }
      case 11:return new Reader(this.take(this.i32()*4),this.le).v
      case 12:return new Reader(this.take(this.i32()*8),this.le).v
      default:throw Error('Unknown NBT tag '+t)
    }
  }
}
async function expand(data,format,limit) {
  const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream(format)).getReader()
  const parts=[]
  let n=0
  while(true){
    const {done,value}=await stream.read()
    if(done)break
    n+=value.length
    if(n>limit){await stream.cancel();throw Error('Compressed data exceeds the allowed size.')}
    parts.push(value)
  }
  return join(parts)
}
async function slice(file,start,len) {
  check(start>=0 && len>=0 && start+len<=file.size,'Invalid ZIP offsets.')
  return new Uint8Array(await file.slice(start,start+len).arrayBuffer())
}
async function archive(file) {
  const len=Math.min(file.size,65557)
  const tail=new Reader(await slice(file,file.size-len,len),true)
  let end=len-22
  while(end>=0 && tail.v.getUint32(end,true)!==0x06054b50)end--
  check(end>=0,'Select a valid ZIP, .mcworld, Java .mca region or gzip WorldPainter .world project.')
  tail.p=end+10
  const count=tail.u16(),size=tail.u32(),start=tail.u32()
  check(count<65535 && size<32*MiB && start!==0xffffffff,'ZIP64 is unsupported. Split the world into smaller exports.')
  const r=new Reader(await slice(file,start,size),true)
  const entries=new Map()
  let total=0
  for(let i=0;i<count;i++){
    check(r.u32()===0x02014b50)
    r.take(4)
    const flags=r.u16(),method=r.u16()
    r.take(4)
    const checksum=r.u32(),compressed=r.u32(),raw=r.u32()
    const nameSize=r.u16(),skip=r.u16()+r.u16()
    r.take(8)
    const offset=r.u32()
    let name=utf8.decode(r.take(nameSize)).replaceAll('\\','/')
    r.take(skip)
    if(/^r\.-?\d+\.-?\d+\.mca$/i.test(name))name='region/'+name
    if(!/(^|\/)((?:region\/)?r\.-?\d+\.-?\d+\.mca|db\/(CURRENT|MANIFEST-\d+|\d+\.(ldb|sst|log))|level\.dat)$/i.test(name)||name.includes('__MACOSX/'))continue
    check(!entries.has(name),'Duplicate world entries in ZIP.')
    total+=raw
    check(total<=2048*MiB && raw<=128*MiB && compressed<=130*MiB,'World exceeds 2 GiB of map data or 128 MiB per file.')
    entries.set(name,async()=>{
      check(!(flags&1) && (method===8 || method===0),'Use an unencrypted ZIP with standard Deflate compression.')
      const head=new Reader(await slice(file,offset,30),true)
      check(head.u32()===0x04034b50)
      head.p=26
      let bytes=await slice(file,offset+30+head.u16()+head.u16(),compressed)
      if(method===8)bytes=await expand(bytes,'deflate-raw',raw)
      check(bytes.length===raw && crc(bytes)===checksum,'ZIP checksum failed. Re-export the world.')
      return bytes
    })
  }
  return entries
}
