export async function loadCatalog(){
  const token=new URLSearchParams(location.hash.slice(1)).get('review')
  const message=document.getElementById('loading')
  try {
    if(token!==null) {
      history.replaceState(null,'',location.pathname)
      const res=await fetch('/api/unlock',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:token})})
      if(!res.ok)throw Error('Review link unavailable. Open the complete link or continue with the public sample.')
    }
    const catalog=await (await fetch('./catalog.json',{cache:'no-store'})).json()
    if(catalog.riders)return catalog
    if(token!==null)throw Error('Allow first-party cookies, then reopen the full review link.')
    const demo=await fetch('./demo/sample.json')
    if(!demo.ok)throw Error('Could not load sample runs. Reload Echo Air.')
    const [jump,pipe]=document.querySelectorAll('#pairSel optgroup')
    pipe.remove()
    jump.label='Snowboard jump · 3D sample'
    jump.children[0].textContent='Blue vs Coral · sample'
    jump.children[1].textContent='Coral vs Blue · sample'
    return await demo.json()
  }catch(err){
    message.textContent=err.message
    const link=document.createElement('a')
    link.href='./'
    link.textContent='Return to Echo Air'
    message.append(link)
    throw err
  }
}

// Up to ten compressed batches. A seek does not require downloading the full run.
const batches=new Map()
async function unpack(url){
  const res=await fetch(url)
  if(!res.ok)throw Error(url.startsWith('/clips/')?'Reopen the full review link.':'Reload the sample to retry.')
  const buf=await res.arrayBuffer(),view=new DataView(buf),out=[]
  for(let pos=0;pos<buf.byteLength;){
    const size=view.getUint32(pos,true)
    pos+=4
    if(!size || pos+size>buf.byteLength)throw Error('Incomplete frame batch')
    out.push(new Blob([buf.slice(pos,pos+size)],{type:'image/webp'}))
    pos+=size
  }
  return out
}
export async function imageSource(catalog,key){
  const [,k,n]=key.match(/^([a-zA-Z]+)(\d+)$/)
  const size=catalog.batch||catalog.sampleBatch
  const file=k+'-'+Math.floor(n/size)
  const url=catalog.batch?'/clips/'+file+'.bin':'./demo/'+file+'.frames'
  if(!batches.has(url)){
    const job=unpack(url)
    batches.set(url,job)
    job.catch(()=>{if(batches.get(url)===job)batches.delete(url)})
    if(batches.size>10)batches.delete(batches.keys().next().value)
  }
  const blob=(await batches.get(url))[n%size]
  return new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(reader.result)
    reader.onerror=()=>reject(reader.error)
    reader.readAsDataURL(blob)
  })
}
