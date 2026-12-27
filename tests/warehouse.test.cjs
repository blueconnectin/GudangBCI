const{test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{fixture}=require('./fixture.cjs');const id=()=>crypto.randomUUID();
function write(f,action,record){const r=f.request(action,{requestId:id(),...record});assert.equal(r.ok,true,r.error);return r.data;}
function seeded(){const f=fixture();f.request('bootstrap');let state=write(f,'saveWarehouse',{name:'Gudang Utama',location:'Ciamis'});const first=state.warehouses[0].id;state=write(f,'saveWarehouse',{name:'Gudang Cadangan',location:'Ciamis'});const second=state.warehouses.find(w=>w.id!==first).id;state=write(f,'saveMaterial',{code:'FO-01',name:'Kabel Fiber Optik',unit:'m',category:'',minimum:500});return {f,first,second,material:state.materials[0].id};}
test('owner-only bootstrap creates only namespaced tables, seeds units, and starts with honest zero stock',()=>{const f=fixture();f.newSheet('Existing',[['untouched'],[123]]);let r=f.request('bootstrap');assert(r.ok);assert.equal(r.data.summary.materials,0);assert.equal(r.data.movements.length,0);assert.equal(r.data.units.length,7);assert.deepEqual(f.sheets.Existing.rows,[['untouched'],[123]]);const opens=f.calls.opens;f.setUser('other@example.test','owner@example.test');r=f.request('bootstrap');assert.equal(r.error,'OWNER_REQUIRED');assert.equal(f.calls.opens,opens);f.setUser('');assert.equal(f.request('bootstrap').error,'OWNER_REQUIRED');});
test('stock is exact per material and warehouse, transfers conserve total, retries never duplicate movement',()=>{const{f,first,second,material}=seeded();const req=id(),record={requestId:req,kind:'IN',date:'2026-12-05',materialId:material,toId:first,quantity:1000,note:'Awal',reference:'PO-01'};let r=f.request('saveMovement',record);assert(r.ok);r=f.request('saveMovement',record);assert(r.ok);assert.equal(r.data.movements.length,1);assert.equal(f.request('saveMovement',{...record,quantity:999}).error,'REQUEST_CONFLICT');let state=write(f,'saveMovement',{kind:'OUT',date:'2026-12-05',materialId:material,fromId:first,quantity:680});assert.equal(state.materials[0].stock,320);assert.equal(state.summary.low,1);state=write(f,'saveMovement',{kind:'TRANSFER',date:'2026-12-05',materialId:material,fromId:first,toId:second,quantity:200});assert.equal(state.materials[0].stock,320);assert.equal(state.balances.find(b=>b.warehouseId===first).quantity,120);assert.equal(state.balances.find(b=>b.warehouseId===second).quantity,200);assert.equal(state.summary.inbound,1);assert.equal(state.summary.outbound,1);assert.equal(state.summary.transfer,1);assert.equal(state.weekly.reduce((s,w)=>s+w.income,0),1);assert.equal(state.weekly.reduce((s,w)=>s+w.expense,0),1);assert(f.calls.locks>0);});
test('overselling, backdating negative stock, future dates and invalid quantities are refused without writes',()=>{const{f,first,second,material}=seeded();write(f,'saveMovement',{kind:'IN',date:'2026-12-05',materialId:material,toId:first,quantity:10});const base={kind:'OUT',date:'2026-12-05',materialId:material,fromId:first,quantity:11},before=f.sheets.GM_Pergerakan.rows.length;assert.equal(f.request('saveMovement',{...base,requestId:id()}).error,'INSUFFICIENT_STOCK');assert.equal(f.request('saveMovement',{...base,date:'2026-12-04',quantity:1,requestId:id()}).error,'HISTORICAL_STOCK_NEGATIVE');assert.equal(f.request('saveMovement',{...base,date:'2026-12-06',quantity:1,requestId:id()}).error,'INVALID_MOVEMENT');for(const q of [0,-1,.0001,'bad',Infinity])assert.equal(f.request('saveMovement',{...base,quantity:q,requestId:id()}).error,'INVALID_QUANTITY');assert.equal(f.request('saveMovement',{...base,kind:'TRANSFER',toId:first,quantity:1,requestId:id()}).error,'WAREHOUSE_REQUIRED');assert.equal(f.sheets.GM_Pergerakan.rows.length,before);let state=write(f,'saveMovement',{kind:'OUT',date:'2026-12-05',materialId:material,fromId:first,quantity:9});assert.equal(state.materials[0].stock,1);assert.equal(f.request('saveMovement',{...base,quantity:2,requestId:id()}).error,'INSUFFICIENT_STOCK');});
test('master revisions, duplicate codes, units in use and nonzero stock protect historical data',()=>{const{f,first,material}=seeded();let state=write(f,'saveMovement',{kind:'IN',date:'2026-12-05',materialId:material,toId:first,quantity:1.125});let m=state.materials[0];assert.equal(m.stock,1.125);assert.equal(f.request('saveMaterial',{...m,active:false,requestId:id()}).error,'STOCK_REMAINS');assert.equal(f.request('saveMaterial',{...m,unit:'pcs',requestId:id()}).error,'UNIT_IN_USE');assert.equal(f.request('saveMaterial',{...m,revision:99,requestId:id()}).error,'STALE_RECORD');state=write(f,'saveMaterial',{...m,name:'Kabel FO Baru'});assert.equal(state.movements[0].name,'Kabel Fiber Optik');assert.equal(state.materials[0].name,'Kabel FO Baru');assert.equal(f.request('saveMaterial',{code:'FO-01',name:'Nama lain',unit:'m',minimum:0,requestId:id()}).error,'DUPLICATE_CODE');const unit=state.units.find(u=>u.name==='m');assert.equal(f.request('saveMaster',{...unit,type:'UNIT',active:false,requestId:id()}).error,'UNIT_IN_USE');const w=state.warehouses.find(w=>w.id===first);assert.equal(f.request('saveWarehouse',{...w,active:false,requestId:id()}).error,'STOCK_REMAINS');});
test('schema conflicts stop initialization and formula-like master names are stored as text',()=>{const f=fixture();f.newSheet('GM_Material',[['unexpected']]);assert.equal(f.request('bootstrap').error,'SCHEMA_CONFLICT');assert.equal(f.sheets.GM_Gudang,undefined);const g=fixture();g.request('bootstrap');const state=write(g,'saveMaster',{type:'CATEGORY',name:'=IMPORTXML("x")'});assert.equal(state.categories[0].name,'=IMPORTXML("x")');assert.equal(g.sheets.GM_Kategori.rows[1][1][0],"'");});

test('duplicate, missing ID, duplicate request and ambiguous ledger legs fail closed without modifying source or allowing writes',()=>{
 for(const corrupt of [
  rows=>rows.push(rows.at(-1).slice()),
  rows=>{const r=rows.at(-1).slice();r[0]='';rows.push(r);},
  rows=>{const r=rows.at(-1).slice();r[0]=id();rows.push(r);},
  rows=>{rows.at(-1)[4]=id();},
  rows=>{rows.at(-1)[1]='2026-12-05 malicious suffix';}
 ]){
  const{f,first,material}=seeded();write(f,'saveMovement',{kind:'IN',date:'2026-12-05',materialId:material,toId:first,quantity:10});
  corrupt(f.sheets.GM_Pergerakan.rows);const before=JSON.stringify(f.sheets.GM_Pergerakan.rows),audit=f.sheets.GM_Audit.rows.length;
  assert.equal(f.request('bootstrap').error,'LEDGER_INVALID');
  assert.equal(f.request('saveMovement',{requestId:id(),kind:'IN',date:'2026-12-05',materialId:material,toId:first,quantity:1}).error,'LEDGER_INVALID');
  assert.equal(f.request('saveWarehouse',{requestId:id(),name:'No write'}).error,'LEDGER_INVALID');
  assert.equal(JSON.stringify(f.sheets.GM_Pergerakan.rows),before);assert.equal(f.sheets.GM_Audit.rows.length,audit);
 }
});
test('master duplicate IDs and populated rows missing identity cannot produce an apparently valid stock snapshot',()=>{
 for(const table of ['GM_Material','GM_Gudang']){
  for(const missing of [false,true]){const {f}=seeded(),r=f.sheets[table].rows.at(-1).slice();if(missing)r[0]='';f.sheets[table].rows.push(r);assert.equal(f.request('bootstrap').error,'LEDGER_INVALID');}
 }
 const {f}=seeded();f.sheets.GM_Material.rows[1][5]='not a quantity';assert.equal(f.request('bootstrap').error,'LEDGER_INVALID');
});
test('quantities reject coercion and retain precise allowed decimal arithmetic; blank rows are ignored',()=>{
 const{f,first,second,material}=seeded(),record={kind:'IN',date:'2026-12-05',materialId:material,toId:first};
 for(const quantity of [true,false,[2],['2'],{},' 2 ','1.2345','1e3',null])assert.equal(f.request('saveMovement',{...record,quantity,requestId:id()}).error,'INVALID_QUANTITY');
 assert.equal(f.sheets.GM_Pergerakan.rows.length,1);
 f.sheets.GM_Pergerakan.rows.push(Array(17).fill(''));write(f,'saveMovement',{...record,quantity:'0.125'});
 let state=write(f,'saveMovement',{kind:'TRANSFER',date:'2026-12-05',materialId:material,fromId:first,toId:second,quantity:0.001});
 assert.equal(state.materials[0].stock,0.125);assert.equal(state.balances.find(x=>x.warehouseId===first).quantity,0.124);assert.equal(state.balances.find(x=>x.warehouseId===second).quantity,0.001);
});
test('request identity cannot be reused for unrelated material or movement writes',()=>{
 const{f,first,material}=seeded(),requestId=id();assert(f.request('saveMovement',{requestId,kind:'IN',date:'2026-12-05',materialId:material,toId:first,quantity:10}).ok);
 assert.equal(f.request('saveWarehouse',{requestId,name:'Not another action'}).error,'REQUEST_CONFLICT');
 assert.equal(f.request('bootstrap').data.warehouses.length,2);
});
test('duplicate material code with a distinct ID is not silently accepted in stock summaries',()=>{
 const {f}=seeded(),r=f.sheets.GM_Material.rows[1].slice();r[0]=id();r[2]='Another material';f.sheets.GM_Material.rows.push(r);assert.equal(f.request('bootstrap').error,'LEDGER_INVALID');
});
