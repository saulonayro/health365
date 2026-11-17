export function compareWeeks(rows,food,from,to,summary) {
  const previousEnd=shiftDate(from,-1),previousStart=shiftDate(from,-7);
  function slice(start,end){
    const metrics=rows.filter(row=>row.data>=start&&row.data<=end),nutrition=food.filter(row=>row.data>=start&&row.data<=end);
    return {days:new Set(metrics.map(row=>row.data)).size,foodDays:new Set(nutrition.map(row=>row.data)).size,
      values:{...summary(metrics),food:summary(nutrition).food}};
  }
  const current=slice(from,to),previous=slice(previousStart,previousEnd);
  const changes={};
  for(const key of ['sleep','exercise','water','food']){
    const n=key==='food'?'foodDays':'days';
    changes[key]=current[n]&&previous[n]?Math.round((current.values[key]-previous.values[key])*10)/10:null;
  }
  return {current,previous,changes,from,to,previousStart,previousEnd};
}
export function shiftDate(date,days){const value=new Date(`${date}T12:00:00Z`);value.setUTCDate(value.getUTCDate()+days);return value.toISOString().slice(0,10);}
if(typeof window!=='undefined')window.Health365WeeklyComparison=Object.freeze({compareWeeks,shiftDate});
