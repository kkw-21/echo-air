const replayUI = (()=>{
  const paths={
    reset: '<path d="M5 5v14M19 5l-11 7 11 7z"/>',
    prev: '<path d="M16 5l-8 7 8 7"/>',
    next: '<path d="M8 5l8 7-8 7"/>',
    split: '<path d="M3 4h18v16H3zM12 4v16"/>',
    overlay: '<path d="M2 8l10-5 10 5-10 5zM2 13l10 5 10-5M2 17l10 5 10-5"/>',
    more: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
    report: '<path d="M5 3h10l4 4v14H5zM14 3v5h5M8 12h8M8 16h6"/>',
    camera: '<path d="M4 6h10q2 0 2 2v8q0 2-2 2H4q-2 0-2-2V8q0-2 2-2ZM16 10l6-4v12l-6-4"/>',
    adjust: '<path d="M3 7h4m4 0h10M3 17h10m4 0h4M7 4h4v6H7zM13 14h4v6h-4z"/>',
    target: '<circle cx="12" cy="12" r="7"/><path d="M12 1v6M12 17v6M1 12h6M17 12h6"/>',
    full: '<path d="M3 9V3h6M15 3h6v6M3 15v6h6M15 21h6v-6"/>',
    out: '<path d="M5 12h14"/>',
    zoom: '<path d="M5 12h14M12 5v14"/>',
    expand: '<path d="m6 14 6-6 6 6"/>',
    focus: '<path d="M9 4H4v5m11-5h5v5M9 20H4v-5m11 5h5v-5M4 4l6 6m10-6-6 6M4 20l6-6m10 6-6-6"/>',
    speed: '<path d="M3 17a10 10 0 1 1 18 0M12 14l5-6M8 18h8"/>',
    gap: '<path d="M4 5v14M20 5v14M8 12h8m-6-3-3 3 3 3m4-6 3 3-3 3"/>',
    turns: '<path d="M5 20c0-6 14-3 14-10S5 10 5 4m-3 3 3-4 4 3"/>',
    course: '<path d="M2 17 9 5l4 7 3-5 6 10-11 4zM6 11l3 2 2-3"/>',
    frames: '<path d="M3 5h18v14H3zM7 5v14M17 5v14M3 10h4m10 0h4M3 14h4m10 0h4"/>',
    run: '<path d="M5 21V4c6-4 8 4 15 0v10c-7 4-10-4-15 0"/>',
    data: '<path d="M4 19v-6h3v6H4ZM11 19V5h3v14h-3ZM18 19V9h3v10h-3Z"/>',
  }

  const $=id=>document.getElementById(id)
  const svg=name=>`<svg aria-hidden="true" viewBox="0 0 24 24">${paths[name]}</svg>`
  const iconButton=(id,glyph,title)=>`<button id="${id}" aria-label="${title}" title="${title}">${svg(glyph)}</button>`
  const clamp=(v,l,h)=>Math.min(h,Math.max(l,v))
  function setup({tabs,select,seek,redraw}){
    const studio=$('studio'),dock=$('dock'),bar=$('resizer')
    const active=()=>dock.dataset.panel
    const layout=()=>{
      studio.style.setProperty('--menu-y',document.querySelector('header').offsetHeight+'px')
      studio.style.setProperty('--screen-y',$('screen').offsetTop+'px')
    }
    document.querySelectorAll('[data-icon]').forEach(el=>el.insertAdjacentHTML('afterbegin',svg(el.dataset.icon)))
    $('brand').innerHTML='<img src="us-ski-echo.png" alt="U.S. Ski &amp; Snowboard × Echo" width="1344" height="756">'
    $('transport').innerHTML=iconButton('toStart','reset','Back to start')+
      iconButton('prev','prev','Previous step (←)')+'<button id="play" title="Play / pause (Space)">Play</button>'+
      iconButton('next','next','Next step (→)')+
      '<select id="speed" aria-label="Playback speed">'+[.1,.25,.5,1,2].map(v=>`<option value="${v}">${v}×</option>`).join('')+'</select>'
    $('toStart').onclick=()=>seek(0)
    $('ruler').insertAdjacentHTML('afterbegin','<canvas id="ticks" aria-label="Drag the time ruler to seek"></canvas><output id="timecode"></output>')
    $('tabs').innerHTML=tabs.map(([id,icon,label,panel])=>
      `<button id="tab-${id}" role="tab" data-panel="${id}" aria-controls="panel-${panel||id}">${svg(icon)}${label}</button>`).join('')
    $('dockActions').innerHTML=`<div id="magnify">${iconButton('zoomOut','out','Zoom out')}${iconButton('zoomIn','zoom','Zoom in')}</div>`+
      iconButton('expand','expand','Expand analysis')+iconButton('focusData','focus','Full screen analysis')
    bar.tabIndex=0
    bar.title='Drag up or down · double-click to reset'
    bar.setAttribute('role','separator')
    bar.setAttribute('aria-label','Resize analysis panel')
    bar.setAttribute('aria-orientation','horizontal')
    let requested=0,focus=false,zoom=1,extent=1,current=0,scale=1
    function resize(){
      const available=studio.clientHeight-$('screen').offsetTop
      const regular=clamp(Math.round(innerHeight*.243),100,Math.max(100,available-175))
      const min=Math.min(regular,innerHeight<550?75:105)
      const max=Math.max(min,available-(innerHeight>550?222:155))
      const size=focus?available-45:clamp(requested||regular,min,max)
      const big=size>regular+5
      dock.style.height=size+'px'
      bar.setAttribute('aria-valuemin',min)
      bar.setAttribute('aria-valuemax',focus?size:max)
      bar.setAttribute('aria-valuenow',size)
      studio.classList.toggle('analysisFocus',focus)
      $('expand').classList.toggle('up',!big)
      $('expand').title=big?'Restore analysis':'Expand analysis'
      $('expand').setAttribute('aria-label',$('expand').title)
      $('focusData').setAttribute('aria-pressed',focus)
      layout()
      redraw()
    }
    function panel(id){
      const which=$('tab-'+id)
      if(!which||which.hidden)return
      dock.dataset.panel=id
      for(const b of $('tabs').children){
        b.setAttribute('aria-selected',b===which)
        b.tabIndex=b===which?0:-1
      }
      for(const el of dock.querySelectorAll(':scope > [role=tabpanel]')){
        el.hidden=el.id!==which.getAttribute('aria-controls')
        if(!el.hidden)el.setAttribute('aria-labelledby',which.id)
      }
      $('magnify').hidden=which.getAttribute('aria-controls')!=='panel-plot'
      const tabsEl=$('tabs')
      if(which.offsetLeft<tabsEl.scrollLeft||which.offsetLeft+which.offsetWidth>tabsEl.scrollLeft+tabsEl.clientWidth)
        tabsEl.scrollLeft=which.offsetLeft+(which.offsetWidth-tabsEl.clientWidth)/2
      select(id)
    }
    for(const b of $('tabs').children)b.onclick=()=>panel(b.dataset.panel)
    $('tabs').onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return
      e.preventDefault();e.stopPropagation()
      const a=Array.from($('tabs').children).filter(b=>!b.hidden)
      const b=a[e.key==='Home'?0:e.key==='End'?a.length-1:(a.indexOf(e.target)+(e.key==='ArrowRight'?1:-1)+a.length)%a.length]
      b.focus();b.click()
    }
    function setZoom(n){
      zoom=clamp(n,.55,Math.max(1.5,Math.min(10,extent/3)))
      redraw()
    }
    $('zoomIn').onclick=()=>setZoom(zoom*1.35)
    $('zoomOut').onclick=()=>setZoom(zoom/1.35)
    $('expand').onclick=()=>{
      requested=$('expand').classList.contains('up')?innerHeight*.47:0
      focus=false;resize()
    }
    $('focusData').onclick=()=>{focus=!focus;resize()}
    let dragY,dragHeight
    bar.onpointerdown=e=>{
      bar.setPointerCapture(e.pointerId);dragY=e.clientY;dragHeight=dock.offsetHeight
    }
    bar.onpointermove=e=>{
      if(!bar.hasPointerCapture(e.pointerId))return
      focus=false;requested=Math.max(1,dragHeight+dragY-e.clientY);resize()
    }
    bar.ondblclick=()=>{requested=0;focus=false;resize()}
    bar.onkeydown=e=>{
      if(!['ArrowUp','ArrowDown','Home'].includes(e.key))return
      e.preventDefault();focus=false;requested=e.key==='Home'?0:dock.offsetHeight+(e.key==='ArrowUp'?20:-20);resize()
    }
    const attachScrub=canvas=>{
      const move=e=>{
        const r=canvas.getBoundingClientRect()
        seek(Math.round(current+(e.clientX-r.left-r.width/2)/scale))
      }
      canvas.onpointerdown=e=>{
        current=+$('seek').value
        // Click an instant, or drag the centered ruler like the reference player.
        const anchor=e.clientX
        const original=current
        let dragging=false
        canvas.setPointerCapture(e.pointerId)
        canvas.onpointermove=ev=>{
          if(!canvas.hasPointerCapture(ev.pointerId)||Math.abs(ev.clientX-anchor)<2&&!dragging)return
          dragging=true
          seek(Math.round(original+(anchor-ev.clientX)/scale))
        }
        canvas.onpointerup=ev=>{if(!dragging)move(ev)}
      }
      canvas.onwheel=e=>{
        e.preventDefault()
        setZoom(zoom*Math.exp(-clamp(e.deltaY,-120,120)*.0025))
      }
    }
    attachScrub($('ticks'))
    if($('graph'))attachScrub($('graph'))
    const panels=[['more','options'],['adjust','overlayTools']].filter(([id])=>$(id))
    function dismiss(keep){
      for(const [id,name] of panels){
        const open=keep===id
        $(id).setAttribute('aria-expanded',open)
        $(name).hidden=!open
      }
    }
    for(const [id,name] of panels){
      $(id).setAttribute('aria-controls',name)
      $(id).onclick=()=>dismiss($(name).hidden?id:null)
    }
    dismiss()
    document.addEventListener('pointerdown',e=>{
      if(!panels.some(([id,name])=>$(id).contains(e.target)||$(name).contains(e.target)))dismiss()
    })
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape'){
        dismiss()
        if(focus){focus=false;resize()}
        studio.classList.remove('immersive')
      }
    })
    $('full').onclick=async()=>{
      if(document.fullscreenElement){await document.exitFullscreen();return}
      if(studio.classList.contains('immersive')){studio.classList.remove('immersive');resize();return}
      try{await studio.requestFullscreen()}catch{studio.classList.add('immersive');resize()}
    }
    window.addEventListener('resize',resize)
    const observer=new ResizeObserver(redraw)
    observer.observe($('screen'));observer.observe(dock)
    function ruler(i,end,timeAt,label,interval){
      const {g,w,h}=canvas2d($('ticks'))
      if(!w)return {x:()=>0,major:1}
      extent=end
      scale=w/Math.max(4,(end+1)*1.08/zoom)
      const step=Math.max(1,Math.ceil(74/scale))
      const major=interval||[1,2,3,6,12,15,30,60,90,120].find(n=>n>=step)||180
      const minor=Math.max(1,Math.ceil(major/10))
      const x=j=>w/2+(j-i)*scale
      $('timecode').textContent=label
      g.textAlign='center';g.font='11px ui-monospace,Menlo,monospace'
      for(let j=0;j<=end;j++){
        if(x(j)<0||x(j)>w)continue
        const v=timeAt(j),isMajor=v%major===0
        if(isMajor||v%minor===0){
          g.fillStyle=isMajor?'#9aaabf':'#536073'
          g.fillRect(Math.round(x(j)),h-(isMajor?16:6),1,isMajor?16:6)
        }
        if(isMajor&&Math.abs(x(j)-w/2)>62){
          g.fillStyle='#dfebfc';g.fillText(timeAt(j,true),clamp(x(j),24,w-24),h-23)
        }
      }
      return {x,major}
    }
    function canvas2d(el){
      const g=el.getContext('2d'),w=el.clientWidth,h=el.clientHeight,d=Math.min(2,devicePixelRatio||1)
      if(el.width!==Math.round(w*d)||el.height!==Math.round(h*d)){el.width=Math.round(w*d);el.height=Math.round(h*d)}
      g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,w,h)
      return {g,w,h,d}
    }
    resize()
    return {resize,active,panel,ruler,canvas2d,dismiss,resetZoom:()=>{zoom=1}}
  }
  // Single-rider pages use the same centered time ruler and canvas mapping.
  function trace(ui,{i,end,time,label,curves,lo,hi,step,units='°',band}){
    const {x,major}=ui.ruler(i,end,time,label)
    if($('panel-plot').hidden)return
    const {g,w,h}=ui.canvas2d($('graph')),base=h-22,y=n=>base-(n-lo)/(hi-lo)*(base-10)
    if(!w||!h)return
    g.textAlign='center';g.font='11px ui-monospace,Menlo,monospace'
    for(let j=0;j<=end;j++){
      if(x(j)<0||x(j)>w||time(j)%major)continue
      g.fillStyle='#839cb51c';g.fillRect(x(j),10,1,base-10)
      g.fillStyle='#bfcad8';g.fillText(time(j,true),clamp(x(j),24,w-24),h-6)
    }
    if(band){
      g.fillStyle='#ffffff0b'
      g.fillRect(x(band[0]),10,x(band[1])-x(band[0]),base-10)
    }
    g.textAlign='left'
    for(let v=lo;v<=hi;v+=step*Math.max(1,Math.ceil((hi-lo)/step*17/(base-10)))){
      g.fillStyle='#839cb530';g.fillRect(0,y(v),w,1)
      g.fillStyle='#c0ccdc';g.fillText(v+units,6,y(v)+3)
    }
    g.fillStyle='#e4e3e076';g.fillRect(w/2-.6,0,1.2,base+4)
    for(const {points,color,hiddenAt} of curves){
      g.lineWidth=2.4;g.strokeStyle=color;g.fillStyle=color;g.lineJoin='round'
      g.beginPath()
      points.forEach((v,j)=>{
        if(!Number.isFinite(v))return
        if(!Number.isFinite(points[j-1])||hiddenAt?.(j)&&j%2)g.moveTo(x(j),y(v))
        else g.lineTo(x(j),y(v))
      })
      g.stroke()
      if(Number.isFinite(points[i])){
        g.beginPath();g.arc(x(i),y(points[i]),5,0,Math.PI*2);g.fill()
      }
    }
  }
  return {setup,svg,clamp,trace}
})()
