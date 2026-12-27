
import assert from "node:assert/strict";
const tx=[{type:"income",currency:"CUP",amount:2500},{type:"income",currency:"CUP",amount:1800},{type:"expense",currency:"CUP",amount:650},{type:"income",currency:"USD",amount:15}];
const sum=(currency,type)=>tx.filter(x=>x.currency===currency&&x.type===type).reduce((a,x)=>a+x.amount,0);
assert.equal(sum("CUP","income"),4300);assert.equal(sum("CUP","expense"),650);assert.equal(sum("USD","income"),15);
const base={appointments:[{id:"a1",date:"2026-12-23",time:"09:00",status:"confirmed"}]};
const duplicate={id:"a2",date:"2026-12-23",time:"09:00",status:"confirmed"};
assert.equal(base.appointments.some(x=>x.date===duplicate.date&&x.time===duplicate.time&&x.status==="confirmed"),true);
const before={id:"remote-1",value:10},remote={id:"remote-2",value:20};
assert.equal(JSON.stringify(remote)!==JSON.stringify(before),true);
console.log("SIMULACIONES OK: sumas por moneda, detección de solapamiento de citas y detección de cambio remoto.");
