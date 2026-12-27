const {randomBytes, randomUUID, createHash} = require('node:crypto')

const env = process.env
const categories = ['Administration','Chat','Economy','Gameplay','Protection','Utilities','Worlds','Other']
const catalog = 'steorra:plugins:v1'
const profilesKey = 'steorra:profiles:v1'
const moderationKey = 'steorra:profile-moderation:v1'
const token = () => randomBytes(32).toString('base64url')
const key = value => createHash('sha256').update(value).digest('base64url')
const fail = (status, message) => { throw Object.assign(new Error(message), {status}) }
const check = (ok, status, message) => { if (!ok) fail(status,message) }
const role = id => id === env.PLUGIN_OWNER_ID ? 'owner' :
  (env.PLUGIN_STAFF_IDS || '').split(',').map(id => id.trim()).includes(id) ? 'staff' : 'member'
const sessionKey = sid => 'steorra:session:' + key(sid)
const cookie = (name,value,age) => '__Host-steorra-' + name + '=' + value +
  '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' + age

async function redis(...command) {
  const response = await fetch(env.UPSTASH_REDIS_REST_URL, {
    method:'POST', redirect:'error', signal:AbortSignal.timeout(5000),
    headers:{Authorization:'Bearer '+env.UPSTASH_REDIS_REST_TOKEN,'Content-Type':'application/json'},
    body:JSON.stringify(command)
  })
  const data = await response.json()
  if (!response.ok || data.error) throw new Error('Storage unavailable')
  return data.result
}

async function github(path, access) {
  const headers = {Accept:'application/vnd.github+json','User-Agent':'SteorraBE-Plugins'}
  if (access) headers.Authorization='Bearer '+access
  const r = await fetch('https://api.github.com/'+path, {headers, redirect:'error',signal:AbortSignal.timeout(7000)})
  if (r.status===404) fail(422,'The public repository or published GitHub release could not be found.')
  check(r.ok,503,'GitHub is unavailable or rate limited. Try again shortly.')
  return r.json()
}

async function authorize(req,res,origin,params,cookies) {
  const redirect_uri = origin+'/api/plugins/'
  if (params.get('action')==='login') {
    const verifier = token()
    const state = token()
    res.setHeader('Set-Cookie',[cookie('state',state,600),cookie('pkce',verifier,600)])
    return res.redirect(302,'https://github.com/login/oauth/authorize?'+new URLSearchParams({
      client_id:env.GITHUB_CLIENT_ID,redirect_uri,state,code_challenge:key(verifier),code_challenge_method:'S256',scope:''
    }))
  }
  const state = cookies['__Host-steorra-state']
  const verifier = cookies['__Host-steorra-pkce']
  const clear = [cookie('state','',0),cookie('pkce','',0)]
  res.setHeader('Set-Cookie',clear)
  try {
    check(state && verifier && state===params.get('state') && params.get('code'),403,'Invalid sign-in')
    const r = await fetch('https://github.com/login/oauth/access_token',{
      method:'POST', redirect:'error',signal:AbortSignal.timeout(7000),headers:{Accept:'application/json'},
      body:new URLSearchParams({client_id:env.GITHUB_CLIENT_ID,client_secret:env.GITHUB_CLIENT_SECRET,
        redirect_uri,code:params.get('code'),code_verifier:verifier})
    })
    const auth = await r.json()
    check(r.ok && auth.access_token,403,'Sign-in failed')
    const user = await github('user',auth.access_token)
    check(Number.isSafeInteger(user.id) && user.id>0 && user.login,403,'Invalid GitHub user')
    const sid=token()
    await redis('SET',sessionKey(sid),JSON.stringify({id:String(user.id),login:user.login}),'EX',28800)
    res.setHeader('Set-Cookie',[...clear,cookie('session',sid,28800)])
    return res.redirect(303,'/plugins/')
  } catch {
    return res.redirect(303,'/plugins/?signin=failed')
  }
}

function field(value,label,min,max) {
  const text=typeof value==='string' ? value.trim() : ''
  check(text.length>=min && text.length<=max && !/[\x00-\x1f\x7f]/.test(text),400,
    label+' must be '+min+'–'+max+' characters on one line.')
  return text
}

async function verifyRelease(url) {
  const match=/^https:\/\/github\.com\/([\w-]+\/[\w.-]+)\/releases\/download\/([\w.+-]+)\/([\w.+-]+\.jar)$/.exec(url)
  check(match && !match.slice(1).some(part=>part.split('/').some(s=>s==='.' || s==='..')),400,
    'Use a direct public GitHub release link ending in .jar, with a simple version tag.')
  const [,repo,tag]=match
  const release=await github('repos/'+repo+'/releases/tags/'+encodeURIComponent(tag))
  const asset=release.assets?.find(a=>a.browser_download_url===url && a.state==='uploaded' && a.size>0)
  check(!release.draft && release.published_at && release.tag_name===tag && asset,422,
    'Copy the exact JAR link from a published GitHub release.')
  return {repo,tag,assetId:asset.id,digest:asset.digest || null}
}

function publicEntry(p) {
  const {id,name,description,category,api,repo,tag,url,digest,author,reviewed}=p
  return {id,name,description,category,api,repo,tag,url,digest,author,reviewed,profileId:p.authorId,overview:p.overview || ''}
}

async function create(body,user) {
  const name=field(body.name,'Plugin name',2,48)
  const description=field(body.description,'Description',20,320)
  const overview=typeof body.overview==='string'?body.overview.trim().replaceAll('\r\n','\n'):''
  check(overview.length<=1200 && !/[\x00-\x09\x0b-\x1f\x7f]/.test(overview),400,'Use up to 1200 characters of plain text for the overview.')
  const api=field(body.api,'API version',3,16)
  check(/^\d+\.\d+(?:\.\d+)?$/.test(api),400,'Enter a numeric API version such as 1.1.')
  check(categories.includes(body.category),400,'Choose a category.')
  const url=field(body.url,'Download URL',20,420)
  const quota='steorra:submissions:'+user.id
  const attempts=await redis('EVAL', "local n=redis.call('INCR', KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],3600) end; return n",1,quota)
  check(attempts<=12,429,'Submission limit reached. Try again in an hour.')
  const release=await verifyRelease(url)
  const entry={id:randomUUID(),name,description,overview,category:body.category,api,url,...release,
    author:user.login,authorId:user.id,created:Date.now(),status:'pending',revision:1}
  const saved=await redis('EVAL',`
    if redis.call('HLEN',KEYS[1]) >= 1000 then return -1 end
    if redis.call('HEXISTS',KEYS[2],ARGV[1]) == 1 then return 0 end
    redis.call('HSET',KEYS[1],ARGV[2],ARGV[3])
    redis.call('HSET',KEYS[2],ARGV[1],ARGV[2])
    return 1`,2,catalog,catalog+':assets',url,entry.id,JSON.stringify(entry))
  check(saved!==-1,503,'The directory is full. Contact staff.')
  check(saved===1,409,'That JAR is already listed or awaiting review.')
}

async function moderateProfile(body,user) {
  check(role(user.id)!=='member',403,'Staff access required.')
  const id=field(body.profileId,'Profile ID',1,20)
  check(/^[1-9]\d*$/.test(id),400,'Invalid profile ID.')
  const reason=field(body.reason,'Internal reason',3,240)
  const raw=await redis('HGET',moderationKey,id)
  const current=raw?JSON.parse(raw):{revision:0,hidden:false}
  const hidden=body.action==='hideProfile'
  check(current.revision===body.revision && current.hidden!==hidden,409,'Profile changed. Refresh before continuing.')
  const updated={hidden,reason,reviewer:user.login,reviewerId:user.id,reviewed:Date.now(),revision:current.revision+1}
  const saved=await redis('EVAL',`
    if not redis.call('HGET',KEYS[2],ARGV[1]) and ARGV[4]=='hideProfile' then return 0 end
    if (redis.call('HGET',KEYS[1],ARGV[1]) or '') ~= ARGV[2] then return 0 end
    redis.call('HSET',KEYS[1],ARGV[1],ARGV[3])
    return 1`,2,moderationKey,profilesKey,id,raw||'',JSON.stringify(updated),body.action)
  check(saved===1,409,'Profile changed. Refresh before continuing.')
}

async function review(body,user) {
  check(role(user.id)!=='member',403,'Staff access required.')
  const id=field(body.id,'Submission ID',36,36)
  const raw=await redis('HGET',catalog,id)
  check(raw,404,'Submission not found.')
  const entry=JSON.parse(raw)
  if(body.action==='note'){
    check(entry.revision===body.revision,409,'This release changed. Refresh before adding your note.')
    const notes=entry.notes||[]
    check(notes.length<20,409,'This release already has 20 staff notes.')
    const note={text:field(body.reason,'Staff note',3,240),reviewer:user.login,reviewerId:user.id,created:Date.now()}
    const updated={...entry,revision:entry.revision+1,notes:[...notes,note]}
    const saved=await redis('EVAL',`
      if redis.call('HGET',KEYS[1],ARGV[1]) ~= ARGV[2] then return 0 end
      redis.call('HSET',KEYS[1],ARGV[1],ARGV[3])
      return 1`,1,catalog,id,raw,JSON.stringify(updated))
    check(saved===1,409,'This release changed. Refresh before adding your note.')
    return
  }
  const next={approve:'approved',reject:'rejected',unpublish:'removed'}[body.action]
  check(entry.revision===body.revision && entry.status===(next==='removed'?'approved':'pending'),409,
    'This listing has changed. Refresh before reviewing it.')
  const reason=field(body.reason || '','Review note',next==='approved'?0:3,240)
  if (next==='approved') {
    const asset=await verifyRelease(entry.url)
    check(asset.assetId===entry.assetId && asset.digest===entry.digest,409,
      'The release asset changed. Reject this submission and request a fresh one.')
  }
  const decision={status:next,reviewer:user.login,reviewerId:user.id,reason,reviewed:Date.now()}
  const updated={...entry,...decision,revision:entry.revision+1,history:[...(entry.history||[]),decision]}
  const saved=await redis('EVAL',`
    if redis.call('HGET',KEYS[1],ARGV[1]) ~= ARGV[2] then return 0 end
    redis.call('HSET',KEYS[1],ARGV[1],ARGV[3])
    if ARGV[4] ~= 'approved' then redis.call('HDEL',KEYS[2],ARGV[5]) end
    return 1`,2,catalog,catalog+':assets',id,raw,JSON.stringify(updated),next,entry.url)
  check(saved===1,409,'Another reviewer updated this listing. Refresh to see the change.')
}

module.exports = async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('X-Content-Type-Options','nosniff')
  try {
    const origin=env.PLUGIN_SITE_ORIGIN
    const params=new URL(req.url,'https://localhost').searchParams
    const configured=origin && /^https:\/\/[\w.-]+$/.test(origin) && env.GITHUB_CLIENT_ID &&
      env.GITHUB_CLIENT_SECRET && /^[1-9]\d*$/.test(env.PLUGIN_OWNER_ID) &&
      env.UPSTASH_REDIS_REST_URL?.startsWith('https://') && env.UPSTASH_REDIS_REST_TOKEN
    if (!configured && req.method==='GET' && !params.size) return res.json({configured:false,entries:[]})
    check(configured,503,'Directory configuration incomplete.')
    check(req.headers.host===new URL(origin).host,403,'Use the configured production site.')
    const cookies=Object.fromEntries((req.headers.cookie||'').split(';').map(c=>c.trim().split('=')))
    if (req.method==='GET' && (params.has('code') || params.has('error') || params.get('action')==='login'))
      return await authorize(req,res,origin,params,cookies)
    const sid=cookies['__Host-steorra-session']
    const user=sid && JSON.parse(await redis('GET',sessionKey(sid)))
    const staff=user && role(user.id)!=='member'
    if (req.method==='GET') {
      const records=await redis('HVALS',catalog)
      const entries=[]
      for (const raw of records) {
        const p=JSON.parse(raw)
        if (staff) entries.push(p)
        else if (user && p.authorId===user.id) entries.push({...publicEntry(p),status:p.status,reason:p.reason,created:p.created,authorId:user.id})
        else if (p.status==='approved') entries.push({...publicEntry(p),status:p.status})
      }
      const ids=new Set(entries.filter(p=>p.status==='approved').map(p=>p.profileId || p.authorId))
      if(user) ids.add(user.id)
      const profiles={},moderation={}
      let flagsForSelf=false
      if(ids.size){
        const [rows,flags]=await Promise.all([redis('HMGET',profilesKey,...ids),redis('HMGET',moderationKey,...ids)])
        Array.from(ids).forEach((id,i)=>{
          const flag=flags[i] && JSON.parse(flags[i])
          if(id===user?.id)flagsForSelf=!!flag?.hidden
          if(staff && flag)moderation[id]=flag
          if(rows[i] && (!flag?.hidden || staff || user?.id===id))profiles[id]=JSON.parse(rows[i])
        })
      }
      return res.json({configured:true,profiles,moderation:staff?moderation:undefined,profileHidden:!!(user && flagsForSelf),user:user?{...user,role:role(user.id)}:null,entries})
    }
    check(req.method==='POST',405,'Method not allowed.')
    check(req.headers.origin===origin && req.headers['content-type']?.split(';')[0]==='application/json',403,'Invalid request origin.')
    check(user,401,'Sign in again to continue.')
    const body=req.body
    check(body && typeof body==='object' && JSON.stringify(body).length<=6500,400,'Invalid request.')
    if (body.action==='logout') {
      await redis('DEL',sessionKey(sid))
      res.setHeader('Set-Cookie',cookie('session','',0))
    } else if (body.action==='profile') {
      const display=field(body.display,'Display name',0,40)
      const bio=field(body.bio,'Bio',0,200)
      if(display || bio) await redis('HSET',profilesKey,user.id,JSON.stringify({display,bio}))
      else await redis('HDEL',profilesKey,user.id)
    } else if (body.action==='submit') await create(body,user)
    else if (['hideProfile','restoreProfile'].includes(body.action)) await moderateProfile(body,user)
    else if (['approve','reject','unpublish','note'].includes(body.action)) await review(body,user)
    else fail(400,'Unknown action.')
    res.json({ok:true})
  } catch(error) {
    res.status(error.status||503).json({error:error.status?error.message:'The plugin service is unavailable. Please retry.'})
  }
}
