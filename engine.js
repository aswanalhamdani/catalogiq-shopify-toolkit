/* Local-first audit engine. No network, credentials, or mutation APIs. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object' && module.exports) module.exports=api;
  else root.CatalogAudit=api;
})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  const LIMIT=50000, MAX_BYTES=10*1024*1024;
  const FIELDS={
    shop:['inventory_item_id','location_id','available','as_of'],
    erp:['sku','location_id','available','as_of'],
    fitment:['sku','scope','year_from','year_to','make','model','engine']
  };
  const trim=x=>typeof x==='string'?x.trim():'';
  const skuKey=x=>trim(x).toUpperCase();
  const gid=(x,kind)=>typeof x==='string'&&new RegExp('^gid://shopify/'+kind+'/[0-9]+$').test(x);
  const integer=x=>/^-?\d+$/.test(trim(x))&&Number.isSafeInteger(Number(x))?Number(x):null;
  const cents=x=>typeof x==='string'&&/^\d+(?:\.\d{1,2})?$/.test(x)&&Number.isSafeInteger(Math.round(Number(x)*100))?Math.round(Number(x)*100):null;
  const asOf=x=>/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(trim(x))&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,19)===x.slice(0,19)?Date.parse(x):null;
  function checkSize(s){if(typeof s!=='string'||s.length>MAX_BYTES)throw Error('Input must be text, up to 10 MiB.');return s.replace(/^\uFEFF/,'')}
  function parseCSV(text, required=[]){
    const s=checkSize(text), rows=[];let row=[],cell='',quoted=false,closed=false;
    const addCell=()=>{row.push(cell);cell='';closed=false};
    const addRow=()=>{addCell();if(row.some(v=>v!==''))rows.push(row);row=[];if(rows.length>LIMIT+1)throw Error('CSV exceeds 50,000 data rows.')};
    for(let i=0;i<s.length;i++){
      const c=s[i];
      if(quoted){if(c==='"'){if(s[i+1]==='"'){cell+='"';i++}else{quoted=false;closed=true}}else cell+=c;continue}
      if(closed&&c!==','&&c!=='\r'&&c!=='\n')throw Error('Unexpected text after closing CSV quote.');
      if(c==='"'){if(cell!=='')throw Error('Unexpected CSV quote.');quoted=true}
      else if(c===',')addCell();
      else if(c==='\r'||c==='\n'){if(c==='\r'&&s[i+1]==='\n')i++;addRow()}
      else cell+=c;
    }
    if(quoted)throw Error('Unterminated CSV quote.');
    if(row.length||cell||closed)addRow();
    if(!rows.length)throw Error('CSV is empty.');
    const headers=rows.shift().map(x=>x.trim());
    if(headers.some(x=>!x)||new Set(headers).size!==headers.length)throw Error('CSV headers must be nonempty and unique.');
    const missing=required.filter(h=>!headers.includes(h));
    if(missing.length)throw Error('Missing required CSV columns: '+missing.join(', '));
    return rows.map((r,i)=>{
      if(r.length!==headers.length)throw Error('Wrong column count at CSV data row '+(i+1)+'.');
      return Object.fromEntries(headers.map((h,j)=>[h,r[j]]));
    });
  }
  function parseCatalog(text){
    const s=checkSize(text),products=[],variants=[],unknown=[];
    const lines=s.split(/\r?\n/);
    if(lines.length>LIMIT+1)throw Error('JSONL exceeds 50,000 lines.');
    for(let i=0;i<lines.length;i++){
      if(!lines[i].trim())continue;
      let row;try{row=JSON.parse(lines[i])}catch(e){throw Error('Invalid JSONL at line '+(i+1)+'.')}
      if(!row||typeof row!=='object'||Array.isArray(row))throw Error('Expected an object at JSONL line '+(i+1)+'.');
      const record={...row,_line:i+1};
      if(gid(row.id,'Product'))products.push(record);
      else if(gid(row.id,'ProductVariant'))variants.push(record);
      else unknown.push(record);
    }
    if(!products.length&&!variants.length)throw Error('No Shopify Product or ProductVariant records found.');
    return {products,variants,unknown};
  }
  function parseInput(kind,text){
    if(kind==='catalog')return parseCatalog(text);
    if(!Object.hasOwn(FIELDS,kind))throw Error('Unknown input type.');
    return parseCSV(text,FIELDS[kind]);
  }
  function group(rows,key){const m=new Map();for(const r of rows){const k=key(r);if(!m.has(k))m.set(k,[]);m.get(k).push(r)}return m}
  function audit(input,options={}){
    if(!input?.catalog)throw Error('A Shopify catalog export is required.');
    const skew=options.maxSkewHours??24;
    if(!Number.isFinite(skew)||skew<0||skew>168)throw Error('Snapshot skew must be between 0 and 168 hours.');
    const {products,variants,unknown=[]}=input.catalog;
    const issues=[], badVariants=new Set(), badProducts=new Set(), invalidSkus=new Set(), queue=[];
    let sequence=0;
    const add=(severity,domain,code,record,message,action,details={})=>{
      const rec=record||{},sku=trim(rec.sku),entity=rec.id||rec.inventory_item_id||sku||'source';
      const issue={id:'EX-'+String(++sequence).padStart(4,'0'),severity,domain,code,sku,entity,location:trim(rec.location_id),message,action,details};
      issues.push(issue);
      if(severity==='blocker'&&domain==='Catalog'){
        if(gid(rec.id,'ProductVariant'))badVariants.add(rec.id);
        if(gid(rec.id,'Product'))badProducts.add(rec.id);
      }
      return issue;
    };
    if(!variants.length)add('blocker','Catalog','NO_VARIANTS',{},'Catalog has no variant records.','Verify a complete Shopify product and variant export.');
    for(const r of unknown)add('blocker','Catalog','UNKNOWN_RECORD',r,'Unrecognized Shopify object on line '+r._line+'.','Use the documented product/variant bulk export; do not ignore unexpected objects.');
    const pBy=group(products,r=>r.id),vBy=group(variants,r=>r.id),skus=group(variants,r=>skuKey(r.sku)),iBy=group(variants,r=>r.inventoryItem?.id);
    for(const p of products){
      if(pBy.get(p.id).length>1)add('blocker','Catalog','DUPLICATE_PRODUCT_ID',p,'Repeated product GID.','Re-export the catalog and verify a single record per product GID.');
      if(!trim(p.title)||!trim(p.handle))add('blocker','Catalog','MISSING_PRODUCT_FIELDS',p,'Product title or handle is missing.','Repair required product metadata in the source of truth.');
      if(!['ACTIVE','DRAFT','ARCHIVED','UNLISTED'].includes(p.status))add('blocker','Catalog','UNKNOWN_PRODUCT_STATUS',p,'Missing or unsupported product status.','Verify the export includes status.');
    }
    for(const v of variants){
      if(vBy.get(v.id).length>1)add('blocker','Catalog','DUPLICATE_VARIANT_ID',v,'Repeated variant GID.','Re-export, preserving unique variant identity.');
      if(!gid(v.__parentId,'Product')||pBy.get(v.__parentId)?.length!==1)add('blocker','Catalog','ORPHAN_VARIANT',v,'Parent product is absent or ambiguous.','Obtain a complete product and variant export.');
      if(!skuKey(v.sku))add('blocker','Catalog','MISSING_SKU',v,'Variant has no SKU.','Assign and approve a stable ERP SKU mapping.');
      else if(skus.get(skuKey(v.sku)).length>1){invalidSkus.add(skuKey(v.sku));add('blocker','Catalog','DUPLICATE_SKU',v,'SKU matches another variant after trim/case normalization.','Resolve SKU ownership; never select an arbitrary variant.')}
      const price=cents(v.price);
      if(price===null)add('blocker','Catalog','INVALID_PRICE',v,'Price is missing or not a nonnegative two-decimal amount.','Validate the price against the approved price source.');
      else if(price===0)add('warning','Catalog','ZERO_PRICE',v,'Variant is priced at zero.','Confirm that a free variant is intentional.');
      if(v.compareAtPrice!==null&&v.compareAtPrice!==undefined){
        const compare=cents(v.compareAtPrice);
        if(compare===null||price===null||compare<=price)add('warning','Catalog','COMPARE_AT_PRICE',v,'Compare-at price is invalid or not greater than selling price.','Review the promotion before changing any pricing.');
      }
      if(!gid(v.inventoryItem?.id,'InventoryItem')||typeof v.inventoryItem?.tracked!=='boolean')add('blocker','Catalog','INVALID_INVENTORY_ITEM',v,'Inventory item identity or tracking flag is missing.','Re-export inventoryItem id and tracked.');
      else if(iBy.get(v.inventoryItem.id).length>1)add('blocker','Catalog','DUPLICATE_INVENTORY_ITEM',v,'Inventory item maps to multiple variants.','Resolve inventory item identity before inventory comparison.');
    }
    for(const v of variants)if(badProducts.has(v.__parentId))badVariants.add(v.id);
    const uniqueSku=new Map();
    for(const v of variants)if(skuKey(v.sku)&&!invalidSkus.has(skuKey(v.sku))&&!badVariants.has(v.id))uniqueSku.set(skuKey(v.sku),v);
    const inventoryCheck=input.shop!==undefined&&input.erp!==undefined;
    const fitCheck=input.fitment!==undefined;
    let matched=0,drift=0,uncompared=0,fitCovered=0;
    const pair=(item,loc)=>JSON.stringify([item,loc]);
    if(inventoryCheck){
      const shopMap=group(input.shop,r=>pair(trim(r.inventory_item_id),trim(r.location_id)));
      const erpMap=group(input.erp,r=>pair(skuKey(r.sku),trim(r.location_id)));
      const consumed=new Set(), validShop=new Map();
      for(const [key,records] of shopMap){
        const r=records[0];const v=iBy.get(trim(r.inventory_item_id));
        if(records.length>1){add('blocker','Inventory','DUPLICATE_SHOP_LEVEL',r,'Repeated inventory item/location snapshot.','Re-export one row per inventory item and location.');continue}
        if(!gid(trim(r.inventory_item_id),'InventoryItem')||!gid(trim(r.location_id),'Location')||integer(r.available)===null||asOf(r.as_of)===null){
          add('blocker','Inventory','INVALID_SHOP_LEVEL',r,'Invalid Shopify inventory identity, quantity or UTC timestamp.','Correct the snapshot against the documented CSV schema.');continue}
        if(v?.length!==1||badVariants.has(v[0].id)){add('blocker','Inventory','UNMAPPED_SHOP_LEVEL',r,'Shopify level has no unambiguous catalog variant.','Resolve inventory item mapping before comparing.');continue}
        if(v[0].inventoryItem.tracked!==true){add('warning','Inventory','UNTRACKED_ITEM', {...r,sku:v[0].sku},'Quantity received for an untracked variant.','Confirm inventory tracking policy; no adjustment proposed.');continue}
        validShop.set(key,r);
      }
      for(const [key,records] of erpMap){
        const r=records[0],v=uniqueSku.get(skuKey(r.sku));
        if(records.length>1){add('blocker','Inventory','DUPLICATE_ERP_LEVEL',r,'Repeated ERP SKU/location snapshot.','Resolve conflicting ERP rows before comparison.');uncompared++;continue}
        if(!skuKey(r.sku)||!gid(trim(r.location_id),'Location')||integer(r.available)===null||asOf(r.as_of)===null){add('blocker','Inventory','INVALID_ERP_LEVEL',r,'Invalid ERP SKU, mapped location, quantity or UTC timestamp.','Correct the ERP snapshot against the documented CSV schema.');uncompared++;continue}
        if(!v){add('blocker','Inventory','UNMAPPED_ERP_SKU',r,'ERP SKU has no unambiguous, valid catalog variant.','Resolve catalog identity and mapping; no adjustment proposed.');uncompared++;continue}
        if(v.inventoryItem.tracked!==true){add('warning','Inventory','UNTRACKED_ERP_ITEM',r,'ERP row targets an untracked Shopify item.','Confirm tracking policy; no adjustment proposed.');uncompared++;continue}
        const shopKey=pair(v.inventoryItem.id,trim(r.location_id));consumed.add(shopKey);
        const current=validShop.get(shopKey);
        if(!current){add('blocker','Inventory','MISSING_SHOP_LEVEL',r,'No valid Shopify level at this mapped location.','Obtain an unambiguous Shopify snapshot; never infer zero stock.');uncompared++;continue}
        const hours=Math.abs(asOf(current.as_of)-asOf(r.as_of))/3600000;
        if(hours>skew){add('blocker','Inventory','SNAPSHOT_SKEW',r,'Snapshot timestamps differ by '+hours.toFixed(1)+' hours.','Refresh both sources within the permitted time window.',{maxSkewHours:skew,observedSkewHours:hours});uncompared++;continue}
        const a=integer(current.available),b=integer(r.available);
        if(a===b){matched++;continue}
        if(!Number.isSafeInteger(b-a)){add('blocker','Inventory','UNSAFE_DELTA',r,'Quantity delta exceeds safe integer range.','Review quantities manually.');uncompared++;continue}
        drift++;
        const issue=add('blocker','Inventory','INVENTORY_DRIFT',r,'Shopify available '+a+' differs from ERP target '+b+'.','Review the variance; re-read both sources and approve any adjustment externally.',{inventoryItemId:v.inventoryItem.id,variantId:v.id,current:a,target:b,delta:b-a,shopAsOf:current.as_of,erpAsOf:r.as_of});
        queue.push({exceptionId:issue.id,sku:skuKey(r.sku),inventoryItemId:v.inventoryItem.id,locationId:trim(r.location_id),expectedCurrent:a,proposedTarget:b,delta:b-a,reviewRequired:true,shopAsOf:current.as_of,erpAsOf:r.as_of});
      }
      for(const [key,r] of validShop)if(!consumed.has(key)){
        const v=iBy.get(trim(r.inventory_item_id))[0];
        add('blocker','Inventory','MISSING_ERP_LEVEL',{...r,sku:v.sku},'Shopify level has no comparable ERP row.','Obtain an ERP snapshot at the same location; never infer zero stock.');uncompared++;
      }
      const covered=new Set(input.shop.map(r=>trim(r.inventory_item_id)));
      for(const v of uniqueSku.values())if(v.inventoryItem.tracked&&!covered.has(v.inventoryItem.id)){
        add('blocker','Inventory','NO_SHOP_SNAPSHOT',v,'Tracked variant has no Shopify snapshot rows.','Export available quantities for each expected location.');uncompared++;
      }
      if(!input.shop.length||!input.erp.length)add('blocker','Inventory','EMPTY_SNAPSHOT',{},'At least one inventory source has no rows.','Obtain complete snapshots; empty is not zero inventory.');
    }
    if(fitCheck){
      const groups=group(input.fitment,r=>skuKey(r.sku));
      for(const [key,records] of groups){
        const v=uniqueSku.get(key);
        if(!key||!v){add('blocker','Fitment','UNMAPPED_FITMENT_SKU',records[0],'Fitment SKU does not map to one valid catalog variant.','Resolve SKU identity before assigning compatibility.');continue}
        const scopes=new Set(records.map(r=>trim(r.scope).toUpperCase())), valid=[];
        if(scopes.has('UNIVERSAL')&&scopes.has('VEHICLE'))add('blocker','Fitment','FITMENT_SCOPE_CONFLICT',records[0],'Universal and vehicle-specific rules coexist.','Select one explicit compatibility scope; never promote unknown fitment to universal.');
        const vehicleGroups=new Map(); let ok=true;
        for(const r of records){
          const scope=trim(r.scope).toUpperCase(),year1=integer(r.year_from),year2=integer(r.year_to),make=trim(r.make),model=trim(r.model),engine=trim(r.engine);
          if(scope==='UNIVERSAL'){
            if([r.year_from,r.year_to,make,model,engine].some(x=>trim(x))) {ok=false;add('blocker','Fitment','UNIVERSAL_HAS_CONSTRAINTS',r,'Universal row contains vehicle constraints.','Resolve scope and remove only confirmed redundant constraints.')}
            else valid.push(r);
          }else if(scope==='VEHICLE'){
            if(year1===null||year2===null||year1<1900||year2>2100||year1>year2||!make||!model||!engine){ok=false;add('blocker','Fitment','INVALID_VEHICLE_RULE',r,'Vehicle-specific rule has incomplete or invalid year/make/model/engine.','Verify exact compatibility against the authoritative fitment source.');continue}
            valid.push(r);
            const vk=JSON.stringify([make.toUpperCase(),model.toUpperCase(),engine.toUpperCase()]);
            if(!vehicleGroups.has(vk))vehicleGroups.set(vk,[]);
            vehicleGroups.get(vk).push({r,start:year1,end:year2});
          }else{ok=false;add('blocker','Fitment','UNKNOWN_FITMENT_SCOPE',r,'Scope must be UNIVERSAL or VEHICLE.','Resolve unknown fitment explicitly.')}
        }
        if(records.filter(r=>trim(r.scope).toUpperCase()==='UNIVERSAL').length>1)add('warning','Fitment','DUPLICATE_UNIVERSAL',records[0],'Multiple universal rows for the same SKU.','Review duplicate compatibility rules.');
        for(const vg of vehicleGroups.values()){
          vg.sort((a,b)=>a.start-b.start||a.end-b.end);
          let end=-Infinity;
          for(const x of vg){if(x.start<=end)add('warning','Fitment','OVERLAPPING_RANGE',x.r,'Overlapping year ranges for the same vehicle configuration.','Confirm and consolidate redundant ranges without expanding coverage.');end=Math.max(end,x.end)}
        }
        if(ok&&valid.length&&scopes.size===1)fitCovered++;
      }
      for(const v of uniqueSku.values())if(pBy.get(v.__parentId)?.[0]?.status==='ACTIVE'&&!groups.has(skuKey(v.sku)))add('blocker','Fitment','MISSING_FITMENT',v,'Active SKU has no explicit fitment rule.','Verify supported vehicles or explicitly confirmed universal scope.');
      if(!input.fitment.length)add('blocker','Fitment','EMPTY_FITMENT',{},'Fitment source has no rows.','Obtain explicit compatibility mappings.');
    }
    const blockers=issues.filter(x=>x.severity==='blocker').length,warnings=issues.length-blockers;
    const checks={catalog:'checked',inventory:inventoryCheck?'checked':'not checked',fitment:fitCheck?'checked':'not checked'};
    return {
      schemaVersion:1,gate:blockers?'hold':!inventoryCheck||!fitCheck?'partial':'ready for review',
      checks,stats:{products:products.length,variants:variants.length,catalogClean:variants.filter(v=>!badVariants.has(v.id)).length,blockers,warnings,matched,drift,uncompared,fitCovered,proposals:queue.length},
      issues,proposals:queue,settings:{maxSkewHours:skew},notice:'Read-only local analysis; proposals are not executable updates. Re-read, verify, approve, and reconcile before any external change.'
    };
  }
  function csvCell(value){let x=String(value??'');if(/^[\s\uFEFF]*[=+\-@\t\r\n]/.test(x))x="'"+x;return '"'+x.replace(/"/g,'""')+'"'}
  function exportCSV(report){
    const heads=['exception_id','severity','domain','code','sku','entity','location','message','recommended_review','details_json'];
    return [heads.join(','),...report.issues.map(i=>[i.id,i.severity,i.domain,i.code,i.sku,i.entity,i.location,i.message,i.action,JSON.stringify(i.details)].map(csvCell).join(','))].join('\r\n')+'\r\n';
  }
  const exportJSON=report=>JSON.stringify(report,null,2)+'\n';
  return {parseCSV,parseCatalog,parseInput,audit,exportCSV,exportJSON,MAX_BYTES,FIELDS};
});
