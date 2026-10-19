export function reserveBatch(cap,requests) {
  if(!Number.isFinite(cap)||cap<=0||!requests.length||new Set(requests.map(x=>x.id)).size!==requests.length||requests.some(x=>!x.id||!Number.isFinite(x.reserve)||x.reserve<=0)||requests.reduce((n,x)=>n+x.reserve,0)>cap+1e-9)throw Error('Invalid or over-budget comparison');
  return {cap,spent:0,requests:requests.map(x=>({...x,state:'reserved'}))};
}
export function dispatch(ledger,id) {
  const entry=ledger.requests.find(r=>r.id===id);
  const unresolved=ledger.requests.some(r=>['overrun','dispatching'].includes(r.state)||(r.state==='unknown'&&!ledger.recovery?.heldUnknownIds.includes(r.id)));
  if(!entry||entry.state!=='reserved'||unresolved||committed(ledger)>ledger.cap+1e-9)throw Error('Request already attempted or unresolved cost; no paid retry');
  entry.state='dispatching';
}
export function committed(ledger) {
  return ledger.spent+ledger.requests.filter(r=>['reserved','dispatching','unknown'].includes(r.state)).reduce((sum,r)=>sum+r.reserve,0);
}
// Deliberate operator recovery only. Old unknown requests remain unrepeatable and
// fully reserved; a replacement is a new, separately budgeted request identity.
export function reserveRecovery(ledger,requests,reason) {
  if(!reason?.trim()||ledger.requests.some(r=>['dispatching','overrun'].includes(r.state)))throw Error('Recovery needs an explicit reason and a settled process state');
  reserveBatch(ledger.cap,requests);
  if(requests.some(r=>ledger.requests.some(old=>old.id===r.id))||committed(ledger)+requests.reduce((sum,r)=>sum+r.reserve,0)>ledger.cap+1e-9)throw Error('Recovery exceeds cap or reuses an attempted identity');
  if(ledger.recovery)(ledger.recoveryHistory??=[]).push(ledger.recovery);
  ledger.recovery={reason,heldUnknownIds:ledger.requests.filter(r=>r.state==='unknown').map(r=>r.id)};
  ledger.requests.push(...requests.map(r=>({...r,state:'reserved'})));
}
export function settle(ledger,id,cost) {
  const entry=ledger.requests.find(r=>r.id===id);
  if(!entry||entry.state!=='dispatching')throw Error('Request not dispatched');
  if(!Number.isFinite(cost)||cost<0){entry.state='unknown';throw Error('Unknown provider cost; reservation retained and benchmark stopped');}
  entry.cost=cost;ledger.spent+=cost;
  entry.state=cost>entry.reserve+1e-9||ledger.spent>ledger.cap+1e-9?'overrun':'settled';
  if(entry.state==='overrun')throw Error('Provider exceeded its reservation; stop all remaining calls');
}
