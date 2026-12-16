import {audit} from '../public/audit.js'
export {audit}

export default {
  async fetch(request) {
    try {
      const riders=await request.json()
      if(!Array.isArray(riders) || riders.length<1 || riders.length>2) throw Error()
      return Response.json(riders.map(audit))
    } catch { return Response.json({error:'Check timestamps and takeoff / contact markers.'},{status:422}) }
  }
}
