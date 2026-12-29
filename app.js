(function(){
'use strict';
const A=window.CatalogAudit,$=id=>document.getElementById(id),fmt=n=>Number(n).toLocaleString('en-US');
const sourceMeta={
 catalog:{title:'Shopify catalog export',format:'JSONL',desc:'Products, variants, SKU, pricing, status and inventory identity.',file:'shopify-catalog.jsonl',accept:'.jsonl,.ndjson,.txt'},
 shop:{title:'Shopify inventory snapshot',format:'CSV',desc:'Available quantity by inventory item and Shopify location.',file:'shopify-inventory.csv',accept:'.csv,.txt'},
 erp:{title:'ERP inventory snapshot',format:'CSV',desc:'ERP SKU, mapped Shopify location, available quantity and timestamp.',file:'erp-inventory.csv',accept:'.csv,.txt'},
 fitment:{title:'Vehicle compatibility rules',format:'CSV',desc:'Explicit universal or year/make/model/engine compatibility.',file:'fitment.csv',accept:'.csv,.txt'}
};
const query=`# Run this read-only bulk query through your authorized Shopify Admin GraphQL client.
# Confirm the job COMPLETED successfully; download the full result (not partialDataUrl).
mutation {
  bulkOperationRunQuery(query: """
    {
      products {
        edges {
          node {
            id
            title
            handle
            status
            variants {
              edges {
                node {
                  id
                  title
                  sku
                  price
                  compareAtPrice
                  inventoryItem { id tracked }
                }
              }
            }
          }
        }
      }
    }
  """) {
    bulkOperation { id status }
    userErrors { field message }
  }
}
`;
let mode='demo',sources={},report=null,view='overview',page=0,proposalPage=0,generation=0,toastTimer;
let pending=0;
const pageSize=20;
function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=String(text);return e}
function replace(node,children){node.replaceChildren(...children)}
function setText(id,t){$(id).textContent=t}
function actionButton(text,fn,cls='textlink'){const b=el('button',cls,text);b.type='button';b.addEventListener('click',fn);return b}
function notice(text){setText('toast',text);$('toast').classList.remove('hidden');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.add('hidden'),3500)}
function download(filename,text,type){const url=URL.createObjectURL(new Blob([text],{type}));const a=el('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);notice('Prepared '+filename)}
function show(next){view=next;for(const name of ['overview','exceptions','proposals','sources'])$('view-'+name).classList.toggle('hidden',name!==next);
 for(const b of document.querySelectorAll('.navitem')){const active=b.dataset.view===next;b.classList.toggle('active',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')}
 setText('pageName',{overview:'Overview',exceptions:'Exceptions',proposals:'Inventory review',sources:'Data sources'}[next]);
 if(next==='exceptions')renderExceptions();if(next==='proposals')renderProposals();if(next==='sources')renderSources();
 window.scrollTo({top:0,behavior:'instant'});}
function sourceCount(k,data){return k==='catalog'?data.products.length+data.variants.length+data.unknown.length:data.length}
function resetFilters(){$('search').value='';$('severity').value='';$('domain').value='';page=0;proposalPage=0}
function updateMode(){const badge=$('modeBadge');badge.replaceChildren(el('i'),document.createTextNode(mode==='demo'?'Synthetic demo':'Local import'))}
function invalidate(){report=null;resetFilters();renderAll()}
function startCustom(next=true){generation++;pending=0;mode='custom';sources={};$('maxSkew').value='24';$('importError').textContent='';updateMode();invalidate();renderSources();if(next)show('sources')}
function loadDemo(){generation++;pending=0;mode='demo';sources={};for(const [kind,text] of Object.entries(window.DemoFiles))sources[kind]={name:sourceMeta[kind].file,data:A.parseInput(kind,text),sample:true};$('maxSkew').value='24';$('importError').textContent='';updateMode();runAudit(true);show('overview')}
async function chooseFile(kind,file){
 if(!file)return;
 if(mode==='demo')startCustom(false);
 const g=generation; const token=Symbol(kind);sources[kind]={name:file.name,pending:true,token};pending++;invalidate();renderSources();
 try{
   if(file.size>A.MAX_BYTES)throw Error('File exceeds the 10 MiB limit.');
   const text=await file.text();const data=A.parseInput(kind,text);
   if(g!==generation||sources[kind]?.token!==token)return;
   sources[kind]={name:file.name,data};notice('Loaded '+sourceMeta[kind].title+'. Run the audit to review.');
 }catch(e){if(g===generation&&sources[kind]?.token===token)sources[kind]={name:file.name,error:e.message}}
 finally{if(g===generation){pending=Math.max(0,pending-1);renderSources();renderAll()}}
}
function removeSource(kind){if(mode==='demo'){startCustom();return}delete sources[kind];invalidate();renderSources()}
function renderSources(){
 const cards=[];
 for(const [kind,meta] of Object.entries(sourceMeta)){
  const s=sources[kind],card=el('article','panel source'),top=el('div','source-top'),title=el('h2','',meta.title),badge=el('span','source-status'+(s?.data?' loaded':s?.error?' error':''),s?.pending?'Reading…':s?.error?'Invalid file':s?.data?'Loaded':'Not loaded');top.append(title,badge);card.append(top,el('p','',meta.desc));
  const label=el('label','filelabel',meta.format+' file');const input=el('input');input.type='file';input.accept=meta.accept;input.id='source-'+kind;label.htmlFor=input.id;label.append(input);input.addEventListener('change',()=>chooseFile(kind,input.files?.[0]));card.append(label);
  if(s?.data){card.append(el('p','',s.name+' · '+fmt(sourceCount(kind,s.data))+' records'+(s.sample?' · synthetic':'')))}
  if(s?.error)card.append(el('p','source-error',s.error));
  const row=el('div','source-actions');row.append(actionButton('Sample '+meta.format+' ↓',()=>download(meta.file,window.DemoFiles[kind],kind==='catalog'?'application/x-ndjson':'text/csv')));
  if(s)row.append(actionButton('Remove',()=>removeSource(kind)));
  card.append(row);cards.push(card);
 }
 replace($('sourceCards'),cards);
 $('runAudit').disabled=!sources.catalog?.data||pending>0||Object.values(sources).some(s=>s.error);
}
function runAudit(quiet=false){
 try{
  if(pending)throw Error('Wait for file imports to finish.');
  if(Object.values(sources).some(s=>s.error))throw Error('Remove or replace invalid files before running.');
  const input={};for(const [kind,s] of Object.entries(sources))if(s.data)input[kind]=s.data;
  const skew=$('maxSkew').value;if(skew.trim()==='')throw Error('Enter the allowed snapshot skew in hours.');
  report=A.audit(input,{maxSkewHours:Number(skew)});
  $('importError').textContent='';resetFilters();renderAll();if(!quiet){show('overview');notice('Audit complete. No source data or store settings were changed.')}
 }catch(e){report=null;setText('importError',e.message);renderAll();if(!quiet)show('sources')}
}
function metric(label,value,note,cls=''){const d=el('div','metric');d.append(el('label','',label),el('strong',cls,value),el('small','',note));return d}
function sortedIssues(){return report?[...report.issues].sort((a,b)=>Number(b.severity==='blocker')-Number(a.severity==='blocker')||a.id.localeCompare(b.id)):[]}
function drawOverview(){
 $('emptyOverview').classList.toggle('hidden',!!report);$('dashboard').classList.toggle('hidden',!report);
 if(!report)return;
 const {stats,gate,checks}=report;const gatePanel=$('gatePanel');gatePanel.className='gate'+(gate==='ready for review'?' ok':gate==='partial'?' partial':'');
 gatePanel.querySelector('.gateicon').textContent=gate==='ready for review'?'✓':gate==='partial'?'·':'!';
 setText('gateTitle',gate==='hold'?'Hold for review':gate==='partial'?'Partial audit — not release ready':'Ready for manual review');
 setText('gateDescription',gate==='hold'?fmt(stats.blockers)+' blocking findings require review. '+fmt(stats.warnings)+' advisory findings. No writes performed.':gate==='partial'?'Optional sources have not been fully checked. Missing evidence is not a pass.':'No blocking findings in supplied data. Review warnings, completeness and freshness before any release.');
 replace($('metrics'),[
 metric('Catalog variants',fmt(stats.variants),fmt(stats.products)+' product records'),
 metric('Catalog-valid variants',fmt(stats.catalogClean), 'No blocking catalog defects','good'),
 metric('Blocking findings',fmt(stats.blockers),fmt(stats.warnings)+' advisory findings','bad'),
 metric('Inventory proposals',checks.inventory==='checked'?fmt(stats.proposals):'—',checks.inventory==='checked'?'Review-only quantity targets':'Inventory not checked')
 ]);
 const domains=['Catalog','Inventory','Fitment'].map(name=>({name,b:report.issues.filter(i=>i.domain===name&&i.severity==='blocker').length,w:report.issues.filter(i=>i.domain===name&&i.severity==='warning').length}));
 const max=Math.max(1,...domains.map(d=>d.b+d.w));replace($('domainBars'),domains.map(d=>{const row=el('div','barrow'),bar=el('div','bartrack');const b=el('span','blocker'),w=el('span','warning');b.style.width=(100*d.b/max)+'%';w.style.width=(100*d.w/max)+'%';bar.append(b,w);bar.setAttribute('role','img');bar.setAttribute('aria-label',d.b+' blockers, '+d.w+' warnings');row.append(el('span','barlabel',d.name),bar,el('strong','',checks[d.name.toLowerCase()]==='not checked'?'—':d.b+d.w));return row}));
 setText('coverageNote','Catalog '+checks.catalog+' · Inventory '+checks.inventory+' · Fitment '+checks.fitment);
 const total=stats.matched+stats.drift,donut=$('reconDonut');donut.style.setProperty('--p',total?100*stats.matched/total+'%':'0%');donut.classList.toggle('none',!total);setText('reconTotal',checks.inventory==='checked'?fmt(total):'—');
 replace($('reconLegend'),[['#249a80','Matched',stats.matched],['#e8a548','Variance',stats.drift],['#82909d','Uncompared findings',stats.uncompared]].map(([color,label,num])=>{const d=el('div','reconrow'),dot=el('i');dot.style.background=color;d.append(dot,el('span','',label),el('strong','',checks.inventory==='checked'?fmt(num):'—'));return d}));
 $('reconLegend').title='Uncompared findings are diagnostic counts, not necessarily unique inventory pairs.';
 drawRows($('priorityRows'),sortedIssues().slice(0,5),'No exceptions in the supplied data.');
}
const severityLabel=s=>s==='blocker'?'Blocking':'Advisory';
function drawRows(tbody,issues,emptyText){
 if(!issues.length){const r=el('tr'),c=el('td','muted',emptyText);c.colSpan=5;r.append(c);replace(tbody,[r]);return}
 replace(tbody,issues.map(i=>{
  const r=el('tr'),name=el('td','',i.code.replaceAll('_',' ').toLowerCase().replace(/^./,c=>c.toUpperCase()));name.append(el('span','tiny',i.id));const entity=el('td','',i.sku||i.entity);
  if(i.sku&&i.entity!==i.sku)entity.append(el('span','tiny',i.entity));const sev=el('td');sev.append(el('span','chip '+i.severity,severityLabel(i.severity)));const details=el('td'),btn=actionButton('↗',()=>openDetail(i),'detail-btn');btn.setAttribute('aria-label','Inspect '+i.id+' '+i.code);details.append(btn);r.append(name,el('td','',i.domain),entity,sev,details);return r;
 }));
}
function renderExceptions(){
 const term=$('search').value.trim().toLowerCase(),domain=$('domain').value,severity=$('severity').value;
 const items=sortedIssues().filter(i=>(!domain||i.domain===domain)&&(!severity||i.severity===severity)&&(!term||[i.sku,i.code,i.entity,i.message,i.location,i.id].some(s=>String(s).toLowerCase().includes(term))));
 const pages=Math.max(1,Math.ceil(items.length/pageSize));page=Math.min(page,pages-1);
 setText('resultCount',report?fmt(items.length)+' of '+fmt(report.issues.length)+' exceptions':'Run an audit to populate the queue.');
 drawRows($('exceptionRows'),items.slice(page*pageSize,(page+1)*pageSize),report?'No exceptions match these filters.':'No audit results yet.');
 setText('pageLabel','Page '+(page+1)+' of '+pages);$('prevPage').disabled=page===0;$('nextPage').disabled=page>=pages-1;
}
function renderProposals(){
 const items=report?.proposals||[],pages=Math.max(1,Math.ceil(items.length/pageSize));proposalPage=Math.min(proposalPage,pages-1);const tbody=$('proposalRows');
 setText('proposalCount',report?.checks.inventory==='checked'?fmt(items.length)+' review-only proposals; '+fmt(report.stats.uncompared)+' uncompared findings.':'Import both inventory sources and run an audit.');
 const rows=items.slice(proposalPage*pageSize,(proposalPage+1)*pageSize).map(p=>{
  const r=el('tr'),sku=el('td','',p.sku);sku.append(el('span','tiny',p.locationId));const c=el('td');c.append(el('span','chip review','Review required'));const d=el('td'),b=actionButton('↗',()=>openDetail(report.issues.find(i=>i.id===p.exceptionId)),'detail-btn');b.setAttribute('aria-label','Inspect proposal for '+p.sku);d.append(b);r.append(sku,el('td','',fmt(p.expectedCurrent)),el('td','',fmt(p.proposedTarget)),el('td','delta '+(p.delta>0?'plus':'minus'),(p.delta>0?'+':'')+fmt(p.delta)),c,d);return r});
 if(!rows.length){const r=el('tr'),d=el('td','muted','No comparable variances to review.');d.colSpan=6;r.append(d);rows.push(r)}
 replace(tbody,rows);setText('proposalPageLabel','Page '+(proposalPage+1)+' of '+pages);$('prevProposal').disabled=proposalPage===0;$('nextProposal').disabled=proposalPage>=pages-1;
}
function openDetail(i){
 if(!i)return;
 $('detailSeverity').className='chip '+i.severity;setText('detailSeverity',severityLabel(i.severity));setText('detailTitle',i.code.replaceAll('_',' ').toLowerCase().replace(/^./,c=>c.toUpperCase()));setText('detailMessage',i.message);
 const fields=[['Exception',i.id],['Workstream',i.domain],['SKU',i.sku||'—'],['Entity',i.entity],['Location',i.location||'—'],...Object.entries(i.details).map(([k,v])=>[k.replace(/([A-Z])/g,' $1'),v])];
 replace($('detailFields'),fields.flatMap(([k,v])=>[el('dt','',k),el('dd','',String(v))]));setText('detailAction',i.action);$('detailDialog').showModal();$('closeDetail').focus();
}
function renderAll(){setText('navCount',report?fmt(report.issues.length):'—');for(const id of ['exportJSON','exportCSV','exportFromProposals'])$(id).disabled=!report;drawOverview();renderExceptions();renderProposals();if(view==='sources')renderSources()}
function doExport(kind){if(!report)return;download('catalogiq-'+mode+(kind==='json'?'-review-plan.json':'-exceptions.csv'),kind==='json'?A.exportJSON(report):A.exportCSV(report),kind==='json'?'application/json':'text/csv')}
for(const b of document.querySelectorAll('[data-view],[data-jump]'))b.addEventListener('click',()=>show(b.dataset.view||b.dataset.jump));
$('startCustom').addEventListener('click',()=>startCustom());$('loadDemo').addEventListener('click',loadDemo);
$('runAudit').addEventListener('click',()=>runAudit());$('maxSkew').addEventListener('input',()=>{invalidate();renderSources()});
$('exportJSON').addEventListener('click',()=>doExport('json'));$('exportFromProposals').addEventListener('click',()=>doExport('json'));$('exportCSV').addEventListener('click',()=>doExport('csv'));
$('downloadQuery').addEventListener('click',()=>download('shopify-catalog-bulk-query.graphql',query,'text/plain'));
for(const id of ['search','domain','severity'])$(id).addEventListener(id==='search'?'input':'change',()=>{page=0;renderExceptions()});
$('clearFilters').addEventListener('click',()=>{resetFilters();renderExceptions()});
$('prevPage').addEventListener('click',()=>{page--;renderExceptions()});$('nextPage').addEventListener('click',()=>{page++;renderExceptions()});
$('prevProposal').addEventListener('click',()=>{proposalPage--;renderProposals()});$('nextProposal').addEventListener('click',()=>{proposalPage++;renderProposals()});
$('closeDetail').addEventListener('click',()=>$('detailDialog').close());
loadDemo();
})();
