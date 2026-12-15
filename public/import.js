// Read the presentation times from a short, ordinary MP4/MOV. Decode with the
// browser at those sample times. No upload, external codec or assumed 30 fps.
const localVideo=(()=>{
  function timeline(buffer){
    const b=new DataView(buffer)
    const bad=()=>{throw Error('Use a continuous, non-fragmented MP4 with a video time table.')}
    const u=i=>b.getUint32(i)
    const u64=i=>Number(b.getBigUint64(i))
    const tag=i=>String.fromCharCode(...new Uint8Array(buffer,i,4))
    function boxes([start,end],name){
      const a=[]
      for(let i=start;i+8<=end;){
        let size=u(i),p=i+8
        if(size===1){size=u64(p);p+=8}
        if(!size)size=end-i
        if(size<p-i||size>end-i)bad()
        if(tag(i+4)===name)a.push([p,i+size])
        i+=size
      }
      return a
    }
    const get=(parent,name)=>boxes(parent,name)[0]||bad()
    const movie=get([0,b.byteLength],'moov')
    if(boxes(movie,'mvex').length)bad()
    const tracks=boxes(movie,'trak').filter(t=>tag(get(get(t,'mdia'),'hdlr')[0]+8)==='vide')
    if(tracks.length!==1)bad()
    const track=tracks[0],media=get(track,'mdia')
    const timescale=get(media,'mdhd')[0]
    const hz=u(timescale+(b.getUint8(timescale)?20:12))
    if(!hz)bad()
    const table=get(get(media,'minf'),'stbl')
    function entries(box){
      const [p,end]=box,n=u(p+4)
      if(n>7200||p+8+n*8>end)bad()
      const a=[]
      for(let i=p+8;i<p+8+n*8;i+=8){
        const run=u(i),value=b.getUint8(p)===1?b.getInt32(i+4):u(i+4)
        if(a.length+run>7200)throw Error('Choose a shorter segment (up to 7,200 frames).')
        for(let j=0;j<run;j++)a.push(value)
      }
      return a
    }
    const d=entries(get(table,'stts')),comp=boxes(table,'ctts')[0]
    const offsets=comp?entries(comp):d.map(()=>0)
    if(offsets.length!==d.length||d.length<2||d.some(x=>x<=0))bad()
    let pos=0
    const pts=d.map((x,i)=>{const t=pos+offsets[i];pos+=x;return t}).sort((a,b)=>a-b)
    const edit=boxes(track,'edts')[0]
    let start=pts[0]
    if(edit){
      const [p]=get(edit,'elst')
      if(u(p+4)!==1)throw Error('Trim the video to one continuous shot without audio offsets or edits.')
      start=b.getUint8(p)?Number(b.getBigInt64(p+16)):b.getInt32(p+12)
      if(start<0)bad()
    }
    const times=pts.filter(t=>t>=start).map(t=>(t-start)/hz)
    if(times.length<2||times.some((v,i)=>i&&v<=times[i-1])||times[0]>.05)bad()
    return times
  }
  function wait(el,event,action){
    return new Promise((resolve,reject)=>{
      const done=()=>{clearTimeout(timer);el.removeEventListener(event,ok);el.removeEventListener('error',fail)}
      const ok=()=>{done();resolve()}
      const fail=()=>{done();reject(Error('Cannot decode this video. Try a short H.264 MP4.'))}
      const timer=setTimeout(fail,10000)
      el.addEventListener(event,ok)
      el.addEventListener('error',fail)
      action()
    })
  }
  async function open(file,key){
    if(file.size>200*1024*1024)throw Error('Choose a short MP4 under 200 MiB.')
    let times
    try{times=timeline(await file.arrayBuffer())}catch(e){
      throw e instanceof RangeError?Error('Invalid video time table. Use a standard MP4.'):e
    }
    const video=document.createElement('video'),url=URL.createObjectURL(file)
    video.playsInline=true;video.muted=true;video.preload='auto'
    const close=()=>{video.removeAttribute('src');video.load();URL.revokeObjectURL(url)}
    try{
      await wait(video,'loadeddata',()=>video.src=url)
      if(!video.videoWidth||!isFinite(video.duration)||video.duration>120)throw Error('Choose a clip up to 2 minutes long.')
      times=times.filter(t=>t<video.duration)
      if(times.length<2||Math.abs(video.duration-times.at(-1))>.25)
        throw Error('Cannot match the video and presentation clocks. Trim or re-encode the clip.')
      let queue=Promise.resolve(),latest
      function seek(i){
        latest=i
        queue=queue.catch(()=>{}).then(async()=>{
          if(latest!==i)return
          const at=(times[i]+(times[i+1]??Math.min(video.duration,times[i]+times[i]-times[i-1])))/2
          if(Math.abs(video.currentTime-at)>.000001)
            await wait(video,'seeked',()=>video.currentTime=at)
          if(latest===i)return video
        })
        return queue
      }
      return {key,local:true,name:file.name.slice(0,72),width:video.videoWidth,height:video.videoHeight,
        times,marks:times.map((_,i)=>({id:String(i)})),lift:null,touch:null,dt:(times.at(-1)-times[0])/(times.length-1),
        seek,close,replay:false}
    }catch(e){close();throw e}
  }
  return {open,timeline}
})()

// Short-range proposals for user-marked board ends. Reject low texture, a
// competing match, excessive stretching or failure on the return trip.
const trackBoard=(()=>{
  function gray(v){
    const scale=Math.min(1,720/Math.max(v.videoWidth,v.videoHeight))
    const c=document.createElement('canvas')
    c.width=Math.round(v.videoWidth*scale);c.height=Math.round(v.videoHeight*scale)
    const g=c.getContext('2d',{willReadFrequently:true})
    g.drawImage(v,0,0,c.width,c.height)
    const a=g.getImageData(0,0,c.width,c.height).data,lum=new Uint8Array(c.width*c.height)
    for(let i=0;i<lum.length;i++)lum[i]=(a[i*4]+a[i*4+1]*2+a[i*4+2])>>2
    return {lum,w:c.width,h:c.height,scale}
  }
  function locate(a,b,x,y){
    const radius=6,d=24,w=a.w
    if(x<radius||y<radius||x>=w-radius||y>=a.h-radius)return
    const offsets=[]
    let lo=255,hi=0
    for(let j=-radius;j<=radius;j++)for(let i=-radius;i<=radius;i++){
      offsets.push(j*w+i)
      const val=a.lum[(y+j)*w+x+i];lo=Math.min(lo,val);hi=Math.max(hi,val)
    }
    if(hi-lo<35)return
    const src=y*w+x
    let best=Infinity,u,v
    const scores=[]
    for(let j=Math.max(radius,y-d);j<=Math.min(b.h-radius-1,y+d);j++){
      for(let i=Math.max(radius,x-d);i<=Math.min(w-radius-1,x+d);i++){
        let sum=0
        const dst=j*w+i
        for(const o of offsets)sum+=Math.abs(a.lum[src+o]-b.lum[dst+o])
        if(sum<best){best=sum;u=i;v=j}
        scores.push([sum,i,j])
      }
    }
    if(best/offsets.length>25||Math.abs(x-u)===d||Math.abs(y-v)===d)return
    if(scores.some(([s,i,j])=>s<best*1.13+60&&Math.hypot(i-u,j-v)>4))return
    return [u,v]
  }
  function step(a,b,axis){
    const out=[]
    for(const j of [0,2]){
      const x=Math.round(axis[j]*a.scale),y=Math.round(axis[j+1]*a.scale)
      const p=locate(a,b,x,y)
      if(!p)return
      const back=locate(b,a,...p)
      if(!back||Math.hypot(x-back[0],y-back[1])>1.6)return
      out.push(axis[j]+(p[0]-x)/a.scale,axis[j+1]+(p[1]-y)/a.scale)
    }
    const len=v=>Math.hypot(v[0]-v[2],v[1]-v[3])
    const ratio=len(out)/len(axis)
    if(ratio>.70&&ratio<1.32)return out
  }
  return {gray,step}
})()
