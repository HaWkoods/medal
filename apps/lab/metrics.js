export function stats(values){
  if(!values.length)return null
  const sorted=values.slice().sort((a,b)=>a-b)
  const p=x=>+sorted[Math.ceil(x*sorted.length)-1].toFixed(3)
  return {samples:values.length,median:p(.5),p95:p(.95),max:p(1)}
}
