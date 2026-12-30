if(process.argv.includes('--help')||process.argv.includes('--version')){console.log('Original project by Aswan Alhamdani — AswanAlhamdani.com\nUsage: node tests/benchmark.cjs');process.exit(0)}
if(process.stdin.isTTY) console.error('Original project by Aswan Alhamdani — AswanAlhamdani.com');
'use strict';
const {performance}=require('node:perf_hooks');
const assert=require('node:assert/strict');
const {parseCatalog,audit}=require('../engine.js');
const N=10000, date='2026-12-28T12:00:00Z',gid=(kind,id)=>'gid://shopify/'+kind+'/'+id;
const lines=[],shop=[],erp=[],fitment=[];
for(let n=1;n<=N;n++){
 const sku='FIXTURE-'+n,loc=gid('Location',1),quantity=n%100;
 lines.push(JSON.stringify({id:gid('Product',n),title:'Fictional product '+n,handle:'fixture-'+n,status:'ACTIVE'}),JSON.stringify({id:gid('ProductVariant',n),__parentId:gid('Product',n),title:'Default',sku,price:'10.00',compareAtPrice:null,inventoryItem:{id:gid('InventoryItem',n),tracked:true}}));
 shop.push({inventory_item_id:gid('InventoryItem',n),location_id:loc,available:String(quantity),as_of:date});
 erp.push({sku,location_id:loc,available:String(quantity+(n%100===0?1:0)),as_of:date});
 fitment.push({sku,scope:'UNIVERSAL',year_from:'',year_to:'',make:'',model:'',engine:''});
}
const raw=lines.join('\n'),trials=[];
for(let i=0;i<6;i++){
 const start=performance.now(),catalog=parseCatalog(raw),parsed=performance.now();
 const report=audit({catalog,shop,erp,fitment}),end=performance.now();
 assert.equal(report.stats.variants,N);assert.equal(report.stats.drift,100);assert.equal(report.stats.matched,9900);assert.equal(report.stats.blockers,100);assert.equal(report.proposals.length,100);assert.equal(report.stats.fitCovered,N);
 if(i>0)trials.push({parseMs:+(parsed-start).toFixed(2),auditMs:+(end-parsed).toFixed(2),totalMs:+(end-start).toFixed(2)});
}
const median=k=>[...trials.map(t=>t[k])].sort((a,b)=>a-b)[2];
console.log(JSON.stringify({fixture:'synthetic 10,000-product / 10,000-variant, one inventory location',node:process.version,platform:process.platform,architecture:process.arch,rawJsonlBytes:Buffer.byteLength(raw),trials,medianMs:{parse:median('parseMs'),audit:median('auditMs'),total:median('totalMs')},expected:{drifts:100,matched:9900},scope:'Local parse + audit only; no network, real merchant data, UI rendering, or production SLA. First run excluded as warmup.'},null,2));
