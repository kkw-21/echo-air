import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {motion} from '../public/analysis.js'
import worker from '../src/worker.js'

import {sampleCatalog} from '../sample.js'

function sequence(lift,contact,touch){
  const marks=Array.from({length:419},(_,i)=>({id:String(i),extra:'private'}))
  marks[159].id=lift
  marks[touch].id=contact
  return {marks,lift:159,touch,dt:1001/60000,stats:{},gates:[]}
}
test('only the two reviewed S4 windows and required fields enter the sample',()=>{
  const catalog={riders:{T:sequence('43781b','43836b',269),M:sequence('47926a','47981b',270),liu:{},ai:{}}}
  const {riders,sampleBatch}=sampleCatalog(catalog)
  assert.equal(sampleBatch,13)
  assert.deepEqual(Object.keys(riders),['T','M'])
  for(const r of Object.values(riders)){
    assert.equal(r.marks.length,143)
    assert.equal(r.lift,14)
    assert.equal(r.marks[0].id,'145')
    assert.equal(r.marks.at(-1).id,'287')
    assert(!('stats' in r || 'gates' in r || 'extra' in r.marks[0]))
  }
  catalog.riders.M.marks[270].id='unverified'
  assert.throws(()=>sampleCatalog(catalog),/Unexpected Aspen/)
})
const asset=path=>readFileSync(new URL('../.dist/site/demo/'+path,import.meta.url))
if(process.env.AIR_ASPEN_SAMPLE)test('packaged sample has complete fields and matches the film',()=>{
  const {riders,sampleBatch}=JSON.parse(asset('sample.json'))
  for(const [key,run] of Object.entries(riders)){
    assert.equal(run.s4,true)
    assert.equal(run.marks.length,143)
    for(let i=0;i<11;i++){
      const data=asset(key+'-'+i+'.frames')
      let offset=0
      for(let n=0;n<sampleBatch;n++){
        const size=data.readUInt32LE(offset)
        assert.equal(data.toString('ascii',offset+12,offset+16),'WEBP')
        offset+=4+size
      }
      assert.equal(offset,data.length)
    }
    motion.compute(run)
    assert.equal(run.lift,14)
    assert.equal(run.touch-run.last.at,12)
  }
  assert.equal(riders.T.last.deg.toFixed(1),'85.7')
  assert.equal(riders.M.last.deg.toFixed(1),'113.8')
  assert.equal((riders.T.last.deg-riders.M.last.deg).toFixed(1),'-28.1')
})
test('public MP4 supports seeking when the asset origin ignores Range',async()=>{
  const paths=['/demo/aspen.mp4']
  const data=Buffer.alloc(128)
  data.write('ftyp',4)
  const env={PUBLIC:paths,ASSETS:{fetch:()=>new Response(data)}}
  const get=(path,range)=>worker.fetch(new Request('https://example.org'+path,{headers:{Range:range}}),env)
  for(const path of paths){
    const first=await get(path,'bytes=0-11')
    assert.equal(first.status,206)
    assert.equal(first.headers.get('Content-Range'),'bytes 0-11/'+data.length)
    assert.equal(Buffer.from(await first.arrayBuffer()).toString('ascii',4,8),'ftyp')
    const tail=await get(path,'bytes=-20')
    assert.deepEqual(Buffer.from(await tail.arrayBuffer()),data.subarray(-20))
    assert.equal((await get(path,'bytes='+data.length+'-')).status,416)
  }
  for(const path of ['/review-demo.mp4','/review-poster.jpg','/demo/unknown.mp4']){
    assert.equal((await get(path,'bytes=0-9')).status,403)
  }
})

test('review film, chapter seeks and poster stay private even after a successful view',async()=>{
  const origin='https://example.org'
  const code=crypto.randomUUID()
  const env={PUBLIC:[],REVIEW_HASH:Buffer.from(await crypto.subtle.digest('SHA-256',Buffer.from(code))).toString('hex'),
    ASSETS:{fetch:()=>new Response('0123456789')}}
  const body=JSON.stringify({code})
  const login=await worker.fetch(new Request(origin+'/api/unlock',{method:'POST',body,
    headers:{origin,'Content-Type':'application/json','Content-Length':String(body.length)}}),env)
  const cookie=login.headers.get('Set-Cookie').split(';')[0]
  for(const path of ['/review-demo.mp4','/review-poster.jpg']){
    const request=headers=>worker.fetch(new Request(origin+path,{headers}),env)
    const view=await request({cookie})
    assert.equal(view.status,200)
    assert.match(view.headers.get('Cache-Control'),/private, no-store/)
    if(path.endsWith('.mp4')){
      const seek=await request({cookie,Range:'bytes=4-7'})
      assert.equal(seek.status,206)
      assert.equal(await seek.text(),'4567')
      assert.match(seek.headers.get('Cache-Control'),/private, no-store/)
    }
    assert.equal((await request({Range:'bytes=0-1'})).status,403)
    assert.equal((await request({cookie:cookie+'x'})).status,403)
  }
})
