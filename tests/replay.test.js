import test from 'node:test'
import assert from 'node:assert/strict'
import {motion} from '../public/analysis.js'
import {audit} from '../src/metrics.js'
import worker,{ReviewRoom} from '../src/worker.js'

function line(deg,x=0,y=0){
  const a=deg*Math.PI/180
  return [x,y,x+50*Math.cos(a),y-50*Math.sin(a)]
}
function clip(){
  return {width:640,dt:1/30,lift:0,touch:30,marks:Array.from({length:31},(_,i)=>({axis:line(i*12)}))}
}
function payload(){
  const {marks,dt,...r}=clip()
  return {...r,pipe:false,replay:false,samples:marks.map((m,i)=>[dt*i,0,...m.axis])}
}
test('unwrapped angle and slope cross the ±180 boundary',()=>{
  const r=motion.compute(clip())
  assert.ok(Math.abs(r.board[30].turn-360)<1e-8)
  assert.ok(Math.abs(r.board[15].rate-360)<1e-8)
})
test('translation alone cannot create angular motion',()=>{
  const r=clip()
  r.marks.forEach((m,i)=>m.axis=line(30,i*30,-i*24))
  motion.compute(r)
  assert.ok(Math.abs(r.peak.value)<1e-7)
})
test('missing evidence breaks cumulative turn',()=>{
  const r=clip()
  r.marks[14].break=true
  motion.compute(r)
  assert.equal(r.board[15].turn,undefined)
  assert.ok(r.last)
})
test('a cut near landing blocks the terminal estimate',()=>{
  const r=clip()
  r.marks[26].cut=true
  assert.equal(motion.compute(r).last,null)
})
test('a short hole interpolates but a long interruption does not',()=>{
  const r=clip()
  delete r.marks[2].axis
  for(let i=10;i<=18;i++)delete r.marks[i].axis
  motion.compute(r)
  assert.equal(r.board[2].interpolated,true)
  assert.equal(r.board[13].axis,undefined)
})
test('unordered halfpipe ends tolerate reversed point order',()=>{
  const r=clip()
  r.pipe=true
  r.marks[10].axis=line(300)
  assert.ok(Math.abs(motion.compute(r).board[10].turn-120)<1e-7)
})
test('unknown speed withholds rate and flight seconds',()=>{
  const r=clip()
  r.replay=true
  motion.compute(r)
  assert.equal(r.air,null)
  assert.equal(r.peak,null)
  assert.equal(r.last,null)
})
test('private service uses presentation time and both contact hypotheses',()=>{
  const p=payload()
  assert.deepEqual(audit(p),{coverage:100,interpolated:0,final:72,earlier:72})
  p.samples[30][1]=1
  assert.equal(audit(p).final,null)
  assert.equal(audit(p).earlier,72)
})
test('malformed clocks, invalid axes and unverified rates fail closed',()=>{
  const p=payload()
  for(const data of [{...p,replay:true},{...p,touch:-1},{...p,lift:50},{...p,width:0}])assert.throws(()=>audit(data))
  p.samples[2][2]=Infinity
  assert.throws(()=>audit(p))
  p.samples[2]=p.samples[1]
  assert.throws(()=>audit(p))
})
const base='https://review.example'
test('private assets and service calls require a reviewer cookie',async()=>{
  const env={PUBLIC:['/index.html'],ASSETS:{fetch:()=>new Response('asset')}}
  for(const route of ['/clips/T-1.bin','/%63lips/M-2.bin','/api/pins','/api/check','/catalog.json/'])
    assert.equal((await worker.fetch(new Request(base+route),env)).status,403)
  const catalog=async()=>await (await worker.fetch(new Request(base+'/catalog.json'),env)).json()
  assert.deepEqual(await catalog(),{importsOnly:true})
  env.PUBLIC.push('/demo/sample.json')
  assert.deepEqual(await catalog(),{})
})
test('session exchange requires same origin and a valid code',async()=>{
  const code=crypto.randomUUID()
  const env={PUBLIC:[],ASSETS:{fetch:()=>new Response('asset')},
    REVIEW_HASH:Buffer.from(await crypto.subtle.digest('SHA-256',Buffer.from(code))).toString('hex')}
  async function unlock(origin,value){
    const body=JSON.stringify({code:value})
    return worker.fetch(new Request(base+'/api/unlock',{method:'POST',body,headers:{
      origin,'Content-Length':String(body.length),'Content-Type':'application/json'}}),env)
  }
  assert.equal((await unlock('https://other.example',code)).status,403)
  assert.equal((await unlock(base,'bad')).status,403)
  const cookie=(await unlock(base,code)).headers.get('Set-Cookie')
  assert.match(cookie,/Secure; HttpOnly/)
  const frame=c=>worker.fetch(new Request(base+'/clips/T-1.bin',{headers:{cookie:c}}),env)
  assert.equal((await frame(cookie)).status,200)
  assert.equal((await frame(cookie.replace('air=','air=0'))).status,403)
})
test('pin storage limits, deduplicates and expires, rejecting unknown clips',async()=>{
  const data=new Map()
  const storage={get:k=>data.get(k),put:(k,v)=>data.set(k,v),setAlarm:t=>data.set('alarm',t),deleteAll:()=>data.clear()}
  const room=new ReviewRoom({storage},{})
  const pin=sample=>room.fetch(new Request(base+'/api/pins',{method:'POST',body:JSON.stringify({sample,sync:'lift',rider:'T'})}))
  assert.equal((await pin(555)).status,422)
  for(let n=0;n<14;n++)await pin(n)
  const list=await (await pin(13)).json()
  assert.equal(list.length,12)
  assert.equal(list[1].sample,12)
  assert.ok(data.get('alarm')>Date.now())
  await room.alarm()
  assert.equal(data.size,0)
})
