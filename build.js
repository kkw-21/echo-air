import {sampleCatalog} from './sample.js'
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'

const out='.dist/site'
fs.rmSync('.dist',{recursive:true,force:true})
fs.mkdirSync(out,{recursive:true})
const files=fs.readdirSync('public').filter(f=>/^[\w-]+\.(js|html|css|svg)$/.test(f))
for (const name of files) fs.copyFileSync('public/'+name,out+'/'+name)
fs.copyFileSync('public/us-ski-echo.png',out+'/us-ski-echo.png')
files.push('us-ski-echo.png')
function pack(directory,key,count,batch,start=0){
  for(let i=0;i<count;i+=batch){
    const parts=[]
    for(let j=i;j<Math.min(i+batch,count);j++){
      const frame=fs.readFileSync(path.join(frames,key+(start+j)+'.webp'))
      const size=Buffer.alloc(4)
      size.writeUInt32LE(frame.length)
      parts.push(size,frame)
    }
    const name=directory+'/'+key+'-'+i/batch+(directory==='demo'?'.frames':'.bin')
    fs.writeFileSync(out+'/'+name,Buffer.concat(parts))
    if(directory==='demo')files.push(name)
  }
}
const {AIR_FRAMES:frames,AIR_CODE_FILE:secret,AIR_REVIEW_DEMO:movie,AIR_ASPEN_SAMPLE:sample}=process.env
if((movie||sample)&&(!frames||!secret))throw Error('Expected the reviewed Aspen pack.')
const vars={}
if(!frames && !secret)fs.copyFileSync('public/catalog.json',out+'/catalog.json')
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
    pack('clips',key,r.marks.length,batch)
  }
  // Only opt in with an explicitly prepared demonstration directory.
  if(sample){
    const demo=sampleCatalog(catalog)
    fs.mkdirSync(out+'/demo')
    fs.writeFileSync(out+'/demo/sample.json',JSON.stringify(demo))
    files.push('demo/sample.json')
    for(const key of ['T','M'])pack('demo',key,demo.riders[key].marks.length,demo.sampleBatch,145)
    for(const name of ['aspen.mp4','aspen.jpg']){
      fs.copyFileSync(path.join(sample,name),out+'/demo/'+name)
      files.push('demo/'+name)
    }
  }
  if(movie){
    fs.copyFileSync(path.join(movie,'review-demo.mp4'),out+'/review-demo.mp4')
    fs.copyFileSync(path.join(movie,'review-poster.jpg'),out+'/review-poster.jpg')
  }
  fs.writeFileSync(out+'/catalog.json',JSON.stringify({...catalog,batch,reviewDemo:!!movie}))
}
vars.PUBLIC=files.map(f=>'/'+f)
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
