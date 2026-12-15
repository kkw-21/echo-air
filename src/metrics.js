import {motion} from '../public/analysis.js'

const valid = Number.isFinite
const index = Number.isInteger
const round = x => valid(x) ? Math.round(x*10)/10 : null

// Refit the visible geometry independently of reviewed field rates and angles.
// Each sample is [presentation time, flags (break=1, cut=2), ...optional axis].
export function audit({samples, lift, touch, width, pipe, replay}) {
  if (!Array.isArray(samples) || samples.length > 7200 ||
      !index(lift) || !index(touch) || lift < 0 || lift >= touch || touch >= samples.length ||
      !index(width) || width < 1 || width > 32768 || typeof pipe !== 'boolean' || replay !== false)
    throw Error('Invalid flight')
  const times = []
  const marks = samples.map((s,i) => {
    if (!Array.isArray(s) || ![2,6].includes(s.length) ||
        !s.every(n => valid(n) && Math.abs(n) < 65536) ||
        s[0] < 0 || s[0] > 121 || (i && s[0] <= times[i-1]) || ![0,1,2,3].includes(s[1]))
      throw Error('Invalid landmark')
    times.push(s[0])
    return {axis:s.length === 6 ? s.slice(2) : null, break:!!(s[1]&1), cut:!!(s[1]&2)}
  })
  const r = motion.compute({times, marks, lift, touch, width, pipe})
  const flight = r.board.slice(lift,touch+1)
  function terminal(end) {
    const start=motion.nearest(r,times[end]-.2)
    const a=r.board[start], b=r.board[end]
    if(start<lift || !a?.axis || a.group!==b?.group || Math.abs(times[end]-times[start]-.2)>=.022) return null
    return b.unwrapped-a.unwrapped
  }
  return {
    coverage: Math.round(100*flight.filter(p=>p.axis).length/flight.length),
    interpolated: flight.filter(p=>p.interpolated).length,
    final:round(terminal(touch)), earlier:round(terminal(touch-1))
  }
}

export default {
  async fetch(request) {
    try {
      const riders=await request.json()
      if(!Array.isArray(riders) || riders.length<1 || riders.length>2) throw Error()
      return Response.json(riders.map(audit))
    } catch { return Response.json({error:'Check timestamps and takeoff / contact markers.'},{status:422}) }
  }
}
