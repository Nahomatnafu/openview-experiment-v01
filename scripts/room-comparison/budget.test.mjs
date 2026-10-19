import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reserveBatch,dispatch,settle} from './budget.mjs';
const requests=['openai-right','openai-left','gemini-right','gemini-left'].map(id=>({id,reserve:1.25}));
test('reserve all four calls and reconcile actual cost without authorizing additional calls',()=>{
 const b=reserveBatch(5,requests);dispatch(b,requests[0].id);settle(b,requests[0].id,.18);assert.equal(b.spent,.18);
 assert.throws(()=>dispatch(b,requests[0].id));assert.throws(()=>dispatch(b,'extra-call'));
 assert.equal(b.requests.filter(x=>x.state==='reserved').length,3);
});
test('unknown timeout, pending dispatch and overruns block every later paid request',()=>{
 for(const cost of [undefined,2]){const b=reserveBatch(5,requests);dispatch(b,requests[0].id);assert.throws(()=>dispatch(b,requests[1].id));assert.throws(()=>settle(b,requests[0].id,cost));assert.throws(()=>dispatch(b,requests[1].id));}
});
test('reject duplicates, negative reservations and over-budget preflight',()=>{
 assert.throws(()=>reserveBatch(4,requests));assert.throws(()=>reserveBatch(5,[requests[0],requests[0]]));assert.throws(()=>reserveBatch(5,[{id:'x',reserve:-1}]));
});
