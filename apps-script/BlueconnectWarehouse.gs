// BLUECONNECT_GUDANG_MANAGED_V1
const GM_SCHEMAS_={
 GM_Material:['ID','KODE','NAMA','KATEGORI','SATUAN','MINIMUM','AKTIF','REVISI','DIBUAT_PADA','OLEH','REQUEST_ID','REQUEST_DATA'],
 GM_Gudang:['ID','NAMA','LOKASI','AKTIF','REVISI','DIBUAT_PADA','OLEH','REQUEST_ID','REQUEST_DATA'],
 GM_Pergerakan:['ID','TANGGAL','JENIS','MATERIAL_ID','DARI_ID','KE_ID','JUMLAH','CATATAN','REFERENSI','OLEH','DIBUAT_PADA','MATERIAL_NAMA','SATUAN','GUDANG_DARI','GUDANG_KE','REQUEST_ID','REQUEST_DATA'],
 GM_Kategori:['ID','NAMA','AKTIF','REVISI','OLEH','REQUEST_ID','REQUEST_DATA'],
 GM_Satuan:['ID','NAMA','AKTIF','REVISI','OLEH','REQUEST_ID','REQUEST_DATA'],
 GM_Audit:['WAKTU','OLEH','AKSI','TARGET_ID']
};
function doGet(){try{gmOwner_();return HtmlService.createTemplateFromFile('WarehouseIndex').evaluate().setTitle('Blueconnect Gudang & Material').addMetaTag('viewport','width=device-width,initial-scale=1,viewport-fit=cover');}catch{}return HtmlService.createHtmlOutput('<!doctype html><html lang="id"><meta charset="utf-8"><title>Blueconnect Gudang</title><p>Aplikasi Gudang dibuka melalui <a href="https://gudang.blueconnect.id">gudang.blueconnect.id</a>.</p></html>');}
function doPost(event){try{if(String(event?.postData?.contents||'').length>65536)throw Error('BODY_TOO_LARGE');const p=JSON.parse(event?.postData?.contents||'{}');if(!p||typeof p!=='object'||Array.isArray(p))throw Error('INVALID_REQUEST');let result;if(String(p.action||'').startsWith('auth'))result=gmAuthDispatch_(p);else result=gmDispatch_(p,null);return ContentService.createTextOutput(JSON.stringify({ok:true,result})).setMimeType(ContentService.MimeType.JSON);}catch(error){const code=String(error?.message||'');return ContentService.createTextOutput(JSON.stringify({ok:false,error:/^[A-Z_]{1,60}$/.test(code)?code:'SERVICE_UNAVAILABLE'})).setMimeType(ContentService.MimeType.JSON);}}
function warehouseInclude_(name){if(!['WarehouseStyles','WarehouseClient','WarehouseLogo'].includes(name))throw Error('INVALID_FILE');return HtmlService.createHtmlOutputFromFile(name).getContent().trim();}
function setupGudang(){gmOwner_();const id=PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');if(!id)throw Error('Tambahkan SPREADSHEET_ID di Properti skrip terlebih dahulu.');SpreadsheetApp.openById(id);console.log('Koneksi Spreadsheet Gudang berhasil. Tidak ada data yang diubah.');}
function gmOwner_(){const active=Session.getActiveUser().getEmail(),effective=Session.getEffectiveUser().getEmail();if(!active||active.toLowerCase()!==String(effective).toLowerCase())throw Error('OWNER_REQUIRED');return active;}
function gmBook_(){const id=PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');if(!id)throw Error('CONFIG_REQUIRED');return SpreadsheetApp.openById(id);}
function gmText_(value,max=160){if(value!==null&&value!==undefined&&typeof value!=='string')throw Error('INVALID_RECORD');const s=String(value??'').trim();if(s.length>max)throw Error('INVALID_RECORD');return s;}
function gmClean_(v){return String(v||'').replace(/^'/,'');}
function gmCell_(v){return /^[=+@-]/.test(v)?"'"+v:v;}
function gmId_(v){if(typeof v!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v))throw Error('INVALID_REQUEST');return v;}
function gmAmount_(v,zero=false){if(typeof v!=='number'&&(typeof v!=='string'||!/^\d+(?:\.\d{1,3})?$/.test(v)))throw Error('INVALID_QUANTITY');const n=Number(v),scaled=Math.round(n*1000);if(!Number.isFinite(n)||!Number.isSafeInteger(scaled)||Math.abs(n-scaled/1000)>1e-8||scaled<(zero?0:1)||scaled>1000000000000)throw Error('INVALID_QUANTITY');return scaled;}
function gmSafeAdd_(a,b){const total=a+b;if(!Number.isSafeInteger(total))throw Error('LEDGER_INVALID');return total;}
function gmBlankRow_(r){return r.every(v=>v===null||v===undefined||v==='');}
function gmValidLedgerId_(v){return typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=160&&!/[|\r\n\t]/.test(v);}
function gmDate_(v,tz){return v instanceof Date?Utilities.formatDate(v,tz,'yyyy-MM-dd'):String(v||'').slice(0,10);}
function gmValidDate_(v){return /^\d{4}-\d{2}-\d{2}$/.test(v)&&Number(v.slice(0,4))>=2020&&Number(v.slice(0,4))<=2100&&!isNaN(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;}
function gmEnsure_(ss){
 const plans=[];for(const[name,headers]of Object.entries(GM_SCHEMAS_)){const sheet=ss.getSheetByName(name);if(!sheet)plans.push([name,headers]);else{const row=sheet.getRange(1,1,1,headers.length).getValues()[0];if(headers.some((v,i)=>row[i]!==v))throw Error('SCHEMA_CONFLICT');}}
 for(const[name,headers]of plans){const s=ss.insertSheet(name);s.appendRow(headers);s.setFrozenRows(1);if(name==='GM_Satuan')for(const unit of ['pcs','m','batang','box','roll','kg','unit'])s.appendRow([Utilities.getUuid(),unit,true,1,'SYSTEM','','']);}
}
function gmRead_(ss){
 const result={};for(const name of Object.keys(GM_SCHEMAS_))if(name!=='GM_Audit'){
  const rows=ss.getSheetByName(name).getDataRange().getValues().slice(1).filter(r=>!gmBlankRow_(r)),ids=new Set();
  for(const r of rows){if(!gmValidLedgerId_(r[0])||ids.has(r[0]))throw Error('LEDGER_INVALID');ids.add(r[0]);}
  result[name]=rows;
 }
 return result;
}
function gmLedger_(data,tz){
 const today=Utilities.formatDate(new Date(),tz,'yyyy-MM-dd'),materials=new Map(data.GM_Material.map(r=>[r[0],r])),warehouses=new Map(data.GM_Gudang.map(r=>[r[0],r])),stock=new Map(),daily=new Map(),ids=new Set(),requests=new Set();
 if(materials.size!==data.GM_Material.length||warehouses.size!==data.GM_Gudang.length)throw Error('LEDGER_INVALID');
 const codes=new Set();for(const r of data.GM_Material){try{gmAmount_(r[5],true);}catch{throw Error('LEDGER_INVALID');}const code=gmClean_(r[1]).toUpperCase();if(!gmValidLedgerId_(r[0])||!code||codes.has(code)||!gmClean_(r[2])||!gmClean_(r[4]))throw Error('LEDGER_INVALID');codes.add(code);}
 for(const r of data.GM_Gudang)if(!gmValidLedgerId_(r[0])||!gmClean_(r[1]))throw Error('LEDGER_INVALID');
 function leg(id,material,date,amount){if(!warehouses.has(id))throw Error('LEDGER_INVALID');const key=material+'|'+id;stock.set(key,gmSafeAdd_(stock.get(key)||0,amount));const day=key+'|'+date;daily.set(day,gmSafeAdd_(daily.get(day)||0,amount));}
 for(const r of data.GM_Pergerakan){const date=gmDate_(r[1],tz),kind=r[2];
  if(!gmValidLedgerId_(r[0])||ids.has(r[0]))throw Error('LEDGER_INVALID');ids.add(r[0]);
  if(r[15]!==''&&r[15]!==null&&r[15]!==undefined){if(!gmValidLedgerId_(r[15])||requests.has(r[15]))throw Error('LEDGER_INVALID');requests.add(r[15]);}
  if(!(r[1] instanceof Date)&&r[1]!==date)throw Error('LEDGER_INVALID');
  if(kind==='IN'&&r[4]||kind==='OUT'&&r[5])throw Error('LEDGER_INVALID');
  if(!materials.has(r[3])||gmClean_(r[12])!==gmClean_(materials.get(r[3])?.[4])||!gmValidDate_(date)||date>today||!['IN','OUT','TRANSFER'].includes(kind))throw Error('LEDGER_INVALID');let amount;try{amount=gmAmount_(r[6]);}catch{throw Error('LEDGER_INVALID');}if(kind==='IN')leg(r[5],r[3],date,amount);if(kind==='OUT')leg(r[4],r[3],date,-amount);if(kind==='TRANSFER'){if(r[4]===r[5])throw Error('LEDGER_INVALID');leg(r[4],r[3],date,-amount);leg(r[5],r[3],date,amount);}}
 const running=new Map();for(const[key,amount]of [...daily.entries()].sort(([a],[b])=>a.localeCompare(b))){const pair=key.slice(0,key.lastIndexOf('|')),next=gmSafeAdd_(running.get(pair)||0,amount);if(next<0)throw Error('HISTORICAL_STOCK_NEGATIVE');running.set(pair,next);}
 const totals=new Map();for(const [key,amount] of stock){const material=key.slice(0,key.indexOf('|'));totals.set(material,gmSafeAdd_(totals.get(material)||0,amount));}return stock;
}
function gmSnapshot_(ss,data,who){const tz=ss.getSpreadsheetTimeZone(),today=Utilities.formatDate(new Date(),tz,'yyyy-MM-dd'),stock=gmLedger_(data,tz),materials=data.GM_Material.map(r=>({id:r[0],code:gmClean_(r[1]),name:gmClean_(r[2]),category:gmClean_(r[3]),unit:gmClean_(r[4]),minimum:Number(r[5])||0,active:r[6]===true,revision:Number(r[7])||1})),warehouses=data.GM_Gudang.map(r=>({id:r[0],name:gmClean_(r[1]),location:gmClean_(r[2]),active:r[3]===true,revision:Number(r[4])||1}));
 const balances=[];for(const m of materials){let total=0;for(const w of warehouses){const scaled=stock.get(m.id+'|'+w.id)||0;total=gmSafeAdd_(total,scaled);balances.push({materialId:m.id,warehouseId:w.id,quantity:scaled/1000});}m.stock=total/1000;m.low=m.active&&m.minimum>0&&m.stock<m.minimum;}
 const movements=data.GM_Pergerakan.map((r,index)=>({position:index,createdAt:r[10] instanceof Date?r[10].getTime():Date.parse(String(r[10]))||0,id:r[0],date:gmDate_(r[1],tz),kind:r[2],materialId:r[3],fromId:r[4]||'',toId:r[5]||'',quantity:Number(r[6]),note:gmClean_(r[7]),reference:gmClean_(r[8]),name:gmClean_(r[11]),unit:gmClean_(r[12]),from:gmClean_(r[13]),to:gmClean_(r[14])})).sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt-a.createdAt||b.position-a.position),month=today.slice(0,7),weekly=Array.from({length:Math.ceil(new Date(Number(month.slice(0,4)),Number(month.slice(5)),0).getDate()/7)},(_,i)=>({label:'Minggu '+(i+1),income:0,expense:0}));
 let inbound=0,outbound=0,transfer=0;for(const t of movements)if(t.date.startsWith(month)){if(t.kind==='IN'){inbound++;weekly[Math.floor((Number(t.date.slice(8))-1)/7)].income++;}else if(t.kind==='OUT'){outbound++;weekly[Math.floor((Number(t.date.slice(8))-1)/7)].expense++;}else transfer++;}
 const master=name=>data[name].map(r=>({id:r[0],name:gmClean_(r[1]),active:r[2]===true,revision:Number(r[3])||1}));
 return {today,month,user:{name:who.split('@')[0],initials:who.slice(0,2).toUpperCase()},materials,warehouses,balances,movements,categories:master('GM_Kategori'),units:master('GM_Satuan'),summary:{materials:materials.filter(m=>m.active).length,low:materials.filter(m=>m.low).length,inbound,outbound,transfer},weekly};
}
function gmSignature_(action,x){const keys=Object.keys(x).filter(k=>k!=='requestId').sort();return JSON.stringify({action,record:Object.fromEntries(keys.map(k=>[k,x[k]]))});}
function gmAudit_(ss,who,action,id){ss.getSheetByName('GM_Audit').appendRow([new Date(),who,action,id]);}
function gmSave_(ss,data,action,x,who){
 const request=gmId_(x.requestId),signature=gmSignature_(action,x),now=new Date(),tz=ss.getSpreadsheetTimeZone();
 // Reject corruption before any write, including master updates. Never repair historical rows automatically.
 try{gmLedger_(data,tz);}catch(e){if(e.message==='HISTORICAL_STOCK_NEGATIVE')throw Error('LEDGER_INVALID');throw e;}
 const requestTable=action==='saveMovement'?'GM_Pergerakan':action==='saveMaterial'?'GM_Material':action==='saveWarehouse'?'GM_Gudang':action==='saveMaster'?(x.type==='UNIT'?'GM_Satuan':'GM_Kategori'):null;
 for(const [table,index] of [['GM_Pergerakan',15],['GM_Material',10],['GM_Gudang',7],['GM_Kategori',5],['GM_Satuan',5]])if(table!==requestTable&&data[table].some(r=>r[index]===request))throw Error('REQUEST_CONFLICT');
 if(action==='saveMovement'){
  const duplicate=data.GM_Pergerakan.find(r=>r[15]===request);if(duplicate){if(duplicate[16]!==signature)throw Error('REQUEST_CONFLICT');return;}
  const material=data.GM_Material.find(r=>r[0]===x.materialId&&r[6]===true),from=data.GM_Gudang.find(r=>r[0]===x.fromId&&r[3]===true),to=data.GM_Gudang.find(r=>r[0]===x.toId&&r[3]===true),kind=x.kind,date=String(x.date||''),quantity=gmAmount_(x.quantity)/1000,note=gmText_(x.note,400),reference=gmText_(x.reference,120);
  if(!material||!['IN','OUT','TRANSFER'].includes(kind)||!gmValidDate_(date)||date>Utilities.formatDate(now,tz,'yyyy-MM-dd'))throw Error('INVALID_MOVEMENT');if(kind==='IN'&&!to||kind==='OUT'&&!from||kind==='TRANSFER'&&(!from||!to||from[0]===to[0]))throw Error('WAREHOUSE_REQUIRED');
  const row=[request,date,kind,material[0],kind==='IN'?'':from[0],kind==='OUT'?'':to[0],quantity,gmCell_(note),gmCell_(reference),who,now,material[2],material[4],kind==='IN'?'':from[1],kind==='OUT'?'':to[1],request,signature];
  const stock=gmLedger_(data,tz);if(kind!=='IN'&&(stock.get(material[0]+'|'+from[0])||0)<gmAmount_(x.quantity))throw Error('INSUFFICIENT_STOCK');gmLedger_({...data,GM_Pergerakan:[...data.GM_Pergerakan,row]},tz);ss.getSheetByName('GM_Pergerakan').appendRow(row);gmAudit_(ss,who,action,request);return;
 }
 const material=action==='saveMaterial',warehouse=action==='saveWarehouse',master=action==='saveMaster';if(!material&&!warehouse&&!master)throw Error('INVALID_ACTION');
 if(master&&!['CATEGORY','UNIT'].includes(x.type))throw Error('INVALID_RECORD');const table=material?'GM_Material':warehouse?'GM_Gudang':x.type==='UNIT'?'GM_Satuan':'GM_Kategori',rows=data[table],reqIndex=material?10:warehouse?7:5,sigIndex=reqIndex+1,revIndex=material?7:warehouse?4:3,activeIndex=material?6:warehouse?3:2;
 const repeated=rows.find(r=>r[reqIndex]===request);if(repeated){if(repeated[sigIndex]!==signature)throw Error('REQUEST_CONFLICT');return;}
 const old=x.id?rows.find(r=>r[0]===x.id):null;if(x.id&&!old)throw Error('NOT_FOUND');if(old&&Number(x.revision)!==Number(old[revIndex]))throw Error('STALE_RECORD');const name=gmText_(x.name),active=x.active===undefined?(old?old[activeIndex]===true:true):x.active;if(!name||typeof active!=='boolean')throw Error('INVALID_RECORD');
 if(rows.some(r=>r[0]!==x.id&&gmClean_(r[material?2:1]).toLowerCase()===name.toLowerCase()))throw Error('DUPLICATE_NAME');let row;
 if(material){const code=gmText_(x.code,40).toUpperCase(),minimum=gmAmount_(x.minimum,true)/1000,unit=gmText_(x.unit,30),category=gmText_(x.category,100);if(!/^[A-Z0-9._/-]+$/.test(code))throw Error('INVALID_CODE');if(rows.some(r=>r[0]!==x.id&&gmClean_(r[1]).toUpperCase()===code))throw Error('DUPLICATE_CODE');if(!data.GM_Satuan.some(r=>gmClean_(r[1])===unit&&r[2]===true))throw Error('UNIT_REQUIRED');if(category&&!data.GM_Kategori.some(r=>gmClean_(r[1])===category&&r[2]===true)&&(!old||gmClean_(old[3])!==category))throw Error('CATEGORY_REQUIRED');
  if(old&&gmClean_(old[4])!==unit&&data.GM_Pergerakan.some(r=>r[3]===old[0]))throw Error('UNIT_IN_USE');if(old&&!active&&[...gmLedger_(data,tz).entries()].some(([key,q])=>key.startsWith(old[0]+'|')&&q!==0))throw Error('STOCK_REMAINS');row=[old?old[0]:request,gmCell_(code),gmCell_(name),gmCell_(category),gmCell_(unit),minimum,active,old?Number(old[7])+1:1,old?old[8]:now,who,request,signature];
 }else if(warehouse){if(old&&!active&&[...gmLedger_(data,tz).entries()].some(([key,q])=>key.endsWith('|'+old[0])&&q!==0))throw Error('STOCK_REMAINS');row=[old?old[0]:request,gmCell_(name),gmCell_(gmText_(x.location,250)),active,old?Number(old[4])+1:1,old?old[5]:now,who,request,signature];
 }else{if(name.length>(x.type==='UNIT'?30:100))throw Error('INVALID_RECORD');if(old&&x.type==='UNIT'&&(name!==gmClean_(old[1])||!active)&&data.GM_Material.some(r=>gmClean_(r[4])===gmClean_(old[1])&&r[6]===true))throw Error('UNIT_IN_USE');if(old&&name!==gmClean_(old[1]))throw Error('MASTER_NAME_FIXED');row=[old?old[0]:request,gmCell_(name),active,old?Number(old[3])+1:1,who,request,signature];}
 if(old){const sheet=ss.getSheetByName(table),physical=sheet.getDataRange().getValues().findIndex(r=>r[0]===old[0])+1;sheet.getRange(physical,1,1,row.length).setValues([row]);}else ss.getSheetByName(table).appendRow(row);gmAudit_(ss,who,action,row[0]);
}
function gmDispatch_(payload,who){
 if(!payload||typeof payload!=='object'||Array.isArray(payload)||!['bootstrap','saveMovement','saveMaterial','saveWarehouse','saveMaster'].includes(payload.action))throw Error('INVALID_ACTION');
 if(!who&&(typeof payload.sessionToken!=='string'||!/^[a-f0-9]{64}$/.test(payload.sessionToken)))throw Error('AUTH_REQUIRED');
 const lock=LockService.getScriptLock();lock.waitLock(20000);try{
  // Resolve native HTTP session after acquiring the same lock as password resets and revocations.
  // Only the owner-only RPC can supply a trusted actor directly.
  if(!who)who=gmAuthSession_(payload.sessionToken);
  if(!who||!['ADMIN','GUDANG'].includes(who.role))throw Error('AUTH_REQUIRED');
  if(!['bootstrap','saveMovement'].includes(payload.action)&&!who.admin)throw Error('ADMIN_REQUIRED');
  const ss=gmBook_();gmEnsure_(ss);let data=gmRead_(ss);if(payload.action!=='bootstrap'){gmSave_(ss,data,payload.action,payload.record||{},who.uid);data=gmRead_(ss);}const snapshot=gmSnapshot_(ss,data,who.email||who.uid);snapshot.user={id:who.uid,name:who.name||snapshot.user.name,initials:(who.name||snapshot.user.name).trim().split(/\s+/).slice(0,2).map(n=>n[0]||'').join('').toUpperCase(),role:who.role};return snapshot;}finally{lock.releaseLock();}
}
/** Native owner-only RPC remains protected; Cloudflare uses the session-authenticated POST API. */
function warehouseRequest(payload){try{const owner=gmOwner_();return {ok:true,data:gmDispatch_(payload,{uid:owner,email:owner,name:owner.split('@')[0],role:'ADMIN',admin:true})};}catch(error){const code=String(error.message||'');return {ok:false,error:/^[A-Z_]+$/.test(code)?code:'SERVICE_UNAVAILABLE'};}}
