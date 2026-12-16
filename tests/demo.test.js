import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {motion} from '../public/analysis.js'
import worker from '../src/worker.js'

const asset=path=>readFileSync(new URL('../public/demo/'+path,import.meta.url))
const {riders,sampleBatch}=JSON.parse(asset('sample.json'))
test('the sample covers every marked frame and reproduces the walkthrough',()=>{
  assert.equal(sampleBatch,17)
  for(const [key,run] of Object.entries(riders)){
    assert.equal(run.synthetic,true)
    assert.equal(run.marks.length,85)
    for(let i=0;i<5;i++){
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
    assert.equal(run.lift,21)
    assert.equal(run.touch,63)
    assert.equal(run.last.at,57)
  }
  assert.equal(riders.T.last.deg.toFixed(1),'37.8')
  assert.equal(riders.M.last.deg.toFixed(1),'8.1')
  assert.equal((riders.T.last.deg-riders.M.last.deg).toFixed(1),'29.6')
})
test('public MP4s support seeking when the asset origin ignores Range',async()=>{
  const paths=['/demo/blue.mp4','/demo/walkthrough.mp4']
  const env={PUBLIC:paths,ASSETS:{fetch:req=>new Response(asset(new URL(req.url).pathname.slice(6)))}}
  const get=(path,range)=>worker.fetch(new Request('https://example.org'+path,{headers:{Range:range}}),env)
  for(const path of paths){
    const data=asset(path.slice(6))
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
