'use strict'
const definitions=new Map(),states=[null],empty=new Uint32Array(4096)
const missing=new Set(),approx=new Set()
const defaults=new Map(),replacements=new Map()
function substitute(source,fallback='minecraft:air'){
  if(defaults.size<4096)defaults.set(source,fallback)
  const target=replacements.get(source)??fallback
  if(target==='minecraft:air' && missing.size<4096)missing.add(source)
  return definitions.get(target).id
}
let legacy
async function loadPalette(){
  const [palette,mappings]=await Promise.all([fetch('palette.bin'),fetch('legacy.json')])
  check(palette.ok && mappings.ok,'Block mapping files are unavailable.')
  legacy=await mappings.json()
  const r=new Reader(await expand(new Uint8Array(await palette.arrayBuffer()),'gzip',16*MiB))
  while(r.left){
    const preferred=r.u8(),start=r.p,name=r.str(),props={}
    for(let i=r.u16();i;i--){
      const key=r.str(),type=r.u8()
      props[key]=type===0?Boolean(r.u8()):type===1?r.i32():r.str()
    }
    if(!definitions.has(name))definitions.set(name,{variants:new Map(),keys:Object.keys(props)})
    const def=definitions.get(name)
    const id=name==='minecraft:air'?0:states.length
    states[id]={name,raw:r.b.subarray(start,r.p),props}
    if(preferred || def.id===undefined)def.id=id
    def.variants.set(def.keys.map(k=>props[k]).join('|'),id)
  }
  check(states[0]?.name==='minecraft:air','Invalid server palette.')
}
const alias=new Map(Object.entries({
  end_stone_bricks:'end_bricks',magma_block:'magma',melon:'melon_block',nether_quartz_ore:'quartz_ore',
  cave_air:'air',void_air:'air',grass_path:'dirt_path',grass:'grass_block',snow_block:'snow',
  spawner:'mob_spawner',cobweb:'web',sugar_cane:'reeds',terracotta:'hardened_clay',
  lily_pad:'waterlily',bricks:'brick_block',nether_bricks:'nether_brick',oak_door:'wooden_door',
  wall_torch:'torch',dead_bush:'deadbush',stone_stairs:'normal_stone_stairs',cobblestone_stairs:'stone_stairs',
  oak_sign:'standing_sign',oak_wall_sign:'wall_sign',oak_trapdoor:'trapdoor',oak_button:'wooden_button',
  oak_fence_gate:'fence_gate',oak_pressure_plate:'wooden_pressure_plate',jack_o_lantern:'lit_pumpkin'
}))
function resolve(original,props,java){
  check(typeof original==='string' && original.length<512,'Invalid palette identifier.')
  let name=original.replace(/^minecraft:/,'')
  if(java){
    if(name==='grass')name='short_grass'
    else if(name==='snow')name='snow_layer'
    else if(name==='cobblestone_stairs')name='stone_stairs'
    else if(name==='stone_stairs')name='normal_stone_stairs'
    else if(name.endsWith('_slab') && props.type==='double')name=name.replace(/_slab$/,'_double_slab')
    else if(props.lit==='true' && ['furnace','smoker','blast_furnace','redstone_ore'].includes(name))name='lit_'+name
  }else{
    if(name==='grass')name='grass_block'
    if(['log','log2','planks','leaves','leaves2'].includes(name)){
      const wood=props.old_log_type||props.new_log_type||props.wood_type||props.old_leaf_type||props.new_leaf_type||'oak'
      name=(wood==='dark_oak'?'dark_oak':wood)+'_'+name.replace('2','')
    }
    if(name==='stone' && props.stone_type)name=props.stone_type
    if(name==='dirt' && props.dirt_type==='coarse')name='coarse_dirt'
    if(name==='sand' && props.sand_type==='red')name='red_sand'
    if(props.color && ['wool','concrete','stained_glass','carpet'].includes(name))name=props.color+'_'+name
  }
  let def=definitions.get('minecraft:'+name)
  if(!def)def=definitions.get('minecraft:'+alias.get(name))
  if(!def){
    return substitute(original)
  }
  const base=states[def.id].props
  const used=new Set()
  const prop=(key,fallback)=>{
    const map={pillar_axis:'axis','minecraft:cardinal_direction':'facing',liquid_depth:'level',
      growth:'age',persistent_bit:'persistent',open_bit:'open',door_hinge_bit:'hinge',upper_block_bit:'half',
      upside_down_bit:'half','minecraft:vertical_half':'type',weirdo_direction:'facing',
      torch_facing_direction:'facing',height:'layers',ground_sign_direction:'rotation'}
    const src=java && map[key]?map[key]:key
    if(!Object.hasOwn(props,src))return fallback
    used.add(src)
    let v=props[src]
    if(java){
      if(key==='height')v=Number(v)-1
      if(key==='weirdo_direction')v=['east','west','south','north'].indexOf(v)
      if(key==='torch_facing_direction')v={east:'west',west:'east',north:'south',south:'north'}[v]
      if(key==='minecraft:vertical_half' && v==='double')v='bottom'
      if(typeof fallback==='boolean')return ['true','top','upper','right'].includes(v)
    }
    if(typeof fallback==='boolean')return Boolean(v)
    return typeof fallback==='number'?Number(v):v
  }
  const id=def.variants.get(def.keys.map(k=>prop(k,base[k])).join('|'))
  if(id===undefined || Object.keys(props).some(k=>!used.has(k) && k!=='waterlogged')){
    if(approx.size<4096)approx.add(original)
  }
  return id??def.id
}
class Writer {
  constructor(){this.buf=new Uint8Array(512);this.p=0}
  grow(n){
    if(this.p+n<=this.buf.length)return
    const next=new Uint8Array(Math.max(this.buf.length*2,this.p+n))
    next.set(this.buf);this.buf=next
  }
  byte(n){this.grow(1);this.buf[this.p++]=n}
  short(n){this.byte(n>>>8);this.byte(n)}
  int(n){this.short(n>>>16);this.short(n)}
  add(b){this.grow(b.length);this.buf.set(b,this.p);this.p+=b.length}
  take(){return this.buf.subarray(0,this.p)}
}
function cells(out,layer,dict){
  const first=layer[0]
  let p=1
  while(p<4096 && layer[p]===first)p++
  const key=id=>{
    if(!dict.has(id))dict.set(id,dict.size)
    return dict.get(id)
  }
  if(p===4096){out.byte(0);out.int(key(first));return}
  const palette=new Map(),indexes=new Uint16Array(4096)
  let runs=0
  for(let i=0;i<4096;i++){
    if(i===0 || layer[i]!==layer[i-1])runs++
    if(!palette.has(layer[i]))palette.set(layer[i],palette.size)
    indexes[i]=palette.get(layer[i])
  }
  const wide=palette.size>256
  const rle=runs*4<(wide?8192:4096)
  out.byte(rle?1:2);out.short(palette.size)
  for(const id of palette.keys())out.int(key(id))
  if(!rle){
    if(wide)for(const id of indexes)out.short(id)
    else out.add(new Uint8Array(indexes))
  }else{
    for(let i=0,j;i<4096;i=j){
      j=i+1
      while(j<4096 && indexes[j]===indexes[i])j++
      out.short(j-i);out.short(indexes[i])
    }
  }
}
const regions=new Map()
let converted=0,clipped=0,outputSize=0,spawn=null,goodDistance=Infinity
const unsafe=/water|lava|leaves|glass_pane|fire|cactus|torch|flower|grass$|vine|bush|snow_layer|fence|door|rail|sapling|web|seagrass|powder_snow|magma|portal|dripstone/
function findSpawn(x,z,sections){
  const d=x*x+z*z
  if(d>=goodDistance)return
  for(let col=0;col<256;col++){
    const local=(col+136)%256
    for(let sy=19;sy>=-4;sy--){
      const layer=sections.get(sy)?.[0]
      if(!layer || layer===empty)continue
      let y=15
      while(y>=0 && !layer[local*16+y])y--
      if(y<0)continue
      const id=layer[local*16+y]
      if(sy*16+y>317 || unsafe.test(states[id].name))break
      spawn={x:x*16+(local>>4),y:sy*16+y+1,z:z*16+(local&15)}
      goodDistance=d
      return
    }
  }
}
function saveChunk(x,z,sections){
  check(Number.isInteger(x) && Number.isInteger(z) && Math.max(Math.abs(x),Math.abs(z))<=1875000,'Chunk outside supported coordinates.')
  const dict=new Map([[0,0]]),body=new Writer()
  for(const y of sections.keys()){
    check(Number.isInteger(y))
    if(y< -4 || y>19)clipped++
  }
  findSpawn(x,z,sections)
  for(let y=-4;y<20;y++){
    const layers=sections.get(y)||[empty]
    body.byte(layers.length)
    for(const layer of layers)cells(body,layer,dict)
    body.byte(0);body.int(1)
  }
  const raw=new Writer()
  for(const v of [x,z,-64,384,0,dict.size])raw.int(v)
  for(const id of dict.keys())raw.add(states[id].raw)
  raw.add(body.take())
  check(raw.p<=16*MiB)
  const zipped=fflate.gzipSync(raw.take(),{level:4,mtime:0})
  const name='r.'+(x>>4)+'.'+(z>>4)+'.str'
  if(!regions.has(name)){
    const h=new Writer()
    for(const n of [0x53545247,1,x>>4,z>>4])h.int(n)
    regions.set(name,{header:h.take(),slots:new Map()})
  }
  const slots=regions.get(name).slots,slot=(z&15)*16+(x&15)
  check(!slots.has(slot),'Two input chunks overlap. Choose one world at a time.')
  const record=new Writer()
  record.int(slot);record.int(20+zipped.length);record.int(crc(record.take()))
  for(const v of [0x53544348,3,raw.p,crc(raw.take()),zipped.length])record.int(v)
  slots.set(slot,join([record.take(),zipped]))
  outputSize+=record.p+zipped.length
  check(++converted<=200000 && outputSize<=256*MiB,'Output exceeds 200,000 chunks or 256 MiB. Convert fewer regions at once.')
}
