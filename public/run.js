import {motion} from './analysis.js'
import {loadCatalog, imageSource} from './catalog.js'
const $=id=>document.getElementById(id)
const {clamp}=replayUI, {time,nearest,duration}=motion
const known=Number.isFinite
const num=(v,n=1,u='')=>known(v)?v.toFixed(n)+u:'—'
const signed=(v,n=1,u='')=>known(v)?(v<0?'−':v>0?'+':'')+num(Math.abs(v),n,u):'—'
const difference=(a,b)=>known(a)&&known(b)?a-b:null
const short=r=>r.local?r.name.slice(0,16):r.name.split(' ')[0]
const html=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const put=(id,v)=>{if($(id).textContent!==String(v))$(id).textContent=v}
const available=await loadCatalog()
const db=available.riders
const params=new URLSearchParams(location.search)
for(const [k,v] of new URLSearchParams(location.hash.slice(1)))params.set(k,v)
const opts={T:['T','M'],M:['M','T'],liu:['liu','ai'],ai:['ai','liu']}
let pair=[],lead,other,idx=0,sync='lift',overlaid=true,camera=0,shown=true,mix='cut'
let sections=[],seconds=[],indices=[],spans=[],liftSpans=[],playing=false,editing=0,target='',draft=null
let epoch=0,playId=0,stateTimer,frameReady=false,rendered=[],maps=[],ready=false
let otherFrame=null
let cache=new Map(),numPainted=0
const ui=replayUI.setup({
  tabs:[['rate','speed','Rate','plot'],['turn','turns','Rotation','plot'],['gap','gap','Gap','plot'],
    ['splits','course','Splits'],['frames','frames','Frames'],['coach','report','Coach'],['edit','adjust','Edit'],['data','data','Data']],
  select:id=>{
    if(!ready)return
    if(id!=='edit'){cancelPick();otherFrame=null}
    $('studio').classList.toggle('aligning',id==='edit')
    if(id==='coach'&&$('expand').classList.contains('up')&&!$('studio').classList.contains('analysisFocus')&&innerHeight>580)$('expand').click()
    if(id==='frames')framesPanel()
    draw(idx)
  },
  seek:i=>ready&&jump(i),redraw:()=>ready&&draw(idx)
})
function init(r){
  r.base={lift:r.lift,touch:r.touch,marks:structuredClone(r.marks)}
  r.history=[]
  motion.compute(r)
}
Object.values(db).forEach(init)
function indexAt(r,i){return r===lead?i:editing===1&&i===idx&&known(otherFrame)&&ui.active()==='edit'?otherFrame:indices[i]}
function at(r,i=idx){return r?.board[indexAt(r,i)]}
function eventIndex(r,n){
  if(!known(n))return -1
  if(r===lead)return n
  const i=indices.indexOf(n)
  return i>=0?i:nearest(lead,time(r,n)-origin(r)+origin(lead))
}
function origin(r){
  const a=pair.every(x=>known(x[sync]))?r[sync]:0
  return time(r,a)
}
function value(r,i,turn=false){
  const m=r&&at(r,i)
  if(turn)return r?.pipe&&known(m?.angle)?(m.angle+270)%180-90:m?.turn
  return m?.rate
}
function delta(i,turn=false){
  const diff=difference(value(lead,i,turn),value(other,i,turn))
  return turn&&lead.pipe&&known(diff)?(diff+270)%180-90:diff
}
function role(j){return j?'opponent':'you'}
function build(){
  seconds=lead.marks.map((_,i)=>time(lead,i)-origin(lead))
  indices=seconds.map(s=>other?nearest(other,s+origin(other)):-1)
  spans=motion.spans(seconds.map((_,i)=>delta(i)),seconds)
  // Coaching evidence always uses lift alignment for onset and each rider's
  // own contact for the terminal window, independent of the display anchor.
  liftSpans=!other||!duration(lead)||!duration(other)?[]:motion.spans(seconds.map((_,i)=>{
    const j=nearest(other,time(lead,i)-time(lead,lead.lift)+time(other,other.lift))
    return difference(lead.board[i]?.rate,other.board[j]?.rate)
  }),seconds)
  const end=seconds.length-1,l=lead.lift,b=lead.touch
  const step=t=>Math.round(t/lead.dt)
  sections=[['Approach',0]]
  if(known(l)){
    const pre=Math.max(0,l-Math.min(step(.42),Math.floor(l*.55)))
    sections=[['Approach',0],['Takeoff',pre],['Rotation',l]]
    if(known(b)){
      const land=b-Math.min(step(.3),Math.floor((b-l)*.35))
      sections.push(['Landing',land],['Runout',Math.min(end,b+1)])
    }
  }else sections=[['Full clip',0]]
  sections=sections.filter((s,j)=>s[1]<=(end)&&s[1]!==sections[j+1]?.[1])
  $('sections').replaceChildren()
  sections.forEach(([label,i],j)=>{
    const el=document.createElement('button')
    el.innerHTML=label+'<small>'+signed(seconds[i],2,' s')+'</small>'
    el.dataset.at=i
    el.onclick=()=>jump(i)
    $('sections').append(el)
  })
  $('seek').max=end
  $('startSync').disabled=!pair.every(r=>known(r.lift))
  $('endSync').disabled=!pair.every(r=>known(r.touch))
  $('overlayView').disabled=!other
  $('splitView').disabled=!other
  $('swap').hidden=!other
  $('studio').classList.toggle('merged',!!other&&overlaid)
  $('readings').classList.toggle('single',!other)
  $('tab-gap').hidden=!other
  $('tab-splits').hidden=!lead.stats
  $('tab-turn').lastChild.nodeValue=lead.pipe?'Tilt':'Rotation'
  $('pairSel').value=lead.local?'local':lead.key
  $('who').innerHTML='<b>'+contextTitle()+'</b>'+pair.map((r,j)=>'<span class="'+(j?'r':'t')+'">'+(j?'Opponent':'You')+' · '+html(r.name)+'</span>').join('')
  if($('tab-'+ui.active())?.hidden)ui.panel('rate')
  $('editing').replaceChildren(...pair.map((r,j)=>new Option((j?'Opponent · ':'You · ')+short(r),j)))
  $('editing').value=editing
  $('slowLabel').hidden=!lead.local
  if(lead.stats)splitsPanel()
  coachPanel()
  if(ui.active()==='frames')framesPanel()
  updateHelp()
}
function select(riders,position,panel){
  stop();cancelPick();pair=riders;[lead,other]=pair
  editing=0;ready=false;otherFrame=null
  if(!lead[sync]&&lead[sync]!==0)sync='lift'
  idx=clamp(position,0,lead.marks.length-1)
  build()
  ui.resetZoom()
  ui.panel(panel&&$('tab-'+panel)&&!$('tab-'+panel).hidden?panel:other?'gap':'rate')
  ready=true
  ui.resize()
  if(panel==='edit'||panel==='coach'||panel==='frames')ui.panel(panel)
  draw(idx)
}
function contextTitle(){
  return lead.synthetic?'Snowboard jump · 3D sample':lead.local?'Local video review':lead.pipe?'Aspen · Halfpipe hits':'Aspen S4 · Backside 720 · Run 1'
}
// Bound concurrent image reads on loopback as well as the hosted build.
// A seek takes priority over lookahead. The decoded frame cache is bounded too.
const waiting=new Map()
let activeReads=0
function pump(){
  while(activeReads<3&&waiting.size){
    const [key,task]=waiting.entries().next().value
    waiting.delete(key)
    activeReads++
    task().finally(()=>{activeReads--;pump()})
  }
}
async function imageSample(key){
  for(let i=0;i<2;i++){
    const im=new Image()
    im.src=await imageSource(available,key)
    try{await im.decode();return im}
    catch(err){
      if(i)throw err
      await new Promise(resolve=>setTimeout(resolve,120))
    }
  }
}
function request(r,i,ahead=false){
  if(!r.marks[i])return null
  if(r.local)return r.seek(i)
  const key=r.key+i
  if(!cache.has(key)){
    if(ahead&&waiting.size>10)return null
    const p=new Promise((resolve,reject)=>{
      waiting.set(key,()=>imageSample(key).then(resolve,reject))
    })
    cache.set(key,p)
    if(cache.size>36)cache.delete(cache.keys().next().value)
    p.catch(()=>{if(cache.get(key)===p)cache.delete(key)})
  }
  if(!ahead&&waiting.has(key)){
    const rest=Array.from(waiting.entries())
    waiting.clear()
    waiting.set(key,rest.find(([k])=>k===key)[1])
    for(const [k,task] of rest)waiting.set(k,task)
  }
  pump()
  return cache.get(key)
}
function prefetch(){
  if(lead.local)return
  for(let n=1;n<=(playing?7:2);n++)for(const r of pair)request(r,indexAt(r,idx+n),true)
}
function saveState(){
  clearTimeout(stateTimer)
  if(lead.local){if(location.hash||location.search)history.replaceState(null,'',location.protocol==='file:'?'#':location.pathname);return}
  stateTimer=setTimeout(()=>{
    const p=new URLSearchParams({view:overlaid?'overlay':'split',rider:lead.key,sample:idx,panel:ui.active(),sync,camera})
    if(params.get('import')==='1'&&location.protocol!=='file:')history.replaceState(null,'',location.pathname+'#'+p)
    else history.replaceState(null,'','#'+p)
  },120)
}
function draw(i){
  const targetIndex=clamp(Math.round(i),0,seconds.length-1)
  if(idx!==targetIndex){draft=null;otherFrame=null}
  idx=targetIndex
  if(!ready)return
  const stamp=++epoch
  frameReady=false
  $('seek').value=idx
  $('seek').setAttribute('aria-valuetext',signed(seconds[idx],3,' s'))
  Promise.all(pair.map(r=>request(r,indexAt(r,idx)))).then(pics=>{
    if(stamp!==epoch)return
    rendered=pics
    paint()
    metrics()
    plot()
    prefetch()
    saveState()
    numPainted++;frameReady=true
    $('loading').hidden=true
    window.paceReady=true
  }).catch(err=>{
    if(stamp!==epoch)return
    stop()
    $('loading').hidden=true
    warn('Frame unavailable · '+err.message)
    console.error(err)
  })
}
function stop(){playing=false;playId++;put('play','Play')}
function jump(i){stop();draw(i)}
function play(){
  if(playing)return stop()
  cancelPick()
  if(idx>=seconds.length-1)draw(0)
  const id=++playId
  playing=true
  put('play','Pause')
  let last=performance.now()
  function tick(t){
    if(id!==playId)return
    if(frameReady){
      if(idx===seconds.length-1)return stop()
      const rate=+$('speed').value
      const n=nearest(lead,Math.min(time(lead,seconds.length-1),time(lead,idx)+(t-last)*rate/1000))
      if(n>idx){
        const next=Math.min(idx+Math.max(1,Math.ceil(rate*2)),n)
        last=Math.max(t-80,last+(seconds[next]-seconds[idx])*1000/rate)
        draw(next)
      }
    }
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}
function warn(s){$('edgeNote').hidden=!s;put('edgeNote',s||'')}
const ink=j=>match.palette[j]
const pressed=id=>$(id).getAttribute('aria-pressed')==='true'
const press=(id,on)=>$(id).setAttribute('aria-pressed',!!on)
const layout=(x,y,w,h)=>({x,y,w,h})
function transform(r,box,center,scale){
  const s=scale||Math.min(box.w/r.width,box.h/r.height)
  const [a,b]=center||[r.width/2,r.height/2]
  return {s,x:box.x+box.w/2-a*s,y:box.y+box.h/2-b*s}
}
function marker(g,p,color,r=3){
  g.beginPath();g.arc(...p,r,0,2*Math.PI);g.fillStyle=color;g.fill()
  g.lineWidth=1;g.strokeStyle='#0a1725';g.stroke()
}
function line(g,a,b,col,width=2,dash=false){
  g.beginPath();g.moveTo(...a);g.lineTo(...b)
  g.setLineDash(dash?[5,4]:[])
  for(const [v,c] of [[width+2,'#0a172ba8'],[width,col]]){
    g.lineWidth=v;g.strokeStyle=c;g.stroke()
  }
  g.setLineDash([])
}
function annotate(g,j,tr,mini){
  const r=pair[j],i=indexAt(r,idx),p=r.marks[i],b=r.board[i]
  const xy=([x,y])=>[tr.x+x*tr.s,tr.y+y*tr.s]
  if(!shown||p.break)return
  const drawAxis=(a,c,dash)=>{
    if(!a)return
    const u=xy(a),v=xy(a.slice(2))
    line(g,u,v,c,mini?1.2:2.6,dash)
    if(!mini){marker(g,u,c,4);marker(g,v,'white',3)}
  }
  if(!mini&&p.rig&&pressed('rig')){
    let prev
    for(const name of ['helmet','shoulder_mid','hip','knee','boot']){
      const pt=p.rig[name]&&xy(p.rig[name])
      if(pt&&prev)line(g,prev,pt,'#e9f1ff',1.4,true)
      if(pt)marker(g,pt,'white',2.8)
      prev=pt
    }
  }
  if(pressed('boards'))drawAxis(b?.axis,ink(j),p.low||b?.interpolated)
  if(!mini&&pressed('rig'))drawAxis(r.shoulder[i]?.axis,'#82dbcb',r.shoulder[i]?.interpolated)
  if(draft&&editing===j&&target&&!mini)marker(g,xy(draft),'#ffce7e',5)
}
function paint(){
  const {g,w,h}=ui.canvas2d($('surface'))
  if(w<1||h<1)return
  const edit=ui.active()==='edit'
  const pad=edit?32:Math.min(h*.4,$('readings').offsetHeight+(h<285?28:54))
  const height=Math.max(50,h-pad)
  const both=!!other&&rendered.every(Boolean)
  const close=!edit&&camera!==1&&pair.every(r=>at(r)?.axis&&idx>=0&&duration(r)>0&&indexAt(r,idx)>=r.lift&&indexAt(r,idx)<=r.touch)
  const stack=both&&close&&overlaid
  const pip=close&&camera===0
  const narrow=w<620&&height>210
  const insetW=pip?Math.max(0,Math.min(w*(narrow?.37:stack?.239:.17),height*(narrow?.46:.57))):0
  const insetH=insetW*9/16
  const startY=pip&&narrow?44+insetH:0
  maps=[]
  function label(text,x,y,j){
    g.font='600 11px -apple-system,sans-serif'
    const width=g.measureText(text).width+14
    g.fillStyle='#07111fda';g.beginPath();g.roundRect(x,y,width,20,5);g.fill()
    g.fillStyle=j===null?'white':match.text[j]
    g.fillText(text,x+7,y+14)
  }
  function image(j,box,tr,mini=false){
    const pic=rendered[j],r=pair[j],sample=r.marks[indexAt(r,idx)]
    if(!mini)maps[j]={...tr,box}
    if(!pic||!sample){label('Outside clip',box.x+7,box.y+box.h/2,j);return}
    g.save()
    g.beginPath();g.rect(box.x,box.y,box.w,box.h);g.clip()
    if(stack&&!mini&&mix==='wipe'){
      const edge=box.x+box.w*(1-+$('mix').value/100)
      g.beginPath();g.rect(j?edge:box.x,box.y,j?box.x+box.w-edge:edge-box.x,box.h);g.clip()
    }
    let path
    if(!mini&&sample.paths&&close){
      path=new Path2D()
      const [x,y,width]=sample.rect
      for(const a of sample.paths){
        for(let i=0;i<a.length;i+=2){
          const u=tr.x+(x+a[i]*width/560)*tr.s,v=tr.y+(y+a[i+1]*width/560)*tr.s
          if(!i)path.moveTo(u,v);else path.lineTo(u,v)
        }
        path.closePath()
      }
    }
    const alpha=+$('mix').value/100
    if(stack&&!mini&&j&&mix!=='wipe'){
      g.globalAlpha=alpha
      if(path&&mix==='cut'&&alpha<1)g.clip(path)
    }
    g.drawImage(pic,tr.x,tr.y,r.width*tr.s,r.height*tr.s)
    if(stack&&path&&mix==='cut'){
      g.globalAlpha=(j?alpha:1-alpha)*.46
      g.fillStyle=ink(j);g.fill(path)
    }
    g.restore()
    if(stack&&!mini&&(j?alpha===0:alpha===1))return
    g.save();g.beginPath();g.rect(box.x,box.y,box.w,box.h);g.clip()
    if(shown&&path&&pressed('outlines')){
      g.strokeStyle=ink(j);g.lineWidth=1.8;g.stroke(path)
    }
    annotate(g,j,tr,mini)
    g.restore()
  }
  // Fit native frames without stretching. When overlaid, register a common pivot
  // (tail at lift, then midpoint) without rotating or time-warping either image.
  const cols=stack?1:pair.length
  const rows=narrow&&cols===2&&(!close||lead.stats&&!pip)&&height>260?2:1
  const top=edit?Math.min(50,height*.18):startY
  const views=pair.map((r,j)=>{
    const width=w*rows/cols
    const box=layout(stack||rows>1?0:j*width,top+(rows>1?j*(height-top)/2:0),width,(height-top)/rows)
    if(!close)return {box,tr:transform(r,box)}
    const f=r.marks[indexAt(r,idx)],a=at(r).axis
    const elapsed=Math.max(0,time(r,indexAt(r,idx))-time(r,r.lift))
    const blend=clamp(elapsed/.2,0,1),u=.5*blend*blend*(3-2*blend)
    const pivot=[a[0]+(a[2]-a[0])*u,a[1]+(a[3]-a[1])*u]
    const mid=f.rect?[f.rect[0]+f.rect[2]/2,f.rect[1]+f.rect[2]*.3125]:[(a[0]+a[2])/2,(a[1]+a[3])/2]
    const span=f.rect?f.rect[2]:Math.max(r.width*.22,Math.hypot(a[2]-a[0],a[3]-a[1])*2.5)
    const s=Math.min((box.h-(narrow?0:18))*.98/(span*.625),box.w*.94/span)
    return {box,pivot,mid,s:Math.max(.01,s)}
  })
  if(stack){
    if(lead.stats){
      const common=Math.min(...views.map(v=>v.s))
      views.forEach(v=>v.s=common)
    }
    const mean=axis=>views.reduce((a,v)=>a+(v.mid[axis]-v.pivot[axis])*v.s,0)/views.length
    const dx=mean(0),dy=mean(1)
    for(const v of views)v.mid=[v.pivot[0]+dx/v.s,v.pivot[1]+dy/v.s]
  }
  for(const [j,v] of views.entries()){
    const r=pair[j],tr=v.tr||transform(r,v.box,v.mid,v.s)
    image(j,v.box,tr)
    if(edit&&rendered[j]){
      const name=(j?'Opponent':'You')+' · F'+r.marks[indexAt(r,idx)].id
      label(name,v.box.x+6,v.box.y+3,j)
    }
  }
  if(!stack&&pair.length===2)line(g,rows>1?[0,top+(height-top)/2]:[w/2,top],rows>1?[w,top+(height-top)/2]:[w/2,height],'#e4f1ff48',1)
  if(pip&&height>135){
    for(const [j,r] of pair.entries()){
      const x=j?w-insetW-12:12,y=narrow?43:Math.min(59,Math.max(5,height-insetH-9))
      const box=layout(x,y,insetW,insetH)
      g.save();g.beginPath();g.roundRect(x,y,insetW,insetH,7);g.clip()
      g.fillStyle='#071220';g.fillRect(x,y,insetW,insetH)
      image(j,box,transform(r,box),true)
      g.restore()
      g.beginPath();g.roundRect(x,y,insetW,insetH,7);g.strokeStyle=ink(j);g.lineWidth=1.5;g.stroke()
      if(insetW>150)label('Course · '+short(r).slice(0,14),x+5,y+4,j)
    }
  }
  $('surface').dataset.view=edit?'edit':stack?'overlay':close?'detail':'course'
  $('surface').dataset.insets=pip&&height>135?pair.length:0
}
const splitNames=['Approach','Entry','Lip','Exit','Runout']
const splitFrames=(r,j)=>available.splits[j][r.key==='T'?'tess_frames':'momo_frames']
function metrics(){
  const section=sections.filter(([,i])=>i<=idx).at(-1)[0]
  for(const b of $('sections').children)b.setAttribute('aria-current',b.textContent.startsWith(section))
  const curr=[...$('sections').children].find(b=>b.getAttribute('aria-current')==='true')
  const next=curr.nextElementSibling
  const t=(idx-+curr.dataset.at)/Math.max(1,(next?+next.dataset.at:seconds.length-1)-+curr.dataset.at)
  $('progress').style.width=(curr.offsetLeft+t*curr.offsetWidth)+'px'
  press('startSync',sync==='lift');press('endSync',sync==='touch')
  press('splitView',!overlaid);press('overlayView',overlaid)
  put('camera',['Course + detail','Full course','Detail'][camera])
  const turn=ui.active()==='turn'
  const windowed=sync==='touch'&&!turn&&ui.active()!=='rate'&&pair.every(r=>r.last)&&seconds[idx]>=-.305&&seconds[idx]<=.02
  const visible=pair.some(r=>known(value(r,idx,turn)))
  const gate=section==='Approach'?0:section==='Runout'?4:section==='Takeoff'?1:-1
  const split=lead.stats&&!visible&&gate>=0
  const units=windowed||turn&&visible?'°':visible?'°/s':split?' fr':' s'
  const name=windowed?'Last 0.20 s':visible?(turn?(lead.pipe?'Tilt gap':'Turn gap'):'Rate gap'):split?splitNames[gate]+' split':'Airtime'
  const vals=pair.map((r,j)=>{
    const key=j?'R':'T',m=at(r),n=indexAt(r,idx)
    const val=windowed?r.last.deg:visible?value(r,idx,turn):split?splitFrames(r,gate):r.air
    const digit=windowed||turn&&visible?1:visible?0:split?2:3
    put('tag'+key,short(r))
    put('sp'+key,num(val,digit))
    $('sp'+key).nextElementSibling.textContent=known(val)?units:''
    const note=windowed?'to contact':visible?turn?num(m?.rate,0,'°/s'):lead.pipe?'2D tilt':num(m?.turn,1,'° turn'):split?num(val*2*r.dt*1000,1,' ms'):r.marks[n]?'F'+r.marks[n].id:'Out of view'
    put('ac'+key,note)
    return val
  })
  const gap=turn&&lead.pipe&&visible?delta(idx,true):difference(...vals)
  put('gapValue',other?(known(gap)?(split?signed(gap*lead.dt*2000,1,' ms'):signed(visible&&!turn&&!windowed?Math.round(vals[0])-Math.round(vals[1]):gap,visible&&!turn&&!windowed?0:visible||windowed?1:3,units)):'—'):section)
  put('gapName',other?name:visible?turn?'Board turn':'Board rate':known(lead.air)?'Airtime':'Playback')
  const samples=pair.map(r=>r.marks[indexAt(r,idx)])
  const missing=samples.some(f=>!f)
  warn(target?'Select '+(draft?'second':'first')+' endpoint':missing?'Outside comparison clip':
    samples.some(f=>f.cut)?'Broadcast cut':samples.some(f=>f.break)?'Trace interrupted':
    samples.some(f=>f.low)?'Low visibility':lead.replay||other?.replay?'Playback time only':split?'Timing estimate · no ranking':
    lead.pipe?'2D board tilt':!visible&&lead.local&&(!known(lead.lift)||!known(lead.touch)||idx>=lead.lift&&idx<=lead.touch)?'Mark the clip in Edit':'')
  if(ui.active()==='data')dataPanel()
  if(ui.active()==='edit')updateHelp()
  if(ui.active()==='frames')for(const b of $('strip').children){
    const current=+b.dataset.go===idx
    b.setAttribute('aria-current',current)
    if(current&&lead.stats&&sync==='touch'){
      const strip=$('strip')
      strip.scrollLeft=b.offsetLeft-strip.firstElementChild.offsetLeft-(strip.clientWidth-b.clientWidth)/2
    }
  }
}
function plot(){
  const s=seconds[idx]
  const label=(s<0?'−':'')+String(Math.floor(Math.abs(s)/60)).padStart(2,'0')+':'+num(Math.abs(s)%60,3).padStart(6,'0')
  const axis=ui.ruler(idx,seconds.length-1,(i,text)=>text?num(seconds[i],2):i-(lead[sync]??0),label)
  if($('panel-plot').hidden)return
  const {w,h,g}=ui.canvas2d($('graph'))
  if(w<20||h<20)return
  const {x,major}=axis,turn=ui.active()==='turn',gap=ui.active()==='gap'
  const curves=gap?[seconds.map((_,i)=>delta(i))]:pair.map(r=>seconds.map((_,i)=>value(r,i,turn)))
  const all=curves.flat().filter(known)
  const step=turn?(lead.pipe?90:180):200
  const low=Math.min(0,Math.floor(Math.min(...all)/step)*step)
  const high=Math.max(step,Math.ceil(Math.max(...all)/step)*step)
  const y=v=>h-21-(h-32)*(v-low)/(high-low)
  g.font='11px ui-monospace,Menlo,monospace';g.textAlign='center'
  for(let j=0;j<seconds.length;j++){
    if((j-(lead[sync]??0))%major||x(j)<0||x(j)>w)continue
    g.fillStyle='#98badd20';g.fillRect(x(j),0,1,h-19)
    g.fillStyle='#9fadc1';g.fillText(num(seconds[j],1,'s'),clamp(x(j),24,w-24),h-5)
  }
  if(duration(lead)>0){
    g.fillStyle='#8caed311';g.fillRect(x(lead.lift),0,x(lead.touch)-x(lead.lift),h-18)
    for(const [label,i] of [['Lift',lead.lift],['Contact',lead.touch]]){
      g.fillStyle='#adbad36a';g.fillRect(x(i),0,1,h-17)
      g.fillStyle='#d0dcec';g.fillText(label,x(i),12)
    }
  }
  if(gap)for(const a of spans){g.fillStyle='#ec55591c';g.fillRect(x(a.first),0,x(a.end)-x(a.first),h-17)}
  g.textAlign='left'
  for(let v=low;v<=high;v+=step*Math.max(1,Math.ceil((high-low)*19/step/Math.max(23,h-32)))){
    g.fillStyle=v===0?'#dae6f45c':'#abc6e121';g.fillRect(0,y(v),w,1)
    g.fillStyle='#c1ccdc';g.fillText(v+(turn?'°':'°/s'),6,y(v)+3)
  }
  g.fillStyle='#ffffff63';g.fillRect(w/2,0,1,h-14)
  curves.forEach((c,k)=>{
    const color=v=>ink(gap?Number(v<0):k)
    g.lineCap='round';g.lineWidth=2.5
    for(let j=1;j<c.length;j++){
      if(!known(c[j])||!known(c[j-1])||turn&&lead.pipe&&Math.abs(c[j]-c[j-1])>90||x(j)<0||x(j-1)>w)continue
      if(pair.some((r,n)=>(gap||k===n)&&at(r,j)?.group!==at(r,j-1)?.group))continue
      g.strokeStyle=color(c[j]);g.beginPath();g.moveTo(x(j-1),y(c[j-1]));g.lineTo(x(j),y(c[j]));g.stroke()
    }
    if(known(c[idx]))marker(g,[w/2,y(c[idx])],color(c[idx]),5)
  })
  const leadOut=$('gapLead'),v=curves[0][idx]
  leadOut.hidden=!gap&&all.length>0
  if(leadOut.hidden)return
  const cue=!all.length?(lead.local?'Mark takeoff, landing and board ends in Edit':'No shared trace'):
    !known(v)?(idx<lead.lift?'Rotation starts at takeoff':idx>lead.touch?'After contact':'No shared trace'):
    Math.abs(v)<.5?'Same projected rate':short(lead)+' turns '+num(Math.abs(v),0,'°/s')+(v<0?' slower':' faster')
  put('gapLead',cue)
  leadOut.style.setProperty('--lead',known(v)?ink(Number(v<0)):'#8596ae')
  leadOut.style.top=clamp(known(v)?y(v):h/2,16,Math.max(17,h-27))+'px'
}
function row(name,values){
  return '<tr><th>'+name+'</th>'+values.map((v,j)=>'<td data-role="'+role(j)+'">'+html(v)+'</td>').join('')+'</tr>'
}
function table(rows){
  return '<div class="wideTable"><table><thead>'+row('Measure',pair.map(short))+'</thead><tbody>'+rows.map(([k,fn])=>row(k,pair.map(fn))).join('')+'</tbody></table></div>'
}
const go=(i,label)=>i<0||!known(i)||i>=seconds.length?'':'<button data-go="'+i+'">'+html(label)+'</button>'
function dataPanel(){
  const status=r=>{
    const p=r.marks[indexAt(r,idx)]
    return !p?'Outside clip':p.break?'Trace interrupted':!at(r)?.axis?'No board trace':p.origin==='flow'?'Tracked · check':p.low?'Low visibility':p.anchor?'Marked':p.origin==='flow'?'Optical flow':'Interpolated'
  }
  $('panel-data').innerHTML='<div class="reading">'+table([
    ['Source sample',r=>r.marks[indexAt(r,idx)]?'F'+r.marks[indexAt(r,idx)].id:'—'],
    ['Evidence',status],['Board direction',r=>num(at(r)?.angle,1,'°')],
    ['Board rate',r=>num(at(r)?.rate,0,'°/s')],
    ['Board turn',r=>r.pipe?'Unordered tips':num(at(r)?.turn,1,'°')],
    ['Torso axis',r=>num(r.torso[indexAt(r,idx)]?.angle,1,'°')],
    ['Torso tilt rate',r=>num(r.torso[indexAt(r,idx)]?.rate,0,'°/s')],
    ['Shoulder direction',r=>num(r.shoulder[indexAt(r,idx)]?.angle,1,'°')],
    ['Shoulder rate',r=>num(r.shoulder[indexAt(r,idx)]?.rate,0,'°/s')],
    ['Time from lift',r=>known(r.lift)&&r.marks[indexAt(r,idx)]?signed(time(r,indexAt(r,idx))-time(r,r.lift),3,' s'):'—']
  ])+'<p>'+method()+'</p></div>'
}
function method(){
  if(lead.synthetic)return '3D sample. Each rider spins once in 1.40 s. The angle on screen also depends on the ramp, landing slope and camera angle.'
  return (lead.pipe?'Pipe tips are unordered. Read local tilt changes modulo 180°, never a spin count. The two hits differ in trick and view.':
    'Angles are 2D projections, counterclockwise positive. Board turn starts at lift. A projected angle cannot identify three-dimensional under-rotation.')+
    ' Rates use a local linear fit over ±0.10 s. Dashed axes mark limited visibility or interpolation. Body markers show only available observations.'+
    (lead.local?' Timings use MP4 presentation timestamps. Check point identity and normal speed before interpreting rates.':
    lead.pipe?' Optical flow is checked in both directions. Boundaries have about ±2 frames of uncertainty.':
    ' Each 29.97 fps broadcast frame has two fields, a and b. The board trace uses hand-reviewed anchors. The 720 label comes from the trick record. Estimates depend on camera angle and contact timing.')
}
function splitsPanel(){
  const [a,b]=pair
  const labels=['Shadow','Helmet','Tip to tail','Board center','Three gates']
  const rows=splitNames.map((s,i)=>{
    const v=splitFrames(a,i),u=splitFrames(b,i)
    return '<tr><th>'+go(a.gates[i],s)+' '+labels[i]+'</th><td data-role="you">'+num(v,2)+'</td><td data-role="opponent">'+num(u,2)+'</td><td>'+signed((v-u)*a.dt*2000,1,' ms')+'</td><td>'+(i===2?'—':signed(100*(u/v-1),1,'%'))+'</td></tr>'
  }).join('')
  $('panel-splits').innerHTML='<div class="reading"><div class="wideTable"><table><tr><th>Gate interval</th><th>'+short(a)+' · fr</th><th>'+short(b)+' · fr</th><th>Time gap</th><th>Est. pace</th></tr>'+rows+'</table></div><p>Original fixed references, independent of edited flight markers. The equal-distance estimates are too sensitive to gate placement to rank either rider. No GPS or local distance calibration.</p></div>'
}
function evidence(){
  // Include both endpoints of the terminal window on the native field clock.
  if(lead.stats&&sync==='touch'&&lead.last){
    const start=lead.last.at
    return Array.from({length:lead.touch-start+1},(_,i)=>{
      const n=start+i
      return [n===lead.touch?'Contact':n===start?'Final 0.20 s':'F'+lead.marks[n].id,n]
    })
  }
  const items=[['Start',0],['Takeoff',lead.lift]]
  if(spans.length)items.push(['Slower',spans[0].first],['Peak gap',spans[0].peak])
  if(lead.peak)items.push(['Peak rate',lead.peak.at])
  if(lead.last)items.push(['Final 0.20 s',lead.last.at])
  items.push(['Contact',lead.touch],['Runout',seconds.length-1])
  return items.filter(([,i])=>known(i))
}
function framesPanel(){
  $('strip').replaceChildren()
  for(const [label,n] of evidence()){
    const b=document.createElement('button')
    b.dataset.go=n
    if(!lead.local){
      const im=new Image();im.alt='';b.append(im)
      request(lead,n).then(pic=>{im.src=pic.src}).catch(()=>{im.alt='Frame unavailable'})
    }
    b.insertAdjacentHTML('beforeend','<span>'+label+'</span><small>'+signed(seconds[n],3,' s')+'</small>')
    $('strip').append(b)
  }
}
function assessment(){
  const notes=[]
  for(const r of pair){
    if(!duration(r))notes.push([0,short(r)+' · Confirm takeoff and landing in Edit.'])
    else if(r.replay)notes.push([eventIndex(r,r.lift),short(r)+' · Playback speed is unverified. Use the pictures and angles only.'])
    else if(!r.peak)notes.push([eventIndex(r,r.lift),short(r)+' · Mark the same board end first at short intervals to measure rate.'])
  }
  if(liftSpans.length&&other&&!lead.pipe&&pair.every(r=>!r.replay&&duration(r)>0)){
    const a=liftSpans[0]
    const start=time(lead,a.first)-time(lead,lead.lift)
    notes.push([a.first,short(lead)+' turns more slowly on screen from '+num(start,2)+' to '+num(start+seconds[a.end]-seconds[a.first],2)+' s after takeoff. Review the board as it passes vertical.','lift'])
  }
  if(other&&!lead.pipe&&lead.last&&other.last){
    const d=lead.last.deg-other.last.deg
    notes.push([lead.last.at,'In the last '+num(lead.last.sec,2)+' s before each landing, '+short(lead)+' shows '+num(Math.abs(d),1)+'° '+(d<0?'less':'more')+' projected turn. Check leg extension and the first ride-away frames.','touch'])
  }else if(lead.last){
    notes.push([lead.last.at,short(lead)+' shows '+num(lead.last.deg,1,'°')+' of projected '+(lead.pipe?'tilt change':'turn')+' in the final '+num(lead.last.sec,2,' s')+'. Check board alignment against the snow.'])
  }
  if(lead.pipe)notes.push([lead.touch,'Compare the board at wall re-entry. Different tricks and camera angles limit comparisons.'])
  if(lead.stats)notes.push([lead.gates[3],'The exit times are too close to rank. Review the first board movement above the lip before changing approach speed.'])
  if(!notes.length&&lead.peak)notes.push([lead.peak.at,'The largest visible board rate is '+num(lead.peak.value,0,'°/s')+'. Check the adjacent frames and mark contact again.'])
  if(pair.some(r=>duration(r)&&!known(r.board[r.touch]?.turn)))notes.push([lead.touch,'The trace is incomplete. Leave obscured points blank and review the neighboring frames.'])
  return notes
}
function measures(){
  const rows=[
    ['Rider',r=>r.name],['Airtime',r=>num(r.air,3,' s')],
    ['Takeoff → contact',r=>[r.lift,r.touch].map(i=>known(i)?'F'+r.marks[i].id:'—').join(' → ')],
    [lead.pipe?'Board tilt at contact':'Projected board turn',r=>num(r.pipe?r.board[r.touch]?.angle:r.board[r.touch]?.turn,1,'°')],
    ['First 0.10 s',r=>{
      if(r.replay||r.pipe||!(duration(r)>.1))return '—'
      const i=nearest(r,time(r,r.lift)+.1)
      return Math.abs(time(r,i)-time(r,r.lift)-.1)<.018?num(r.board[i]?.turn,1,'°'):'—'
    }],
    ['Peak board rate',r=>num(r.peak?.value,0,'°/s')],
    ['Last 0.20 s',r=>num(r.last?.deg,1,'°')],
    ['Jump height',()=> 'Uncalibrated']
  ]
  if(pair.some(r=>r.torso.some(m=>m.axis)))rows.push(
    ['Torso tilt at contact',r=>known(r.torso[r.touch]?.angle)?num(r.torso[r.touch].angle-90,1,'° from vertical'):'—'])
  if(lead.stats)rows.push(
    ['Torso rise · first 0.20 s',r=>r.dirty?'Original lift changed':num(100*r.stats.pace.rise/r.height,1,'% of frame')],
    ['Entry · helmet gates',r=>num(splitFrames(r,1),2,' frames')],
    ['Exit · board gates',r=>num(splitFrames(r,3),2,' frames')])
  if(pair.some(r=>r.shoulder.some(p=>p.axis)))rows.push(['Projected shoulder turn',r=>num(r.shoulder[r.touch]?.turn,1,'°')])
  return rows
}
function limits(){
  let s=method()
  if(lead.stats)s+=' Torso tilt follows the hip to shoulder midpoint at contact. Torso rise is the change in the shoulder–hip midpoint against the registered background, divided by image height. This short window does not measure peak height. Entry and exit use separate gates. No calibrated km/h.'
  if(lead.stats&&pair.every(r=>!r.dirty))s+=' Moving both contacts one field earlier changes the magnitude of the final turn difference from 28.1° to 21.1°. Momo’s tail is partly hidden.'
  if(lead.local)s+=' Local clips use browser-decoded frames. For interlaced video, check both fields in the original footage. No surveyed reference for jump height or speed. Confirm the timing of each file separately. Break the trace at cuts.'
  return s
}
function coachPanel(){
  const el=$('panel-coach')
  el.innerHTML='<div class="reading"><h1 class="paper">Echo Air <b> / </b> Coach report</h1><div class="top"><span class="eyebrow">'+contextTitle().toUpperCase()+' · COACH NOTES</span><div class="btns"><button id="downloadCoach">Save report</button><button id="printCoach">Print / PDF</button></div></div>'+
    assessment().map(([i,note,anchor])=>{
      const t=anchor&&known(i)?time(lead,i)-time(lead,lead[anchor]):seconds[i]
      const label=known(t)?signed(t,2,' s')+(anchor==='touch'?' · landing':anchor==='lift'?' · lift':''):'View'
      const link=go(i,label).replace('data-go','data-sync="'+(anchor||sync)+'" data-go')
      return '<p class="cue">'+link+'<span class="paper">F'+html(lead.marks[i]?.id||'—')+' · </span> '+html(note)+'</p>'
    }).join('')+
    table(measures())+'<h2 class="paper">Reading the evidence</h2><p>'+html(limits())+'</p></div>'
  $('downloadCoach').onclick=downloadReport
  $('printCoach').onclick=()=>{stop();window.print()}
}
function download(name,data,type){
  const url=URL.createObjectURL(new Blob([data],{type}))
  const a=document.createElement('a');a.download=name;a.href=url;a.click()
  setTimeout(()=>URL.revokeObjectURL(url),5000)
}
function downloadReport(){
  const notes=assessment().map(([i,note])=>(lead.marks[i]?'F'+lead.marks[i].id+'   ':'')+note)
  const lines=[contextTitle(),'Coaching review · projected motion',...pair.map((r,j)=>role(j)+'   '+r.name),'',...notes,'']
  for(const [name,fn] of measures())lines.push([name,...pair.map(fn)].join('   |   '))
  lines.push('',limits())
  download('Echo-Air-coach-report.txt',lines.join('\n')+'\n','text/plain')
}
function csv(){
  const lines=[['role','rider','source_frame','source_seconds','relative_to_lift_s','takeoff','contact','board_x1','board_y1','board_x2','board_y2','turn_deg','rate_deg_s','shoulder_x1','shoulder_y1','shoulder_x2','shoulder_y2','shoulder_turn_deg','shoulder_rate_deg_s','evidence','low_visibility','clock','width','height']]
  for(const [j,r] of pair.entries())r.marks.forEach((p,i)=>{
    const m=r.board[i],k=r.shoulder[i],axis=x=>x.axis?.map(v=>num(v,2))||['','','','']
    const origin=p.break?'gap':p.origin==='flow'?'flow':p.edited?'edited':p.anchor?'marked':m.axis?p.origin==='flow'?'flow':'interpolated':'unmarked'
    const val=v=>known(v)?num(v,4):''
    lines.push([role(j),r.name,p.id,num(time(r,i),6),known(r.lift)?num(time(r,i)-time(r,r.lift),6):'',i===r.lift,i===r.touch,...axis(m),r.pipe?'':val(m.turn),val(m.rate),...axis(k),val(k.turn),val(k.rate),origin,!!p.low,r.replay?'playback':'normal',r.width,r.height])
  })
  const escape=v=>{let s=String(v);if(typeof v==='string'&&/^[=+@\t\r]|^-(?![0-9])/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}
  download('Echo-Air-timeline.csv',lines.map(row=>row.map(escape).join(',')).join('\n')+'\n','text/csv')
}
function cancelPick(){
  target='';draft=null
  $('surface').classList.remove('picking')
  for(const id of ['board','shoulders'])press(id,false)
}
function updateHelp(){
  const r=pair[editing],i=indexAt(r,idx)
  if(!r)return
  $('track').hidden=!r.local
  $('track').disabled=!r.marks[i]?.axis||!!r.marks[i]?.break||i===r.marks.length-1
  $('independent').hidden=editing!==1||!r.local
  $('otherSeek').max=r.marks.length-1
  $('otherSeek').value=clamp(i,0,r.marks.length-1)
  put('otherTime',r.marks[i]?num(time(r,i),3,' s'):'Select a frame')
  $('slow').checked=!!r.replay
  put('bounds','Lift '+(known(r.lift)?'F'+r.marks[r.lift].id:'—')+' · Contact '+(known(r.touch)?'F'+r.marks[r.touch].id:'—'))
  $('undo').disabled=!r.history.length
  for(const id of ['board','shoulders','lift','touch','gap'])$(id).disabled=!r.marks[i]
  put('help',target?'Click the '+(draft?'second':'first')+' '+(target==='axis'?'board end':'shoulder')+' on '+short(r)+' · Esc cancels.':
    (r.marks[i]?short(r)+' · F'+r.marks[i].id+' · ':'Outside clip · ')+(!known(r.lift)?'Seek to the first airborne frame and select Set takeoff.':!known(r.touch)?'Select first board contact with snow.':'Step through the flight. Click Mark board to set both ends.'))
}
function edit(action){
  const r=pair[editing],i=indexAt(r,idx)
  if(!r||!r.marks[i]&&action!=='undo'&&action!=='restore'&&action!=='clock')return
  stop()
  if(action==='lift'&&known(r.touch)&&i>=r.touch||action==='touch'&&(!known(r.lift)||i<=r.lift)){
    put('help','Takeoff must come before contact. Choose a different frame.');return
  }
  if(action==='undo'){
    if(!r.history.length)return
    Object.assign(r,r.history.pop())
  }else{
    r.history.push({marks:structuredClone(r.marks),lift:r.lift,touch:r.touch,replay:r.replay,dirty:!!r.dirty})
    if(r.history.length>30)r.history.shift()
    if(action==='restore')Object.assign(r,structuredClone(r.base),{dirty:false})
    if(action?.tracked)for(const [n,axis] of action.tracked)Object.assign(r.marks[n],{axis,origin:'flow',low:true})
    if(action==='clock')r.replay=$('slow').checked
    if(action==='lift'||action==='touch')r[action]=i
    const p=r.marks[i]
    if(action==='gap')p.break=!p.break
    if(Array.isArray(action)){
      p[target]=action;p.break=false;p.edited=true
      if(target==='axis'){p.anchor=true;p.low=false;p.origin='manual'}
    }
    if(action!=='restore'&&action!=='clock')r.dirty=true
  }
  cancelPick()
  motion.compute(r)
  build();draw(idx)
}
$('otherSeek').oninput=e=>{stop();cancelPick();otherFrame=+e.target.value;draw(idx)}
$('editing').onchange=e=>{editing=+e.target.value;otherFrame=null;cancelPick();updateHelp();draw(idx)}
for(const id of ['lift','touch','undo','gap','restore'])$(id).onclick=()=>edit(id)
$('slow').onchange=()=>edit('clock')
for(const id of ['board','shoulders'])$(id).onclick=()=>{
  stop();cancelPick();target=id==='board'?'axis':'shoulders'
  shown=true;press('mark',true);press(id==='board'?'boards':'rig',true)
  press(id,true);$('surface').classList.add('picking');updateHelp();draw(idx)
}
for(const [id,d] of [['previousMark',-1],['nextMark',1]])$(id).onclick=()=>{
  const r=pair[editing]
  for(let i=indexAt(r,idx)+d;r.marks[i];i+=d){
    if(r.marks[i].anchor||r.marks[i].edited||i===r.lift||i===r.touch){
      const n=eventIndex(r,i);if(n>=0&&n<seconds.length){jump(n);return}
    }
  }
}
$('track').onclick=async()=>{
  if(!frameReady)return
  stop();cancelPick()
  const r=pair[editing],i=indexAt(r,idx),start=r.marks[i],stamp=epoch
  if(!r.local||!start?.axis||start.break)return
  const tracked=[]
  let a=trackBoard.gray(rendered[editing]),axis=start.axis
  $('track').disabled=true
  try{
    for(let j=i+1;j<=i+6&&j<r.marks.length;j++){
      if(r.marks[j].break||r.marks[j].axis||time(r,j)-time(r,i)>.201)break
      const video=await r.seek(j)
      if(epoch!==stamp||!video)return
      const b=trackBoard.gray(video)
      axis=trackBoard.step(a,b,axis)
      if(!axis)break
      tracked.push([j,axis]);a=b
    }
    if(!tracked.length){
      draw(idx)
      warn('No reliable match. Advance one frame and mark the board by hand.')
      return
    }
    const end=tracked.at(-1)[0]
    edit({tracked})
    if(editing===1){otherFrame=end;draw(idx)}else jump(end)
  }catch(e){warn(e.message)}
  finally{$('track').disabled=false}
}
$('surface').onclick=e=>{
  if(!target)return play()
  if(!frameReady)return
  const rect=$('surface').getBoundingClientRect(),p=maps[editing],r=pair[editing]
  const x=(e.clientX-rect.left-p.x)/p.s,y=(e.clientY-rect.top-p.y)/p.s
  if(x<0||x>r.width||y<0||y>r.height){put('help','Click inside the selected video.');return}
  if(!draft){draft=[x,y];updateHelp();paint();return}
  if(Math.hypot(draft[0]-x,draft[1]-y)<r.width*.006){put('help','Points too close. Choose the other end.');return}
  edit([...draft,x,y])
}
let local=[]
function openDialog(){
  stop();ui.dismiss();put('problem','')
  $('importer').showModal()
}
$('pairSel').onchange=e=>{
  const k=e.target.value
  if(k==='import'){$('pairSel').value=lead.local?'local':lead.key;openDialog();return}
  sync='lift'
  select(k==='local'?local:opts[k].map(c=>db[c]),0,k==='local'?'edit':'gap')
  e.target.blur()
}
$('add').onclick=$('browse').onclick=openDialog
$('cancel').onclick=()=>$('importer').close()
$('choose').onsubmit=async e=>{
  e.preventDefault()
  const next=[]
  $('load').disabled=true
  put('problem','Reading video timing…')
  try{
    for(const [key,id] of [['you','fileA'],['opponent','fileB']]){
      const file=$(id).files[0]
      if(!file)continue
      const r=await localVideo.open(file,key)
      r.replay=!$('real').checked
      next.push(r);init(r)
    }
    if(!$('importer').open){next.forEach(r=>r.close());return}
    $('importer').close()
    local.forEach(r=>r.close())
    local=next
    if(!document.querySelector('#localGroup [value=local]'))$('localGroup').prepend(new Option('My clips','local'))
    $('choose').reset()
    sync='lift';overlaid=false;camera=0
    select(local,0,'edit')
  }catch(err){next.forEach(r=>r.close());put('problem',err.message)}
  finally{$('load').disabled=false}
}
$('swap').onclick=()=>{
  ui.dismiss()
  if(!other)return
  const n=indices[idx]
  select([other,lead],clamp(n,0,other.marks.length-1),ui.active())
}
$('startSync').onclick=()=>{sync='lift';build();jump(lead.lift)}
$('endSync').onclick=()=>{sync='touch';build();jump(lead.last?.at??lead.touch)}
$('play').onclick=play
$('prev').onclick=()=>jump(idx-1)
$('next').onclick=()=>jump(idx+1)
$('seek').oninput=e=>jump(+e.target.value)
$('course').onclick=()=>{camera=(camera+1)%3;draw(idx)}
for(const id of ['splitView','overlayView'])$(id).onclick=()=>{
  overlaid=id==='overlayView';$('studio').classList.toggle('merged',overlaid)
  if(overlaid&&camera===1)camera=0
  if(ui.active()==='edit')ui.panel('rate')
  draw(idx)
}
for(const id of ['mark','boards','rig','outlines'])$(id).onclick=()=>{
  press(id,!pressed(id));shown=pressed('mark');draw(idx)
}
$('mix').oninput=()=>{put('mixValue',$('mix').value+'%');draw(idx)}
for(const b of document.querySelectorAll('[data-mix]'))b.onclick=()=>{
  mix=b.dataset.mix
  for(const c of document.querySelectorAll('[data-mix]'))c.setAttribute('aria-pressed',c===b)
  put('mixLabel',mix==='wipe'?'Wipe':'Rival opacity')
  draw(idx)
}
$('dock').addEventListener('click',e=>{
  const b=e.target.closest('[data-go]')
  if(!b)return
  if(b.dataset.sync&&sync!==b.dataset.sync){sync=b.dataset.sync;build()}
  if($('studio').classList.contains('analysisFocus'))$('focusData').click()
  jump(+b.dataset.go)
})
for(const [id,fn] of [['downloadData',csv],['save',downloadReport],['report',()=>ui.panel('coach')]])$(id).onclick=()=>{stop();ui.dismiss();fn()}
document.addEventListener('keydown',e=>{
  if(!ready||$('air').open||$('importer').open||e.target.matches('select,textarea,input:not(#seek)'))return
  if(e.key==='Escape'){cancelPick();updateHelp();draw(idx)}
  if(e.key===' '&&!e.target.matches('summary')){e.preventDefault();play()}
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault();jump(idx+(e.key==='ArrowRight'?1:-1)*(e.shiftKey&&lead.stats?2:1))
  }
})
function launch(){
  const k=db[params.get('rider')]&&Object.hasOwn(opts,params.get('rider'))?params.get('rider'):params.get('you')==='momo'?'M':'T'
  const r=db[k],phase=params.get('phase')
  sync=params.get('sync')==='touch'||(!params.has('sync')&&phase==='land')?'touch':'lift'
  camera=clamp(parseInt(params.get('camera')??(r.synthetic?'1':'0'))||0,0,2)
  overlaid=params.get('view')!=='split'&&!r.pipe&&!r.synthetic
  $('speed').value='0.5'
  let pos=r.lift
  // Keep shared links to the seven earlier diagnostic windows on their source samples.
  if(params.has('sample'))pos=parseInt(params.get('sample'))||0
  else if(r.stats&&(phase||params.has('field'))){
    const start={in:r.gates[0],pre:r.lift-(k==='T'?10:7),edge:r.lift-8,lip:r.lift-5,land:r.touch-18,out:r.gates[4],spin:r.lift}
    const n=params.has('field')?parseInt(params.get('field'))||0:phase==='land'?6:0
    pos=(start[phase]??r.lift)+n
  }
  select(opts[k].map(c=>db[c]),pos,params.get('panel'))
  if(params.get('import')==='1')openDialog()
}
launch()

// Replay lab: transport shortcuts stay local. Network actions are explicit.
const lab=$('air')
const reviewed=!!available.batch
const preview=$('preview'),watch=$('watch'),privateFilm=reviewed&&available.reviewDemo
preview.poster=privateFilm?'/review-poster.jpg':'./demo/poster.jpg'
preview.src=privateFilm?'/review-demo.mp4':'./demo/walkthrough.mp4'
if(privateFilm){
  $('getSample').hidden=true
  put('demoCaption','Tess Coady vs Momo Suzuki · Aspen 2026')
  // The previous HTML can briefly coexist with the new module during rollout.
  if($('chaptersFilm')){
    $('eventName').hidden=$('chaptersFilm').hidden=false
    put('reviewHint','2026 Aspen Snowboard Slopestyle · WORLD DIRTY · Challenge review only')
    put('landHint','Step through 13 broadcast fields. Dashed marks flag uncertain board tips.')
  }
  put('demoText','The same slopestyle jump, aligned at contact. Coady’s board turns 85.7 degrees on screen in the last 0.20 seconds, Suzuki’s 113.8. The gap falls from 28.1 to 21.1 degrees when both contacts move one field earlier.')
  put('runtime','0:24')
}
function showCover(){
  preview.controls=false
  watch.hidden=false
  put('watchLabel',preview.ended?'Replay demo':privateFilm?'Watch Aspen demo':'Watch demo')
}
function videoFailure(){
  showCover()
  $('videoIssue').hidden=false
  put('videoIssue','Video unavailable. Choose Play from takeoff to open the interactive replay.')
}
preview.onerror=videoFailure
showCover()
async function playDemo(at){
  if(!lab.open)return
  $('videoIssue').hidden=true
  try{
    if(preview.error)preview.load()
    if(at!==undefined||preview.ended)preview.currentTime=at??0
    preview.controls=true
    watch.hidden=true
    await preview.play()
    preview.focus()
  }catch{if(lab.open)videoFailure()}
}
watch.onclick=()=>playDemo()
const filmChapters=[...document.querySelectorAll('#chaptersFilm button')]
for(const button of filmChapters)button.onclick=()=>playDemo(+button.dataset.time)
preview.ontimeupdate=()=>{
  const current=filmChapters.filter(b=>+b.dataset.time<=preview.currentTime).at(-1)
  for(const b of filmChapters)b.setAttribute('aria-current',b===current?'time':'false')
}
preview.onended=showCover
lab.addEventListener('close',()=>{
  preview.pause()
  if(preview.readyState)preview.currentTime=0
  showCover()
})
async function api(path,payload,method=payload?'POST':'GET'){
  const res=await fetch('/api/'+path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
  if(!res.ok)throw Error(res.status===403?'Reopen your full review link.':'Service unavailable. Continue in Coach or try again.')
  return res.json()
}
function showPins(pins){
  const saved=$('saved')
  saved.replaceChildren()
  for(const p of pins){
    const b=document.createElement('button'),r=db[p.rider]
    b.textContent=short(r)+' · F'+r.marks[p.sample].id+' · '+(p.sync==='lift'?'takeoff':'landing')
    b.onclick=()=>route(p.rider,p.sync,p.sample)
    saved.append(b)
  }
  if(pins.length){
    const clear=document.createElement('button')
    clear.textContent='Clear pins'
    clear.onclick=()=>runAction(clear,async()=>showPins(await api('pins',undefined,'DELETE')))
    saved.append(clear)
  }
}
async function runAction(button,fn){
  button.disabled=true
  try {await fn()} catch(e){put('results',e.message)}
  finally{button.disabled=false}
}
function openLab(){
  stop()
  ui.dismiss()
  put('results','');put('cueText','')
  $('cloud').hidden=!reviewed
  $('pipeRoute').hidden=!reviewed
  $('howTo').open=false
  $('cue').hidden=$('pin').hidden=!!lead.local
  if(!reviewed){
    put('heading',lead.local?'Review your own clip':'See the spin before landing')
    put('intro',lead.local?'Set takeoff and landing in Edit. Mark the same end of the board first on every frame.':'Both riders spin once in 1.40 seconds. Which board turns more in the final 0.20 seconds?')
    $('clipRoute').querySelector('b').textContent='03'
  } else {
    put('heading',lead.local?'Check your own clip':lead.pipe?'How does the board meet the wall?':'How much turn is left at landing?')
    put('intro',lead.local?'Set takeoff and landing, then mark both board ends. Check landing compares two possible contact times.':
      lead.pipe?'These are different tricks. Follow the board line at re-entry and compare the frames on either side of contact.':
      'Coady and Suzuki differ by 28.1° on screen in the final 0.20 s. Use Check landing to see what changes one field earlier.')
    api('pins').then(showPins).catch(e=>put('results',e.message))
  }
  lab.showModal()
  watch.focus({preventScroll:true})
  lab.scrollTop=0
}
function route(key,anchor,sample,panel='frames'){
  lab.close()
  sync=anchor
  const landing=db[key].stats&&anchor==='touch'&&panel==='frames'
  overlaid=!landing&&!db[key].pipe&&!db[key].synthetic
  camera=db[key].synthetic?1:landing?2:0
  select(opts[key].map(c=>db[c]),sample,panel)
}
$('jumpRoute').onclick=()=>{
  $('speed').value='0.5'
  route('T','lift',db.T.lift,'rate')
  play()
}
$('landRoute').onclick=()=>route('T','touch',db.T.last?.at??db.T.touch,'frames')
$('pipeRoute').onclick=()=>route('liu','touch',db.liu.last?.at??db.liu.touch,'turn')
$('clipRoute').onclick=()=>{lab.close();openDialog()}
$('closeLab').onclick=()=>lab.close()
$('lab').onclick=openLab
$('pin').onclick=()=>runAction($('pin'),async()=>{
  showPins(await api('pins',{rider:lead.key,sample:idx,sync}))
})
$('cue').onclick=()=>runAction($('cue'),async()=>{
  put('cueText','Preparing a question…')
  try{
    const data=await api('cue',{topic:lead.pipe?'pipe':'jump'})
    put('cueText','AI review prompt · '+data.text)
  }catch{put('cueText','AI unavailable. Check the board against the snow on either side of contact.')}
})
$('check').onclick=()=>runAction($('check'),async()=>{
  if(pair.some(r=>r.replay||!duration(r)))return put('results','In Edit, confirm normal speed and mark takeoff and landing for each clip.')
  put('results','Recomputing the last 0.20 s…')
  const payload=pair.map(r=>({
    lift:r.lift,touch:r.touch,width:r.width,pipe:!!r.pipe,replay:!!r.replay,
    samples:r.marks.map((m,i)=>[time(r,i),(m.break?1:0)+(m.cut?2:0),...(m.axis||[])])
  }))
  const results=await api('check',payload)
  const lines=['Last 0.20 s  /  marked → one sample earlier']
  results.forEach((p,j)=>lines.push(short(pair[j])+'   '+num(p.final,1,'°')+' → '+num(p.earlier,1,'°')+'  ·  '+p.coverage+'% traced'))
  if(results.length===2&&!lead.pipe&&results.every(p=>known(p.final)&&known(p.earlier))){
    const gapAt=k=>num(Math.abs(results[0][k]-results[1][k]),1,'°')
    lines.push('Absolute gap   '+gapAt('final')+' → '+gapAt('earlier'))
  }
  lines.push('Refit from board coordinates. Coverage includes short interpolations. Rounded points may differ from Coach. A dash means insufficient evidence.')
  put('results',lines.join('\n'))
  $('results').scrollIntoView({block:'nearest'})
})
if(!params.has('sample')&&!params.has('rider')&&!$('importer').open)openLab()
