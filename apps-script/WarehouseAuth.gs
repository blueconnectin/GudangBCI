/** Independent Gudang accounts. Password PBKDF2 is computed by the edge, then peppered here. */
const GM_AUTH_HEADERS_=['ID','EMAIL','NAMA','ROLE','AKTIF','SALT','VERIFIER','VERSI_SESI','GAGAL_LOGIN','DIBLOKIR_SAMPAI','DIBUAT_PADA','DIUBAH_PADA'];
const GM_SESSION_HEADERS_=['TOKEN_HASH','USER_ID','VERSI_SESI','BERAKHIR_PADA','DIBUAT_PADA'];
function gmAuthSheets_(){
 const ss=gmBook_();let users=ss.getSheetByName('GM_Akun'),sessions=ss.getSheetByName('GM_Sesi');
 for(const [sheet,headers] of [[users,GM_AUTH_HEADERS_],[sessions,GM_SESSION_HEADERS_]])if(sheet){const row=sheet.getRange(1,1,1,headers.length).getValues()[0];if(headers.some((v,i)=>row[i]!==v))throw Error('SCHEMA_CONFLICT');}
 if(!users){users=ss.insertSheet('GM_Akun');users.appendRow(GM_AUTH_HEADERS_);users.setFrozenRows(1);}
 if(!sessions){sessions=ss.insertSheet('GM_Sesi');sessions.appendRow(GM_SESSION_HEADERS_);sessions.setFrozenRows(1);}
 return {users,sessions};
}
function gmAuthSecret_(){const props=PropertiesService.getScriptProperties();let value=props.getProperty('GUDANG_PASSWORD_PEPPER');if(!value){value=Utilities.getUuid()+Utilities.getUuid();props.setProperty('GUDANG_PASSWORD_PEPPER',value);}return value;}
function gmAuthDigest_(value){return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(String(value),gmAuthSecret_())).replace(/=+$/,'');}
function gmAuthRandom_(){return (Utilities.getUuid()+Utilities.getUuid()).replace(/-/g,'');}
function gmAuthEqual_(a,b){a=String(a);b=String(b);let d=a.length^b.length;for(let i=0;i<Math.max(a.length,b.length);i++)d|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);return d===0;}
function gmAuthEmail_(v){if(typeof v!=='string'||v.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(v.trim()))throw Error('INVALID_EMAIL');const email=v.trim().toLowerCase();if(/^[=+@-]/.test(email))throw Error('INVALID_EMAIL');return email;}
function gmAuthProof_(v){if(typeof v!=='string'||!/^[a-f0-9]{64}$/.test(v))throw Error('INVALID_PASSWORD_PROOF');return v;}
function gmAuthPublic_(r){return {id:r[0],email:r[1],name:String(r[2]).replace(/^'/,''),role:r[3],active:r[4]===true||r[4]===1};}
function gmAuthUsersRows_(sheet){const rows=sheet.getDataRange().getValues().slice(1),ids=new Set(),emails=new Set();for(const r of rows){if(gmBlankRow_(r))continue;const email=String(r[1]||'').trim().toLowerCase();if(!gmValidLedgerId_(r[0])||!email||r[1]!==email||ids.has(r[0])||emails.has(email)||!['ADMIN','GUDANG'].includes(r[3]))throw Error('AUTH_DATA_INVALID');ids.add(r[0]);emails.add(email);}return rows;}
// BCI SSO links are explicit, one-to-one and separate from the warehouse ledger
// and native accounts. No identity or role is inferred from email similarity.
const GM_PORTAL_HEADERS_=['LINK_ID','PORTAL_UID','GUDANG_USER_ID','ACTIVE','CREATED_AT'];
function gmPortalIdentity_(token){
 if(typeof token!=='string'||token.length>16000||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token))throw Error('PORTAL_ACCESS_DENIED');
 let response;try{response=UrlFetchApp.fetch('https://mobile.blueconnect.id/api/gudang/identity',{method:'get',headers:{Authorization:'Bearer '+token,'X-BCI-Policy-Version':'1','X-BCI-Profile-Version':'1'},muteHttpExceptions:true,followRedirects:false,validateHttpsCertificates:true});}catch{throw Error('PORTAL_UNAVAILABLE');}
 if(response.getResponseCode()===503)throw Error('PORTAL_UNAVAILABLE');
 if(response.getResponseCode()!==200)throw Error('PORTAL_ACCESS_DENIED');
 let d;try{d=JSON.parse(response.getContentText());}catch{throw Error('PORTAL_ACCESS_DENIED');}
 if(!d||d.audience!=='blueconnect-gudang'||typeof d.uid!=='string'||!/^[-\w]{1,128}$/.test(d.uid)||/^[-=+@]/.test(d.uid)||typeof d.portalAdmin!=='boolean'||!Number.isInteger(d.expiresAt)||d.expiresAt<=Math.floor(Date.now()/1000))throw Error('PORTAL_ACCESS_DENIED');
 return d;
}
function gmPortalLinks_(create=false){
 const ss=gmBook_();let sheet=ss.getSheetByName('Portal_Gudang_Links');
 if(!sheet){if(!create)return {sheet:null,rows:[]};sheet=ss.insertSheet('Portal_Gudang_Links');sheet.appendRow(GM_PORTAL_HEADERS_);sheet.setFrozenRows(1);}
 const values=sheet.getDataRange().getValues(),headers=values[0]||[];
 if(JSON.stringify(headers)!==JSON.stringify(GM_PORTAL_HEADERS_))throw Error('SCHEMA_CONFLICT');
 return {sheet,rows:values.slice(1)};
}
function gmPortalRole_(u,identity){
 if(!u||!gmAuthPublic_(u).active||!['ADMIN','GUDANG'].includes(u[3])||(u[3]==='ADMIN'&&!identity.portalAdmin)||(identity.requiredRole!==undefined&&identity.requiredRole!==u[3]))throw Error('PORTAL_ACCESS_DENIED');
}
function gmAuthPasswordUser_(sh,rows,x,now){
 const email=gmAuthEmail_(x.email),u=rows.find(r=>r[1]===email),cache=CacheService.getScriptCache(),key='gudang-login-'+gmAuthDigest_(email),attempts=Number(cache.get(key)||0);
 if(attempts>=10||u&&Number(u[9])>now)throw Error('TOO_MANY_ATTEMPTS');
 const proof=gmAuthProof_(x.proof),valid=u&&gmAuthPublic_(u).active&&gmAuthEqual_(u[6],gmAuthDigest_('password:'+proof));
 if(!valid){cache.put(key,String(attempts+1),900);if(u){u[8]=Number(u[8]||0)+1;if(u[8]>=10){u[9]=now+900000;u[8]=0;}sh.users.getRange(rows.indexOf(u)+2,9,1,2).setValues([[u[8],u[9]]]);}throw Error('INVALID_CREDENTIALS');}
 sh.users.getRange(rows.indexOf(u)+2,9,1,2).setValues([[0,0]]);cache.remove(key);return u;
}
function gmAuthIssue_(sh,u,now,linkId=''){
 const token=gmAuthRandom_(),row=[gmAuthDigest_('session:'+token),u[0],u[7],now+28800000,new Date()];
 if(linkId){
  const headers=sh.sessions.getDataRange().getValues()[0]||[];
  if(headers.length>6||headers[5]&&headers[5]!=='PORTAL_LINK_ID')throw Error('SCHEMA_CONFLICT');
  if(!headers[5])sh.sessions.getRange(1,6,1,1).setValues([['PORTAL_LINK_ID']]);
  row.push(linkId);
 }
 sh.sessions.appendRow(row);
 const all=sh.sessions.getDataRange().getValues();for(let i=all.length-1;i>=1;i--)if(Number(all[i][3])<=now)sh.sessions.deleteRow(i+1);
 gmAuthAudit_(u[0],linkId?'LOGIN_GUDANG_BCI':'LOGIN_GUDANG',u[0]);
 return {user:gmAuthPublic_(u),sessionToken:token};
}
// Explicit new-profile intent comes only from the verified BCI identity response.
function gmProvisionProfile_(sh,rows,identity,now){
 const grant=identity.profileProvision;
 if(!grant||typeof grant.grantId!=='string'||!/^[-a-f0-9]{36}$/.test(grant.grantId)||!["GUDANG"].includes(grant.role)||grant.role!==identity.requiredRole||identity.expiresAt<=Math.floor(now/1000))throw Error('PORTAL_LINK_REQUIRED');
 const email=gmAuthEmail_(grant.email),name=String(grant.name||'').trim(),id='GMU-BCI-'+grant.grantId;
 if(!name||name.length>100||/^[=+@-]/.test(email)||/[\r\n\x00-\x1f]/.test(name))throw Error('PORTAL_LINK_REQUIRED');
 const marker=gmAuthDigest_('portal-provision:'+grant.grantId+':'+identity.uid);
 const links=gmPortalLinks_();
 // Do not resurrect revoked links or silently take over an existing native record.
 if(links.rows.some(r=>r[1]===identity.uid||r[2]===id))throw Error('PORTAL_LINK_REQUIRED');
 const matches=rows.filter(r=>r[0]===id||String(r[1]||'').trim().toLowerCase()===email);
 if(matches.length>1)throw Error('PORTAL_LINK_CONFLICT');
 const existing=matches[0];
 if(existing&&(existing[0]!==id||existing[1]!==email||existing[3]!==grant.role||!gmAuthPublic_(existing).active||!gmAuthEqual_(existing[6],marker)))throw Error('PORTAL_LINK_REQUIRED');
 if(grant.nip)throw Error('PORTAL_LINK_REQUIRED');
 const header=sh.users.getDataRange().getValues()[0]||[];
 if(GM_AUTH_HEADERS_.some((h,i)=>header[i]!==h))throw Error('PORTAL_LINK_CONFLICT');
 let u=existing;
 if(!u){u=[id,email,"'"+name,grant.role,true,gmAuthRandom_(),marker,1,0,0,new Date(),new Date()];sh.users.appendRow(u);rows.push(u);}
 gmPortalRole_(u,identity);
 
 const binding=['LINK-'+Utilities.getUuid(),identity.uid,id,true,new Date()];
 gmPortalLinks_(true).sheet.appendRow(binding);
 gmAuthAudit_(id,'PROVISION_BCI_PROFILE',id);
 return {u,binding};
}
function gmPortalExchange_(sh,rows,x,identity,now,link){
 if(identity.expiresAt<=Math.floor(now/1000))throw Error('PORTAL_ACCESS_DENIED');
 let active=gmPortalLinks_().rows.filter(r=>r[3]===true);
 let uidMatches=active.filter(r=>r[1]===identity.uid),u,binding;
 if(uidMatches.length>1)throw Error('PORTAL_LINK_CONFLICT');
 if(link){
  if(x.confirmed!==true)throw Error('PORTAL_CONFIRM_REQUIRED');
  u=gmAuthPasswordUser_(sh,rows,x,now);gmPortalRole_(u,identity);
  if(rows.filter(r=>r[0]===u[0]).length!==1||rows.filter(r=>r[1]===u[1]).length!==1)throw Error('PORTAL_LINK_CONFLICT');
  const nativeMatches=active.filter(r=>r[2]===u[0]);
  if(nativeMatches.length>1||uidMatches.length&&uidMatches[0][2]!==u[0]||nativeMatches.length&&nativeMatches[0][1]!==identity.uid)throw Error('PORTAL_LINK_CONFLICT');
  binding=uidMatches[0];
  if(!binding){binding=['LINK-'+Utilities.getUuid(),identity.uid,u[0],true,new Date()];gmPortalLinks_(true).sheet.appendRow(binding);gmAuthAudit_(u[0],'LINK_GUDANG_BCI',u[0]);}
 }else{
  binding=uidMatches[0];if(!binding){const prepared=gmProvisionProfile_(sh,rows,identity,now);u=prepared.u;binding=prepared.binding;active.push(binding);}
  const sameNative=active.filter(r=>r[2]===binding[2]);if(sameNative.length!==1)throw Error('PORTAL_LINK_CONFLICT');
  const matches=rows.filter(r=>r[0]===binding[2]);if(matches.length!==1)throw Error('PORTAL_ACCESS_DENIED');u=matches[0];gmPortalRole_(u,identity);
 }
 return gmAuthIssue_(sh,u,now,binding[0]);
}
function gmAuthSession_(token){
 if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))throw Error('AUTH_REQUIRED');
 const sh=gmAuthSheets_(),hash=gmAuthDigest_('session:'+token),now=Date.now();
 const matches=sh.sessions.getDataRange().getValues().slice(1).filter(r=>gmAuthEqual_(r[0],hash)&&Number(r[3])>now);if(matches.length!==1)throw Error('AUTH_REQUIRED');const s=matches[0];
 const u=gmAuthUsersRows_(sh.users).find(r=>r[0]===s[1]);if(!u||!gmAuthPublic_(u).active||!Number.isSafeInteger(Number(u[7]))||Number(u[7])<1||Number(u[7])!==Number(s[2]))throw Error('AUTH_REQUIRED');
 if(s[5]){const matches=gmPortalLinks_().rows.filter(r=>r[0]===s[5]&&r[2]===u[0]&&r[3]===true);if(matches.length!==1)throw Error('AUTH_REQUIRED');}
 return {...gmAuthPublic_(u),uid:u[0],admin:u[3]==='ADMIN'};
}
function gmAuthAudit_(who,action,target){const audit=gmBook_().getSheetByName('GM_Audit');if(audit)audit.appendRow([new Date(),who,action,target]);}
function gmAuthDispatch_(p){
 const portalAction=['authPortalLogin','authPortalLink'].includes(p.action);
 const identity=portalAction?gmPortalIdentity_(p.record?.portalToken):null;
 const lock=LockService.getScriptLock();lock.waitLock(20000);
 try{
  const sh=gmAuthSheets_(),rows=gmAuthUsersRows_(sh.users),x=p.record||{},action=p.action,now=Date.now();gmAuthSecret_();
  if(action==='authConfig')return {method:'password',setupRequired:rows.length===0};
  if(action==='authChallenge'){
   const email=gmAuthEmail_(x.email),u=rows.find(r=>r[1]===email);
   return {salt:u?u[5]:gmAuthRandom_(),iterations:100000};
  }
  if(action==='authSetup'){
   if(rows.length)throw Error('ADMIN_ALREADY_CONFIGURED');
   const props=PropertiesService.getScriptProperties(),code=props.getProperty('GUDANG_SETUP_HASH'),expiry=Number(props.getProperty('GUDANG_SETUP_EXPIRES'));
   const cache=CacheService.getScriptCache(),key='gudang-setup-attempts',attempts=Number(cache.get(key)||0);if(attempts>=10)throw Error('TOO_MANY_ATTEMPTS');cache.put(key,String(attempts+1),900);
   if(!code||expiry<now||typeof x.code!=='string'||!gmAuthEqual_(code,gmAuthDigest_('setup:'+x.code.trim())))throw Error('SETUP_CODE_INVALID');
   const email=gmAuthEmail_(x.email),salt=String(x.salt||'');if(!/^[a-f0-9]{64}$/.test(salt))throw Error('INVALID_PASSWORD_PROOF');
   const id='GMU-'+Utilities.getUuid(),name=String(x.name||'Admin Gudang').trim().slice(0,100);
   sh.users.appendRow([id,email,"'"+name,'ADMIN',true,salt,gmAuthDigest_('password:'+gmAuthProof_(x.proof)),1,0,0,new Date(),new Date()]);
   props.deleteProperty('GUDANG_SETUP_HASH');props.deleteProperty('GUDANG_SETUP_EXPIRES');gmAuthAudit_(id,'SETUP_GUDANG_ADMIN',id);return {configured:true};
  }
  if(action==='authLogin')return gmAuthIssue_(sh,gmAuthPasswordUser_(sh,rows,x,now),now);
  if(portalAction)return gmPortalExchange_(sh,rows,x,identity,now,action==='authPortalLink');
  if(action==='authPortalLogout'){
   if(typeof p.sessionToken!=='string'||!/^[a-f0-9]{64}$/.test(p.sessionToken))return {signedOut:false};
   const values=sh.sessions.getDataRange().getValues(),hash=gmAuthDigest_('session:'+p.sessionToken);let closed=false;
   for(let i=values.length-1;i>=1;i--)if(values[i][5]&&gmAuthEqual_(values[i][0],hash)){sh.sessions.deleteRow(i+1);closed=true;}
   return {signedOut:closed};
  }
  const who=gmAuthSession_(p.sessionToken);
  if(action==='authMe')return {user:who};
  if(action==='authLogout'){
   const values=sh.sessions.getDataRange().getValues(),hash=gmAuthDigest_('session:'+p.sessionToken);for(let i=values.length-1;i>=1;i--)if(gmAuthEqual_(values[i][0],hash))sh.sessions.deleteRow(i+1);return {signedOut:true};
  }
  if(who.role!=='ADMIN')throw Error('ADMIN_REQUIRED');
  if(action==='authUsers'){const links=gmPortalLinks_().rows;return {users:rows.filter(r=>!gmBlankRow_(r)).map(r=>({...gmAuthPublic_(r),portalLinked:links.some(l=>l[2]===r[0]&&l[3]===true)}))};}
  if(action==='authPortalRevoke'){
   if(x.confirmed!==true)throw Error('PORTAL_CONFIRM_REQUIRED');
   if(!rows.some(r=>r[0]===x.id))throw Error('ACCOUNT_NOT_FOUND');
   const links=gmPortalLinks_();let changed=false;
   for(let i=0;i<links.rows.length;i++)if(links.rows[i][2]===x.id&&links.rows[i][3]===true){links.sheet.getRange(i+2,4,1,1).setValues([[false]]);changed=true;}
   if(changed)gmAuthAudit_(who.uid,'UNLINK_GUDANG_BCI',x.id);return {updated:changed};
  }
  if(action==='authCreateUser'){
   const email=gmAuthEmail_(x.email),name=String(x.name||'').trim(),salt=String(x.salt||'');if(!name||name.length>100||!['ADMIN','GUDANG'].includes(x.role)||!/^[a-f0-9]{64}$/.test(salt))throw Error('INVALID_ACCOUNT');
   if(rows.some(r=>r[1]===email))throw Error('EMAIL_EXISTS');const id='GMU-'+Utilities.getUuid();
   sh.users.appendRow([id,email,"'"+name,x.role,true,salt,gmAuthDigest_('password:'+gmAuthProof_(x.proof)),1,0,0,new Date(),new Date()]);gmAuthAudit_(who.uid,'CREATE_GUDANG_ACCOUNT',id);return {id};
  }
  const user=rows.find(r=>r[0]===x.id);if(!user)throw Error('ACCOUNT_NOT_FOUND');const index=rows.indexOf(user)+2;
  if(action==='authPassword'){
   if(!/^[a-f0-9]{64}$/.test(String(x.salt||'')))throw Error('INVALID_PASSWORD_PROOF');
   user[5]=x.salt;user[6]=gmAuthDigest_('password:'+gmAuthProof_(x.proof));user[7]=Number(user[7])+1;user[8]=0;user[9]=0;user[11]=new Date();sh.users.getRange(index,6,1,7).setValues([user.slice(5,12)]);gmAuthAudit_(who.uid,'RESET_GUDANG_PASSWORD',user[0]);return {updated:true};
  }
  if(action==='authSetActive'){
   if(typeof x.active!=='boolean')throw Error('INVALID_ACCOUNT');if(user[0]===who.uid&&!x.active)throw Error('CANNOT_DISABLE_SELF');
   if(!x.active&&user[3]==='ADMIN'&&rows.filter(r=>r[3]==='ADMIN'&&gmAuthPublic_(r).active).length<=1)throw Error('LAST_ADMIN_REQUIRED');
   user[4]=x.active;user[7]=Number(user[7])+1;user[11]=new Date();sh.users.getRange(index,5,1,8).setValues([user.slice(4,12)]);gmAuthAudit_(who.uid,x.active?'ENABLE_GUDANG_ACCOUNT':'DISABLE_GUDANG_ACCOUNT',user[0]);return {updated:true};
  }
  throw Error('INVALID_ACTION');
 }finally{lock.releaseLock();}
}
/** Run once in the Apps Script editor as the owner; never exposes credentials publicly. */
function prepareGudangAdminSetup(){
 gmOwner_();gmEnsure_(gmBook_());
 const lock=LockService.getScriptLock();lock.waitLock(20000);try{
  if(gmAuthSheets_().users.getLastRow()>1)throw Error('ADMIN_ALREADY_CONFIGURED');
  const code=gmAuthRandom_(),props=PropertiesService.getScriptProperties();props.setProperty('GUDANG_SETUP_HASH',gmAuthDigest_('setup:'+code));props.setProperty('GUDANG_SETUP_EXPIRES',String(Date.now()+900000));
  console.log('Kode penyiapan admin Gudang (berlaku 15 menit): '+code);
 }finally{lock.releaseLock();}
}


/** Owner-only, read-only diagnostic for the deployed central identity callback.
 * Sends only a synthetic invalid token; no account or employee data. */
function testGudangPortalConnection(){
 gmOwner_();
 ScriptApp.requireScopes(ScriptApp.AuthMode.FULL,['https://www.googleapis.com/auth/script.external_request']);
 try{
  const response=UrlFetchApp.fetch('https://mobile.blueconnect.id/api/gudang/identity',{method:'get',headers:{Authorization:'Bearer a.b.c'},muteHttpExceptions:true,followRedirects:false,validateHttpsCertificates:true});
  const status=response.getResponseCode();
  console.log('Gudang portal callback HTTP '+status+'; expected anonymous denial 401/403.');
  if(![401,403].includes(status))throw Error('GUDANG_PORTAL_CALLBACK_UNEXPECTED');
 }catch(err){
  const detail=String(err.message||err);
  if(/permission|authorization|scope|izin|otorisasi/i.test(detail))throw Error('GUDANG_PORTAL_EXTERNAL_REQUEST_PERMISSION_REQUIRED');
  if(detail==='GUDANG_PORTAL_CALLBACK_UNEXPECTED')throw err;
  throw Error('GUDANG_PORTAL_CALLBACK_NETWORK_ERROR');
 }
}
