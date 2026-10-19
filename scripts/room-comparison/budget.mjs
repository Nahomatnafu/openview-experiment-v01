export function reserveBatch(cap,requests) {
  if(!Number.isFinite(cap)||cap<=0||!requests.length||new Set(requests.map(x=>x.id)).size!==requests.length||requests.some(x=>!x.id||!Number.isFinite(x.reserve)||x.reserve<=0)||requests.reduce((n,x)=>n+x.reserve,0)>cap+1e-9)throw Error('Invalid or over-budget comparison');
  return {cap,spent:0,requests:requests.map(x=>({...x,state:'reserved'}))};
}
export function dispatch(ledger,id) {
  const entry=ledger.requests.find(r=>r.id===id);
  if(!entry||entry.state!=='reserved'||ledger.requests.some(r=>['unknown','overrun','dispatching'].includes(r.state)))throw Error('Request already attempted or unresolved cost; no paid retry');
  entry.state='dispatching';
}
export function settle(ledger,id,cost) {
  const entry=ledger.requests.find(r=>r.id===id);
  if(!entry||entry.state!=='dispatching')throw Error('Request not dispatched');
  if(!Number.isFinite(cost)||cost<0){entry.state='unknown';throw Error('Unknown provider cost; reservation retained and benchmark stopped');}
  entry.cost=cost;ledger.spent+=cost;
  entry.state=cost>entry.reserve+1e-9||ledger.spent>ledger.cap+1e-9?'overrun':'settled';
  if(entry.state==='overrun')throw Error('Provider exceeded its reservation; stop all remaining calls');
}
