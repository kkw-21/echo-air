// Image coordinates only. Each rider keeps a native presentation clock.
// An interruption invalidates cumulative turn until the takeoff can be linked again.
const motion=(()=>{
  const known=Number.isFinite
  const time=(r,i)=>r.times?r.times[i]:i*r.dt
  const duration=r=>known(r.lift)&&known(r.touch)?time(r,r.touch)-time(r,r.lift):null
  const gap=(r,i,j)=>time(r,j)-time(r,i)
  function nearest(r,s){
    if(!r.times)return Math.round(s/r.dt)
    let lo=0,hi=r.times.length-1
    if(s<r.times[0]-1e-5||s>r.times[hi]+1e-5)return -1
    while(lo<hi){const m=(lo+hi)>>1;if(r.times[m]<s)lo=m+1;else hi=m}
    return lo&&s-r.times[lo-1]<r.times[lo]-s?lo-1:lo
  }
  function estimate(r,channel){
    const f=r.marks, out=f.map(()=>({})), period=r.pipe&&channel==='axis'?180:360
    let last=null
    const data=f.map(p=>p.break?null:channel==='torso'&&p.rig?.hip&&p.rig.shoulder_mid?[...p.rig.hip,...p.rig.shoulder_mid]:p[channel])
    for(let i=0;i<f.length;i++){
      if(f[i].break||f[i].cut)last=null
      if(!data[i])continue
      const theta=p=>Math.atan2(p[1]-p[3],p[2]-p[0])*180/Math.PI
      const diff=(a,b)=>(a-b+period*3.5)%period-period/2
      // Short gaps only. Never infer the number of turns between distant clicks.
      if(last!==null&&gap(r,last,i)<=.201&&Math.abs(diff(theta(data[i]),theta(data[last])))<period*.44){
        for(let j=last+1;j<i;j++){
          const u=gap(r,last,j)/gap(r,last,i)
          data[j]=data[last].map((v,n)=>v+(data[i][n]-v)*u)
          out[j].interpolated=true
        }
      }
      last=i
    }
    let group=0
    for(let i=0;i<f.length;i++){
      const m=out[i],v=data[i]
      if(!v||Math.hypot(v[0]-v[2],v[1]-v[3])<r.width*.006)continue
      m.axis=v
      m.angle=Math.atan2(v[1]-v[3],v[2]-v[0])*180/Math.PI
      const prev=out[i-1]
      let d=prev?.axis?(m.angle-prev.angle+period*3.5)%period-period/2:NaN
      if(!known(d)||Math.abs(d)>=period*.44||f[i].cut||gap(r,i-1,i)>.201){group++;d=0}
      m.group=group
      m.unwrapped=group===prev?.group?prev.unwrapped+d:m.angle
    }
    if(duration(r)>0){
      const start=out[r.lift]
      for(let i=r.lift;i<=r.touch;i++){
        const m=out[i]
        if(!m.axis)continue
        if(m.group===start.group)m.turn=m.unwrapped-start.unwrapped
        if(r.replay)continue
        // Least-squares slope over the visible portion of a ±100 ms window.
        let n=0,x=0,y=0,xx=0,xy=0
        for(let j=Math.max(i-40,r.lift);j<=Math.min(i+40,r.touch);j++){
          const t=gap(r,i,j)
          if(Math.abs(t)>.101||out[j].group!==m.group)continue
          const a=out[j].unwrapped
          n++; x+=t;y+=a;xx+=t*t;xy+=t*a
        }
        if(n>=3&&n*xx>x*x)m.rate=(n*xy-x*y)/(n*xx-x*x)
        // Retain the native, unrounded landmarks on the reviewed S4 path.
        if(channel==='axis'&&(r.stats||r.s4)&&!r.dirty){
          m.rate=f[i].rate
          m.turn=f[i].deg
        }
      }
    }
    return out
  }
  function compute(r){
    r.board=estimate(r,'axis')
    r.shoulder=estimate(r,'shoulders')
    r.torso=estimate(r,'torso')
    const full=duration(r)
    r.air=r.replay?null:full
    r.last=null
    if(full>.2&&!r.replay){
      const a=nearest(r,time(r,r.touch)-.2),b=r.touch
      const prev=r.board[a],end=r.board[b]
      if(prev?.axis&&prev.group===end?.group&&Math.abs(gap(r,a,b)-.2)<.022)
        r.last={at:a,deg:known(end.turn)&&known(prev.turn)?end.turn-prev.turn:end.unwrapped-prev.unwrapped,sec:gap(r,a,b)}
    }
    const peak=r.board.reduce((best,p,i)=>known(p.rate)&&(!best||Math.abs(p.rate)>Math.abs(best.value))?{at:i,value:p.rate}:best,null)
    r.peak=peak
    return r
  }
  function spans(delta,seconds){
    let first=null,peak
    const result=[]
    for(let i=0;i<=delta.length;i++){
      if(known(delta[i])&&delta[i]<0){
        if(first===null)first=peak=i
        if(delta[i]<delta[peak])peak=i
      }else if(first!==null){
        if(seconds[i-1]-seconds[first]>=.1)result.push({first,peak,end:i-1})
        first=null
      }
    }
    return result
  }
  return {time,duration,nearest,compute,spans}
})()
export {motion}
