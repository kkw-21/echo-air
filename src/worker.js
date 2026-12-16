const enc = new TextEncoder()
const hex = data => Array.from(new Uint8Array(data), b => b.toString(16).padStart(2,'0')).join('')
const hash = async s => hex(await crypto.subtle.digest('SHA-256',enc.encode(s)))
const day = 86400000
const json = Response.json.bind(Response)
const deny = (status=403) => new Response('Unavailable',{status})
const questions = {
  jump:'Two jumps have different projected board angle changes in the last 0.20 seconds. One tail is partly hidden at contact. Focus on how to verify the moment of contact.',
  pipe:'Two halfpipe hits have different camera views and unordered board tips. Focus on the board line against the wall at re-entry.'
}

export class ReviewRoom {
  constructor(ctx,env) { this.store=ctx.storage; this.ai=env.AI }
  async alarm(){ await this.store.deleteAll() }
  async question(topic) {
    if (!Object.hasOwn(questions,topic)) return deny(400)
    const key='prompt:'+topic
    const cached=await this.store.get(key)
    if(cached?.text) return json({text:cached.text})
    if(cached?.retry>Date.now()) return deny(429)
    // Only two fixed, anonymous prompts. Never send arbitrary input to inference.
    await this.store.put(key,{retry:Date.now()+3600000})
    try {
      const result=await this.ai.run('@cf/meta/llama-3.1-8b-instruct-fast',{
        messages:[
          {role:'system',content:'Write a single short English question a snowboard coach can ask while reviewing video. Ask about visible evidence only. No scores, numbers, rankings, quotes or advice. Return only the question.'},
          {role:'user',content:questions[topic]}
        ],max_tokens:72,temperature:0.15
      })
      const text=result.response?.trim()
      if(!text || text.length>260 || !text.endsWith('?') || /[0-9]/.test(text)) return deny(502)
      await this.store.put(key,{text})
      return json({text})
    } catch {return deny(503)}
  }
  async fetch(req){
    const path=new URL(req.url).pathname
    if(path==='/api/cue' && req.method==='POST') return this.question((await req.json()).topic)
    if(path!=='/api/pins') return deny(404)
    if(req.method==='DELETE'){await this.store.deleteAll();return json([])}
    const pins=await this.store.get('pins') || []
    if(req.method==='GET')return json(pins)
    if(req.method!=='POST')return deny(405)
    const {rider,sample,sync}=await req.json()
    if(!['T','M','liu','ai'].includes(rider) || !Number.isInteger(sample) || sample<0 ||
       sample>={T:419,M:419,liu:73,ai:61}[rider] || !['lift','touch'].includes(sync))return deny(422)
    const next=[{rider,sample,sync},...pins.filter(p=>p.rider!==rider || p.sample!==sample || p.sync!==sync)].slice(0,12)
    await this.store.put('pins',next)
    await this.store.setAlarm(Date.now()+day)
    return json(next)
  }
}

async function sign(key,data){
  const k=await crypto.subtle.importKey('raw',enc.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign'])
  return hex(await crypto.subtle.sign('HMAC',k,enc.encode(data)))
}
async function session(req, key) {
  const token=req.headers.get('Cookie')?.match(/(?:^|; *)__Host-air=([a-f0-9-]{36})[.](\d+)[.]([a-f0-9]{64})(?:;|$)/)
  if(!token || !key || +token[2]<Date.now())return null
  const [,id,until,sig]=token
  return (await sign(key,id+'.'+until))===sig?id:null
}
// Some static asset backends ignore Range. Keep seeking available in Safari
// and Chrome even when the origin returns a whole MP4.
async function video(req,env){
  const res=await env.ASSETS.fetch(req)
  if(res.status!==200)return res
  const headers=new Headers(res.headers)
  headers.set('Accept-Ranges','bytes')
  headers.set('Content-Type','video/mp4')
  const range=req.headers.get('Range')?.match(/^bytes=(\d*)-(\d*)$/)
  const match=req.headers.get('If-Range')
  if(req.method==='HEAD'||!range||!(range[1]||range[2])||match&&match!==headers.get('ETag'))
    return new Response(res.body,{headers})
  const data=await res.arrayBuffer(),n=data.byteLength
  const start=range[1]?Number(range[1]):Math.max(0,n-Number(range[2]))
  const end=range[1]&&range[2]?Math.min(n-1,Number(range[2])):n-1
  if(start>end)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+n}})
  headers.set('Content-Range','bytes '+start+'-'+end+'/'+n)
  headers.set('Content-Length',String(end-start+1))
  return new Response(new Uint8Array(data,start,end-start+1),{status:206,headers})
}
async function route(req,env) {
  const url=new URL(req.url), p=url.pathname
  const read=['GET','HEAD'].includes(req.method)
  if(!read && req.headers.get('Origin')!==url.origin)return deny()
  if(req.method==='POST' && (!/^application\/json\b/.test(req.headers.get('Content-Type')||'') ||
      !(Number(req.headers.get('Content-Length')??Infinity)<(p==='/api/check'?1500000:512))))return deny(413)
  if(p==='/api/unlock' && req.method==='POST'){
    const {code}=await req.json()
    if(typeof code!=='string' || !env.REVIEW_HASH || (await hash(code))!==env.REVIEW_HASH)return deny()
    const data=crypto.randomUUID()+'.'+(Date.now()+day)
    return json({ok:true},{headers:{'Set-Cookie':'__Host-air='+data+'.'+await sign(env.REVIEW_HASH,data)+'; Secure; HttpOnly; Path=/; Max-Age=86400; SameSite=Lax'}})
  }
  // Public files are an exact list generated at build time. No filesystem fallback.
  if(read && (p==='/' || env.PUBLIC.includes(p))) return p.endsWith('.mp4')?video(req,env):env.ASSETS.fetch(req)
  const id=await session(req,env.REVIEW_HASH)
  if(p==='/catalog.json' && read && !id)return json(env.PUBLIC.includes('/demo/sample.json')?{}:{importsOnly:true})
  if(!id)return deny()
  if(read&&p==='/review-demo.mp4')return video(req,env)
  if(read&&p==='/review-poster.jpg')return env.ASSETS.fetch(req)
  if(read && (p==='/catalog.json'||/^\/clips\/(?:T|M|liu|ai)-\d+[.]bin$/.test(p)))return env.ASSETS.fetch(req)
  if(p==='/api/check' && req.method==='POST')return env.METRICS.fetch(req)
  if(['/api/cue','/api/pins'].includes(p)){
    const room=env.ROOM.idFromName(p==='/api/cue'?'shared-questions':id)
    return env.ROOM.get(room).fetch(req)
  }
  return deny(404)
}
export default {
  async fetch(req,env){
    const result=await route(req,env).catch(()=>deny(400))
    const res=new Response(result.body,result)
    res.headers.set('Cache-Control','private, no-store')
    res.headers.set('Referrer-Policy','no-referrer')
    res.headers.set('X-Content-Type-Options','nosniff')
    res.headers.set('X-Robots-Tag','noindex')
    res.headers.set('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")
    return res
  }
}
