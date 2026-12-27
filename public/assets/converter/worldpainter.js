'use strict'
function readProject(bytes){
  const r=new Reader(bytes),refs=[],tiles=[],descriptors=new Set()
  const prefix='org.pepsoft.worldpainter.'
  const unsupported='Unsupported WorldPainter project. Export it as a Java world in WorldPainter and select its region files.'
  check(r.u32()===0xaced0005,unsupported)
  let dimension=null,depth=0,work=0,world=false
  function remember(value){
    check(refs.length<1500000,unsupported)
    refs.push(value)
    return value
  }
  function annotations(){
    while(r.b[r.p]!==0x78){
      if(r.b[r.p]===0x77){r.p++;r.take(r.u8())}
      else if(r.b[r.p]===0x7a){r.p++;r.take(r.i32())}
      else read()
    }
    r.p++
  }
  function fields(d,obj){
    if(d.parent)fields(d.parent,obj)
    for(const [type,key] of d.fields){
      check(++work<30000000,unsupported)
      switch(type){
        case 66:case 90:obj[key]=r.u8();break
        case 73:obj[key]=r.i32();break
        case 67:case 83:r.take(2);break
        case 70:r.take(4);break
        case 68:case 74:r.take(8);break
        case 76:case 91:obj[key]=read();break
        default:throw Error(unsupported)
      }
    }
    if(d.flags&1)annotations()
  }
  function read(){
    check(++depth<180 && ++work<30000000,unsupported)
    const v=token(r.u8())
    depth--
    return v
  }
  function token(t){
    if(t===0x70)return null
    if(t===0x71){
      const i=r.i32()-0x7e0000
      check(i>=0 && i<refs.length,unsupported)
      return refs[i]
    }
    if(t===0x74)return remember(r.str())
    if(t===0x7c){r.take(Number(r.u64()));return remember(null)}
    if(t===0x72){
      const d=remember({name:r.str(),fields:[]})
      r.take(8)
      d.flags=r.u8()
      const n=r.u16()
      check(n<1024 && !(d.flags&4),unsupported)
      for(let i=0;i<n;i++){
        const k=r.u8()
        d.fields.push([k,r.str()])
        if(k===76 || k===91)read()
      }
      annotations()
      d.parent=read()
      check(d.parent===null || descriptors.has(d.parent),unsupported)
      d.level=(d.parent?.level||0)+1
      check(d.level<32,unsupported)
      descriptors.add(d)
      return d
    }
    check([0x73,0x75,0x76,0x7e].includes(t),unsupported)
    const d=read()
    check(descriptors.has(d),unsupported)
    if(t===0x76)return remember(null)
    if(t===0x7e){const e=remember(Object.create(null));e.value=read();return e}
    if(t===0x75){
      const n=r.i32(),size=({B:1,Z:1,C:2,S:2,I:4,F:4,J:8,D:8})[d.name[1]]
      check(n>=0 && d.name.startsWith('['),unsupported)
      if(size)return remember(r.take(n*size))
      remember(null)
      for(let i=0;i<n;i++)read()
      return null
    }
    const obj=remember(Object.create(null)),outer=dimension
    if(d.name===prefix+'World2')world=true
    if(d.name===prefix+'Dimension')dimension=obj
    fields(d,obj)
    if(d.name===prefix+'Tile' && dimension)tiles.push({obj,dimension})
    dimension=outer
    return obj
  }
  while(r.left)read()
  const surface=tiles.filter(({dimension:d})=>d.anchor?
    d.anchor.dim===0 && !d.anchor.invert && d.anchor.role?.value==='DETAIL':d.dim===0)
  check(world && surface.length,unsupported)
  check(surface.length<=3125,'WorldPainter project exceeds 200,000 chunks. Export a smaller selection.')
  return surface
}

async function worldPainter(file){
  progress('Reading WorldPainter project',0,1)
  const tiles=readProject(await expand(new Uint8Array(await file.arrayBuffer()),'gzip',384*MiB))
  const materials='grass_block dirt sand sandstone stone stone water lava snow snow gravel clay cobblestone mossy_cobblestone netherrack soul_sand obsidian bedrock sand netherrack stone sand'.split(' ')
  Object.assign(materials,{27:'mycelium',28:'end_stone',29:'grass_block',49:'coarse_dirt',50:'podzol',51:'red_sand',52:'hardened_clay',69:'hardened_clay',70:'red_sand',71:'red_sandstone',72:'granite',73:'diorite',74:'andesite',75:'stone',100:'dirt_path',101:'magma'})
  'white orange magenta light_blue yellow lime pink gray light_gray cyan purple blue brown green red black'.split(' ').forEach((color,i)=>materials[53+i]=color+'_terracotta')
  'deepslate tuff basalt blackstone soul_soil warped_nylium crimson_nylium calcite mud sand moss_block pale_moss_block'.split(' ').forEach((name,i)=>materials[150+i]=name)
  const block=name=>definitions.get('minecraft:'+name)?.id
  const stone=block('stone'),water=block('water'),bedrock=block('bedrock'),dirt=block('dirt')
  const ids=new Uint32Array(256)
  const notes='WorldPainter approximation: heights and water levels with simplified surface and underground materials. Layers, masks and custom objects skipped.'
  const types=new Set()
  for(const {obj:t} of tiles){
    check(t.terrain instanceof Uint8Array && t.terrain.length===16384,'Invalid WorldPainter surface.')
    for(const type of t.terrain)types.add(type)
  }
  for(const type of types){
    ids[type]=block(materials[type])
    if(!ids[type])defaults.set('WorldPainter terrain '+type,'minecraft:grass_block')
  }
  if(defaults.size){
    postMessage({review:[...defaults],blocks:[...definitions.keys()].sort(),notes,early:true})
    const selected=await new Promise(resolve=>{onmessage=e=>resolve(e.data.choices)})
    for(const [source,target] of selected){
      check(defaults.has(source) && definitions.has(target),'Invalid surface replacement.')
      replacements.set(source,target)
    }
    for(const type of types)if(!ids[type])ids[type]=substitute('WorldPainter terrain '+type,'minecraft:grass_block')
  }
  let count=0
  for(const {obj:t,dimension} of tiles){
    progress('Building WorldPainter terrain',count++,tiles.length,3,92)
    const bottom=t.minHeight??dimension.minHeight??0
    const view=(a,n)=>{
      check(a instanceof Uint8Array && a.length===16384*n,'Invalid WorldPainter tile data.')
      return new DataView(a.buffer,a.byteOffset,a.length)
    }
    const h=t.tall?view(t.tallHeightMap,4):view(t.heightMap,2)
    const w=t.tall?view(t.tallWaterLevel,2):view(t.waterLevel,1)
    view(t.terrain,1)
    check(Number.isInteger(bottom) && bottom>=-64 && bottom<320 && t.maxHeight<=320 && t.maxHeight>bottom,'WorldPainter height range must fit within Y -64 to 319.')
    for(let cz=0;cz<8;cz++)for(let cx=0;cx<8;cx++){
      const sections=new Map()
      for(let x=0;x<16;x++)for(let z=0;z<16;z++){
        const index=(cz*16+z)*128+cx*16+x
        const y=bottom+Math.round((t.tall?h.getUint32(index*4):h.getUint16(index*2))/256)
        const level=bottom+(t.tall?w.getUint16(index*2):w.getUint8(index))
        check(y<320 && level<320,'WorldPainter terrain exceeds Y 319.')
        const type=t.terrain[index]
        const top=ids[type],soil=top===block('grass_block') || type===27 || type===50?dirt:top
        const offset=(x*16+z)*16
        for(let sy=bottom>>4;sy<=Math.max(y,level)>>4;sy++){
          if(!sections.has(sy))sections.set(sy,[new Uint32Array(4096)])
          const layer=sections.get(sy)[0]
          for(let b=Math.max(bottom,sy*16);b<=Math.min(sy*16+15,Math.max(y,level));b++){
            layer[offset+(b&15)]=b===bottom?bedrock:b>y?water:b===y?top:b>=y-3?soil:stone
          }
        }
      }
      saveChunk(t.x*8+cx,t.y*8+cz,sections)
    }
  }
  return notes
}
