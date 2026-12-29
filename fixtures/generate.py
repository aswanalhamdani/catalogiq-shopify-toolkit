"""Generate deterministic fictional fixtures. No merchant source or network."""
import json,csv,pathlib
d=pathlib.Path(__file__).resolve().parent
gid=lambda k,n:f'gid://shopify/{k}/{n}'
names=['Atlas intake','Summit filter','Canyon rail','Ridge sensor','Evergreen hose','Mesa bracket','Horizon pump','Glacier seal','Trailguard valve','Highland sensor','Timber kit','Pioneer coupling']
skus=['AT-100','AT-101','SU-200','CA-300','CA-301','RI-400','EV-500','ME-600','HO-700','GL-800','TR-900','HI-1000','TI-1100','PI-1200','PI-1201',' pi-1201 ']
rows=[]
parents=[1,1,2,3,3,4,5,6,7,8,9,10,11,12,12,12]
for i,name in enumerate(names,1):
 rows.append(dict(id=gid('Product',i),title=name,handle=name.lower().replace(' ','-'),status='ACTIVE'))
 for j,sku in enumerate(skus,1):
  if parents[j-1]!=i:continue
  rows.append(dict(id=gid('ProductVariant',j),__parentId=gid('Product',i),title='Option '+str(j),sku=sku,price='0.00' if j==6 else 'bad' if j==8 else f'{25+j*14}.00',compareAtPrice='20.00' if j==7 else None,inventoryItem=dict(id=gid('InventoryItem',j),tracked=True)))
(d/'shopify-catalog.jsonl').write_text(''.join(json.dumps(x,separators=(',',':'))+'\n' for x in rows))
date='2026-12-28T12:00:00Z'
shop=[];erp=[];fit=[]
for j,sku in enumerate(skus,1):
 if j in (8,15,16):continue
 for location in ([501,502] if j<=5 else [501]):
  base=(j*3+location)%19+2
  if j==12:continue
  shop.append([gid('InventoryItem',j),gid('Location',location),base,date])
  if j==11:continue
  desired=base+({(1,501):4,(2,502):-2,(5,501):3,(9,501):-1}.get((j,location),0))
  erp.append([sku,gid('Location',location),desired,'2026-12-25T12:00:00Z' if j==10 else date])
 if j==13:continue
 if j in (1,2,4,5,9):
  fit.append([sku,'VEHICLE','2020','2024','Atlas','T-Series','4.0L'])
  if j==2:fit.append([sku,'VEHICLE','2023','2025','Atlas','T-Series','4.0L'])
  if j==5:fit.append([sku,'UNIVERSAL','','','','',''])
 elif j==7:fit.append([sku,'VEHICLE','2025','2020','Atlas','T-Series',''])
 else:fit.append([sku,'UNIVERSAL','','','','',''])
for file,headers,data in [('shopify-inventory.csv',['inventory_item_id','location_id','available','as_of'],shop),('erp-inventory.csv',['sku','location_id','available','as_of'],erp),('fitment.csv',['sku','scope','year_from','year_to','make','model','engine'],fit)]:
 with (d/file).open('w',newline='') as f:
  w=csv.writer(f,lineterminator='\n');w.writerow(headers);w.writerows(data)
# Browser data embeds only synthetic fixtures; no fetch.
files={'catalog':'shopify-catalog.jsonl','shop':'shopify-inventory.csv','erp':'erp-inventory.csv','fitment':'fitment.csv'}
(d.parent/'demo.js').write_text('window.DemoFiles = '+json.dumps({k:(d/file).read_text() for k,file in files.items()},ensure_ascii=False)+';\n')
