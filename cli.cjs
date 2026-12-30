#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {parseInput,audit,exportCSV,exportJSON,MAX_BYTES}=require('./engine.js');
const credit='Original project by Aswan Alhamdani — AswanAlhamdani.com';
if(['--version','-v'].includes(process.argv[2])) {console.log(credit+'\n'+require('./package.json').version);process.exit(0)}
if(process.stdin.isTTY && !process.argv.includes('--help')) console.error(credit);
const usage=credit+'\n'+'Usage: node cli.cjs --demo [--json REPORT.json] [--csv ISSUES.csv] [--max-skew 24]\n   or: node cli.cjs --catalog products.jsonl [--shop shopify.csv --erp erp.csv] [--fitment fitment.csv] [--json REPORT.json] [--csv ISSUES.csv]';
function main(args){
  const opts={},allowed=new Set(['catalog','shop','erp','fitment','json','csv','max-skew']);
  for(let i=0;i<args.length;i++){
    if(args[i]==='--help'){console.log(usage);return 0}
    if(args[i]==='--demo'){opts.demo=true;continue}
    const name=args[i].replace(/^--/,'');
    if(!args[i].startsWith('--')||!allowed.has(name)||!args[i+1]||args[i+1].startsWith('--')||Object.hasOwn(opts,name))throw Error('Invalid or duplicate argument: '+args[i]);
    opts[name]=args[++i];
  }
  const map={catalog:'shopify-catalog.jsonl',shop:'shopify-inventory.csv',erp:'erp-inventory.csv',fitment:'fitment.csv'};
  if(opts.demo&&Object.keys(map).some(k=>opts[k]))throw Error('Use demo or custom files, not both.');
  if(opts.demo)for(const [k,v] of Object.entries(map))opts[k]=path.join(__dirname,'fixtures',v);
  if(!opts.catalog)throw Error('Catalog input required.\n'+usage);
  const input={},paths=[];
  for(const k of Object.keys(map))if(opts[k]){
    const source=path.resolve(opts[k]);paths.push(source);
    if(fs.statSync(source).size>MAX_BYTES)throw Error(k+' exceeds 10 MiB.');
    input[k]=parseInput(k,fs.readFileSync(source,'utf8'));
  }
  const outputs=['json','csv'].filter(k=>opts[k]).map(k=>path.resolve(opts[k]));
  if(new Set(outputs).size!==outputs.length||outputs.some(p=>paths.includes(p)))throw Error('Output paths must be distinct and cannot overwrite inputs.');
  // Refuse to overwrite any existing output file (including symlink aliases).
  for(const p of outputs)if(fs.existsSync(p))throw Error('Output already exists: '+p);
  const r=audit(input,{maxSkewHours:opts['max-skew']===undefined?24:Number(opts['max-skew'])});
  if(opts.json)fs.writeFileSync(opts.json,exportJSON(r),{flag:'wx'});
  if(opts.csv)fs.writeFileSync(opts.csv,exportCSV(r),{flag:'wx'});
  console.log(JSON.stringify({mode:opts.demo?'synthetic demo':'local import',gate:r.gate,checks:r.checks,stats:r.stats,notice:r.notice},null,2));
  return r.gate==='hold'?2:r.gate==='partial'?3:0;
}
try{process.exitCode=main(process.argv.slice(2))}catch(e){console.error(e.message);process.exitCode=1}
