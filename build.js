import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'

const out='.dist/site'
fs.rmSync('.dist',{recursive:true,force:true})
fs.mkdirSync(out,{recursive:true})
const files=fs.readdirSync('public').filter(f=>/^[\w-]+\.(js|html|css|svg)$/.test(f))
for (const name of files) fs.copyFileSync('public/'+name,out+'/'+name)
// Only these original, rendered samples may be served without review access.
const demos=['sample.json','walkthrough.mp4','poster.jpg','blue.mp4']
for(const rider of ['T','M'])for(let i=0;i<5;i++)demos.push(rider+'-'+i+'.frames')
fs.mkdirSync(out+'/demo')
for(const name of demos){
  const key='demo/'+name
  fs.copyFileSync('public/'+key,out+'/'+key)
  files.push(key)
}
const {AIR_FRAMES:frames,AIR_CODE_FILE:secret,AIR_REVIEW_DEMO:movie}=process.env
if(movie&&(!frames||!secret))throw Error('Private preview requires a reviewer pack.')
const vars={PUBLIC:files.map(f=>'/'+f)}
if(!frames && !secret)fs.writeFileSync(out+'/catalog.json','{}')
if(frames || secret) {
  if(!frames || !secret) throw Error('Set both AIR_FRAMES and AIR_CODE_FILE.')
  const code=fs.readFileSync(secret,'utf8').trim()
  if(!/^[a-zA-Z0-9_-]{43}$/.test(code)) throw Error('Expected a random 32-byte base64url key')
  vars.REVIEW_HASH=createHash('sha256').update(code).digest('hex')
  const raw=fs.readFileSync(path.join(frames,'manifest.js'),'utf8')
  const catalog=JSON.parse(raw.replace(/^window\.ASPEN\s*=\s*/,'').replace(/;?\s*$/,''))
  fs.mkdirSync(out+'/clips')
  const batch=18
  for(const [key,r] of Object.entries(catalog.riders)){
    if(!['T','M','ai','liu'].includes(key))throw Error('Unknown rider')
    for(let i=0;i<r.marks.length;i+=batch){
      const parts=[]
      for(let j=i;j<Math.min(i+batch,r.marks.length);j++){
        const frame=fs.readFileSync(path.join(frames,key+j+'.webp'))
        const size=Buffer.alloc(4)
        size.writeUInt32LE(frame.length)
        parts.push(size,frame)
      }
      fs.writeFileSync(out+'/clips/'+key+'-'+i/batch+'.bin',Buffer.concat(parts))
    }
  }
  if(movie){
    fs.copyFileSync(path.join(movie,'review-demo.mp4'),out+'/review-demo.mp4')
    fs.copyFileSync(path.join(movie,'review-poster.jpg'),out+'/review-poster.jpg')
  }
  fs.writeFileSync(out+'/catalog.json',JSON.stringify({...catalog,batch,reviewDemo:!!movie}))
}
fs.copyFileSync('src/worker.js','.dist/worker.js')
const config={
  name:'echo-air',main:'worker.js',compatibility_date:'2026-07-01',workers_dev:true,preview_urls:false,
  assets:{binding:'ASSETS',directory:'./site',run_worker_first:true},vars,
  services:[{binding:'METRICS',service:'echo-air-metrics'}],
  durable_objects:{bindings:[{name:'ROOM',class_name:'ReviewRoom'}]},
  migrations:[{tag:'v1',new_sqlite_classes:['ReviewRoom']}],
  ai:{binding:'AI'}
}
fs.writeFileSync('.dist/wrangler.json',JSON.stringify(config,null,2))
