const phoneHeaders=new Map([
  ["SW POR (SQR1 Exit)","SQR1 Exit"],
  ["CF-12wks (SQR2 Exit)","SQR2 Exit"],
  ["CF-8wks (SQR3 Exit)","SQR3 Exit"],
  ["Pre-RRR (SQR4 Exit)","SQR4 Exit"],
]);

// Lanes are in schedule order. An empty first group must not pull in another PD/region.
export function softwarePoints(lanes,milestones,category) {
  const lane=lanes.find(l=>l.domain==="SW" && !JSON.parse(l.style_json||"{}").independentCopy);
  if(!lane)return [];
  let stages=milestones.filter(m=>m.schedule_id===lane.schedule_id && m.timeline_id===lane.timeline_id)
    .sort((a,b)=>a.sort_order-b.sort_order);
  const phone=category==="Phone" || (!category && /^SW\s+Phone\b/i.test(lane.name));
  if(phone){
    // Locate the boundary before removing hidden or undated milestones.
    const later=stages.findIndex(m=>/^(?:wave[\s_-]*(?:[2-9]|\d{2,})|mr[\s_-]*\d+)/i.test(m.name.trim()));
    if(later>=0)stages=stages.slice(0,later);
    const last=stages.reduce((end,m,i)=>/^wave[\s_-]*1[\s_-]*(?:cf|le|ta)$/i.test(m.name.trim())?i+1:end,0);
    if(last)stages=stages.slice(0,last);
  }
  return stages.filter(m=>!m.hidden && !m.excluded && m.visible!==false && m.por_date?.trim())
    .map(m=>({key:m.standard_field_id||m.name,label:phone?(phoneHeaders.get(m.name.trim())??m.name):m.name,por:m.por_date,cwv:m.cwv_date}));
}
