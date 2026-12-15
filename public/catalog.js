// Reproducible public control. Both lines travel through 360 degrees in 2 s.
function calibration(key,sign){
  const marks=Array.from({length:91},(_,i)=>{
    const u=Math.max(0,Math.min(1,(i-15)/60))
    const a=2*Math.PI*u+sign*.6*Math.sin(2*Math.PI*u)
    const x=320,y=180,dx=95*Math.cos(a),dy=-95*Math.sin(a)
    return {id:String(i),axis:[x-dx,y-dy,x+dx,y+dy],anchor:true}
  })
  return {key,name:sign>0?'Blue · synthetic':'Red · synthetic',width:640,height:360,
    dt:1/30,lift:15,touch:75,marks,synthetic:true}
}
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
  }catch(err){
    message.textContent=err.message
    const link=document.createElement('a')
    link.href='./'
    link.textContent='Return to Echo Air'
    message.append(link)
    throw err
  }
  const [jump,pipe]=document.querySelectorAll('#pairSel optgroup')
  pipe.remove()
  jump.label='Calibration · synthetic'
  jump.children[0].textContent='Blue vs Red · demo'
  jump.children[1].textContent='Red vs Blue · demo'
  return {riders:{T:calibration('T',1),M:calibration('M',-1)}}
}
function diagram(r,i) {
  const c=document.createElement('canvas')
  c.width=640;c.height=360
  const g=c.getContext('2d')
  g.fillStyle='#0e1c2c';g.fillRect(0,0,640,360)
  g.translate(320,180)
  g.strokeStyle='#365066';g.lineWidth=2
  g.beginPath();g.arc(0,0,95,0,2*Math.PI);g.stroke()
  for(let n=0;n<60;n++){
    g.rotate(Math.PI/30)
    g.fillStyle=n%5?'#43627d':'#8eaac1'
    g.fillRect(-1,-124,2,n%5?5:13)
  }
  const [x,y,X,Y]=r.marks[i].axis
  g.lineCap='round';g.lineWidth=20;g.strokeStyle=r.key==='T'?'#518fee':'#ec5657'
  g.beginPath();g.moveTo(x-320,y-180);g.lineTo(X-320,Y-180);g.stroke()
  g.fillStyle='white';g.beginPath();g.arc(X-320,Y-180,6,0,2*Math.PI);g.fill()
  g.font='bold 14px monospace';g.fillText('SYNTHETIC   /   30 FPS',-95,150)
  return c.toDataURL()
}

// Up to ten compressed batches. A seek does not require downloading the full run.
const batches=new Map()
async function unpack(url){
  const res=await fetch(url)
  if(!res.ok)throw Error('Reopen the full review link.')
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
  if(!catalog.batch)return diagram(catalog.riders[k],+n)
  const url='/clips/'+k+'-'+Math.floor(n/catalog.batch)+'.bin'
  if(!batches.has(url)){
    const job=unpack(url)
    batches.set(url,job)
    job.catch(()=>{if(batches.get(url)===job)batches.delete(url)})
    if(batches.size>10)batches.delete(batches.keys().next().value)
  }
  const blob=(await batches.get(url))[n%catalog.batch]
  return new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(reader.result)
    reader.onerror=()=>reject(reader.error)
    reader.readAsDataURL(blob)
  })
}
