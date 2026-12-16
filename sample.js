// Only the two S4 excerpts, kept separate from the private, full-length catalog.
export function sampleCatalog(catalog){
  const riders={}
  for(const [key,liftId,contactId] of [['T','43781b','43836b'],['M','47926a','47981b']]){
    const {marks,lift,touch,width,height,name,dt}=catalog.riders[key]
    if(!Number.isFinite(dt)||touch!==(key==='T'?269:270)||lift!==159||marks[lift]?.id!==liftId||marks[touch]?.id!==contactId||
       Math.abs(dt-1001/60000)>1e-10||marks.length<288)throw Error('Unexpected Aspen S4 sequence')
    // 14 fields before takeoff, then the flight and a short ride-away.
    const start=145
    const fields=marks.slice(start,288).map(({id,rect,axis,rate,deg,anchor,low,cut})=>
      ({id,rect,axis,rate,deg,anchor,low,cut}))
    riders[key]={key,name,dt,width,height,lift:lift-start,touch:touch-start,marks:fields,s4:true}
  }
  return {riders,sampleBatch:13}
}
