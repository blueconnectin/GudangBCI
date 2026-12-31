const{test}=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),crypto=require('crypto');const{fixture}=require('./fixture.cjs');
function authFixture(){const f=fixture();vm.runInContext(fs.readFileSync(__dirname+'/../apps-script/WarehouseAuth.gs','utf8'),f.c);f.c.prepareGudangAdminSetup();f.code=f.logs.at(-1).split(': ').at(-1);f.auth=(action,record={},sessionToken)=>{try{return {ok:true,result:f.c.gmAuthDispatch_({action,record,sessionToken})}}catch(e){return {ok:false,error:e.message}}};return f;}
const proof=(password,salt)=>crypto.pbkdf2Sync(password,salt,100000,32,'sha256').toString('hex'),salt=()=>crypto.randomBytes(32).toString('hex');
function admin(f){const s=salt();assert(f.auth('authSetup',{code:f.code,name:'Admin Gudang',email:'admin@example.test',salt:s,proof:proof('Gudang-Test-123',s)}).ok);const login=f.auth('authLogin',{email:'admin@example.test',proof:proof('Gudang-Test-123',s)});assert(login.ok);return login.result;}
test('owner-generated setup code is required, single use, expiring and never exposed by the public config',()=>{const f=authFixture();f.setUser('');assert.throws(()=>f.c.prepareGudangAdminSetup(),/OWNER_REQUIRED/);assert(!JSON.stringify(f.auth('authConfig')).includes(f.code));const s=salt();assert.equal(f.auth('authSetup',{code:'bad',email:'admin@example.test',salt:s,proof:proof('password123',s)}).error,'SETUP_CODE_INVALID');admin(f);assert.equal(f.auth('authSetup',{code:f.code}).error,'ADMIN_ALREADY_CONFIGURED');assert.equal(f.props.get('GUDANG_SETUP_HASH'),undefined);const expired=authFixture();expired.advance(901000);assert.equal(expired.auth('authSetup',{code:expired.code}).error,'SETUP_CODE_INVALID');});
test('opaque sessions protect stock data, staff cannot manage masters/users, password reset immediately revokes sessions',()=>{const f=authFixture(),owner=admin(f);f.setUser('');let result=f.c.doPost({postData:{contents:JSON.stringify({action:'bootstrap',uid:'owner',admin:true})}});assert.equal(JSON.parse(result.text).error,'AUTH_REQUIRED');result=f.c.doPost({postData:{contents:JSON.stringify({action:'bootstrap',sessionToken:owner.sessionToken})}});assert.equal(JSON.parse(result.text).result.user.role,'ADMIN');const s=salt(),created=f.auth('authCreateUser',{name:'Tim Gudang',email:'staff@example.test',role:'GUDANG',salt:s,proof:proof('staffpass123',s)},owner.sessionToken);assert(created.ok);const staff=f.auth('authLogin',{email:'staff@example.test',proof:proof('staffpass123',s)}).result;assert.equal(f.auth('authUsers',{},staff.sessionToken).error,'ADMIN_REQUIRED');const denied=JSON.parse(f.c.doPost({postData:{contents:JSON.stringify({action:'saveWarehouse',record:{name:'Fake',requestId:crypto.randomUUID()},sessionToken:staff.sessionToken,admin:true})}}).text);assert.equal(denied.error,'ADMIN_REQUIRED');assert(!JSON.stringify(f.auth('authUsers',{},owner.sessionToken)).includes('VERIFIER'));const raw=JSON.stringify(f.sheets.GM_Akun.rows);assert(!raw.includes('staffpass123'));assert(!raw.includes(staff.sessionToken));const resetSalt=salt();assert(f.auth('authPassword',{id:created.result.id,salt:resetSalt,proof:proof('newpass123',resetSalt)},owner.sessionToken).ok);assert.equal(f.auth('authMe',{},staff.sessionToken).error,'AUTH_REQUIRED');assert.equal(f.auth('authSetActive',{id:owner.user.id,active:false},owner.sessionToken).error,'CANNOT_DISABLE_SELF');});
test('invalid logins are throttled and expired native sessions are rejected',()=>{const f=authFixture(),a=admin(f);for(let i=0;i<10;i++)assert.equal(f.auth('authLogin',{email:'admin@example.test',proof:'f'.repeat(64)}).error,'INVALID_CREDENTIALS');assert.equal(f.auth('authLogin',{email:'admin@example.test',proof:'f'.repeat(64)}).error,'TOO_MANY_ATTEMPTS');f.advance(28800001);assert.equal(f.auth('authMe',{},a.sessionToken).error,'AUTH_REQUIRED');});
module.exports={authFixture};

test('auth header and duplicate identity corruption fail closed without exposing users or creating missing sheets',()=>{
 const f=authFixture(),a=admin(f);f.sheets.GM_Akun.rows[0][1]='unexpected';assert.equal(f.auth('authConfig').error,'SCHEMA_CONFLICT');assert.equal(f.auth('authMe',{},a.sessionToken).error,'SCHEMA_CONFLICT');
 const g=authFixture(),b=admin(g);g.sheets.GM_Akun.rows.push(g.sheets.GM_Akun.rows[1].slice());assert.equal(g.auth('authLogin',{email:'admin@example.test',proof:'f'.repeat(64)}).error,'AUTH_DATA_INVALID');assert.equal(g.auth('authUsers',{},b.sessionToken).error,'AUTH_DATA_INVALID');
});
test('stock actor is verified under the same lock after a previously valid session is revoked',()=>{
 const f=authFixture(),a=admin(f);f.setUser('');const old=f.c.LockService.getScriptLock;
 f.c.LockService.getScriptLock=()=>{const lock=old();return{waitLock(ms){lock.waitLock(ms);f.sheets.GM_Sesi.rows.splice(1);},releaseLock(){lock.releaseLock();}};};
 const result=JSON.parse(f.c.doPost({postData:{contents:JSON.stringify({action:'bootstrap',sessionToken:a.sessionToken})}}).text);
 assert.equal(result.ok,false);assert.equal(result.error,'AUTH_REQUIRED');
});
test('duplicated active session hash is rejected rather than resolving an ambiguous identity',()=>{
 const f=authFixture(),a=admin(f);f.sheets.GM_Sesi.rows.push(f.sheets.GM_Sesi.rows[1].slice());assert.equal(f.auth('authMe',{},a.sessionToken).error,'AUTH_REQUIRED');
});

test('Gudang links require active BCI membership plus native proof, never infer role or email; unlink preserves manual login',()=>{
 const f=authFixture(),a=admin(f),s=salt(),pass='synthetic-staff-123';
 const created=f.auth('authCreateUser',{name:'Staff Gudang',email:'staff@example.test',role:'GUDANG',salt:s,proof:proof(pass,s)},a.sessionToken);assert(created.ok);
 const manual=f.auth('authLogin',{email:'staff@example.test',proof:proof(pass,s)}).result;
 let uid='syntheticStaff',portalAdmin=false,requiredRole,status=200,audience='blueconnect-gudang';
 f.c.UrlFetchApp={fetch:(url,opts)=>{assert.equal(url,'https://mobile.blueconnect.id/api/gudang/identity');assert.equal(opts.headers.Authorization,'Bearer a.b.c');assert.equal(opts.followRedirects,false);assert.equal(opts.headers['X-BCI-Policy-Version'],'1');return{getResponseCode:()=>status,getContentText:()=>JSON.stringify({audience,uid,portalAdmin,requiredRole,expiresAt:Math.floor(f.c.Date.now()/1000)+300})}}};
 const link={email:'staff@example.test',proof:proof(pass,s),confirmed:true,portalToken:'a.b.c',role:'ADMIN',uid:'forged'};
 assert.equal(f.auth('authPortalLogin',{portalToken:'bad'}).error,'PORTAL_ACCESS_DENIED');
 assert.equal(f.auth('authPortalLogin',{portalToken:'a.b.c'}).error,'PORTAL_LINK_REQUIRED');
 assert.equal(f.auth('authPortalLink',{...link,confirmed:false}).error,'PORTAL_CONFIRM_REQUIRED');
 assert.equal(f.auth('authPortalLink',{...link,proof:'f'.repeat(64)}).error,'INVALID_CREDENTIALS');
 const adminProof=proof('Gudang-Test-123',f.sheets.GM_Akun.rows[1][5]);assert.equal(f.auth('authPortalLink',{...link,email:'admin@example.test',proof:adminProof}).error,'PORTAL_ACCESS_DENIED');
 requiredRole='ADMIN';assert.equal(f.auth('authPortalLink',link).error,'PORTAL_ACCESS_DENIED');requiredRole='GUDANG';
 const linked=f.auth('authPortalLink',link).result;assert.equal(linked.user.role,'GUDANG');assert.equal(linked.user.id,manual.user.id);
 assert.equal(f.auth('authUsers',{},linked.sessionToken).error,'ADMIN_REQUIRED');
 const denied=JSON.parse(f.c.doPost({postData:{contents:JSON.stringify({action:'saveWarehouse',record:{name:'Unauthorized',requestId:crypto.randomUUID()},sessionToken:linked.sessionToken,admin:true})}}).text);assert.equal(denied.error,'ADMIN_REQUIRED');
 assert.equal(f.sheets.Portal_Gudang_Links.rows.length,2);
 const again=f.auth('authPortalLogin',{portalToken:'a.b.c'}).result;assert.equal(again.user.id,manual.user.id);
 requiredRole='ADMIN';assert.equal(f.auth('authPortalLogin',{portalToken:'a.b.c'}).error,'PORTAL_ACCESS_DENIED');requiredRole=undefined;
 uid='otherCentral';assert.equal(f.auth('authPortalLink',link).error,'PORTAL_LINK_CONFLICT');uid='syntheticStaff';audience='wrong';assert.equal(f.auth('authPortalLogin',{portalToken:'a.b.c'}).error,'PORTAL_ACCESS_DENIED');audience='blueconnect-gudang';
 assert.equal(f.auth('authPortalLogout',{},manual.sessionToken).result.signedOut,false);
 assert.equal(f.auth('authPortalRevoke',{id:manual.user.id,confirmed:true},linked.sessionToken).error,'ADMIN_REQUIRED');
 assert(f.auth('authPortalRevoke',{id:manual.user.id,confirmed:true},a.sessionToken).ok);
 assert.equal(f.auth('authMe',{},linked.sessionToken).error,'AUTH_REQUIRED');assert.equal(f.auth('authMe',{},again.sessionToken).error,'AUTH_REQUIRED');assert(f.auth('authMe',{},manual.sessionToken).ok);
 assert(f.auth('authPortalLink',link).ok);assert.equal(f.auth('authMe',{},linked.sessionToken).error,'AUTH_REQUIRED');
 assert(f.auth('authSetActive',{id:manual.user.id,active:false},a.sessionToken).ok);assert.equal(f.auth('authPortalLogin',{portalToken:'a.b.c'}).error,'PORTAL_ACCESS_DENIED');
});
test('owner diagnostic explicitly requests only external-request scope and sends no native data',()=>{
 const f=authFixture();let calls=0,checks=0;
 f.c.ScriptApp={AuthMode:{FULL:'full'},requireScopes:(mode,scopes)=>{checks++;assert.equal(mode,'full');assert.equal(scopes.length,1);assert.equal(scopes[0],'https://www.googleapis.com/auth/script.external_request')}};
 f.c.UrlFetchApp={fetch:(url,o)=>{calls++;assert.equal(url,'https://mobile.blueconnect.id/api/gudang/identity');assert.equal(o.headers.Authorization,'Bearer a.b.c');return{getResponseCode:()=>401}}};
 f.setUser('');assert.throws(()=>f.c.testGudangPortalConnection(),/OWNER_REQUIRED/);assert.equal(calls,0);f.setUser('owner@example.test');f.c.testGudangPortalConnection();assert.equal(checks,1);assert.equal(calls,1);assert.match(f.logs.at(-1),/HTTP 401/);assert(!f.sheets.Portal_Gudang_Links);
});
test('Gudang new-profile grant is explicit, unique, retry-safe and cannot revive revoked link',()=>{const f=authFixture(),a=admin(f),grant={grantId:'22222222-2222-4222-8222-222222222222',role:'GUDANG',email:'new@example.test',name:'Pegawai Contoh',nip:''};let identity={audience:'blueconnect-gudang',uid:'new-user',portalAdmin:false,requiredRole:'GUDANG',expiresAt:Math.floor(f.c.Date.now()/1000)+300,profileProvision:{...grant,email:'admin@example.test'}};f.c.UrlFetchApp={fetch:()=>({getResponseCode:()=>200,getContentText:()=>JSON.stringify(identity)})};const login=()=>f.auth('authPortalLogin',{portalToken:'a.b.c'});assert.equal(login().error,'PORTAL_LINK_REQUIRED');identity.profileProvision=grant;const r=login();assert(r.ok,r.error);assert.equal(r.result.user.role,'GUDANG');assert.equal(login().result.user.id,r.result.user.id);assert.equal(f.sheets.GM_Akun.rows.length,3);assert.equal(f.auth('authLogin',{email:grant.email,proof:'a'.repeat(64)}).error,'INVALID_CREDENTIALS');assert(f.auth('authPortalRevoke',{id:r.result.user.id,confirmed:true},a.sessionToken).ok);assert.equal(login().error,'PORTAL_LINK_REQUIRED');});
