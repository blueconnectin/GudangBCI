const fs=require('node:fs'),{execFileSync}=require('node:child_process');
const manifest=JSON.parse(fs.readFileSync('apps-script/appsscript.json','utf8'));
// Owner explicitly approved server-to-server transport without Google login; application sessions remain mandatory.
if(manifest.webapp?.access!=='ANYONE_ANONYMOUS')throw Error('Konfigurasi transport backend tidak sesuai untuk Cloudflare.');
const api=fs.readFileSync('apps-script/BlueconnectWarehouse.gs','utf8'),auth=fs.readFileSync('apps-script/WarehouseAuth.gs','utf8');
// The HTTP caller must enter dispatch without a trusted actor. Session verification must follow
// lock acquisition in dispatch so a revoked session cannot slip past the shared write lock.
const dispatcher=api.slice(api.indexOf('function gmDispatch_(')),sessionCheck=dispatcher.indexOf('if(!who)who=gmAuthSession_(payload.sessionToken);'),lockCheck=dispatcher.indexOf('lock.waitLock(20000)');
if(!api.includes('else result=gmDispatch_(p,null)')||lockCheck<0||sessionCheck<=lockCheck||!dispatcher.includes("if(!who||!['ADMIN','GUDANG'].includes(who.role))throw Error('AUTH_REQUIRED')")||!auth.includes('function gmAuthSession_'))throw Error('Autentikasi backend belum tersedia.');
function clasp(args){try{return JSON.parse(execFileSync('clasp',['--json',...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}));}catch{throw Error('Deployment Gudang belum berhasil. Periksa izin deployment Google; ID koneksi tidak dicetak ke log.');}}
const prefix='Blueconnect Gudang managed',list=clasp(['list-deployments']);if(!Array.isArray(list))throw Error('Daftar deployment belum dapat dibaca.');
const matches=list.filter(d=>d.versionNumber&&String(d.description||'').startsWith(prefix));if(!process.env.CLASP_DEPLOYMENT_ID&&matches.length>1)throw Error('Ada beberapa deployment Gudang. Tentukan CLASP_DEPLOYMENT_ID agar URL yang diperbarui tidak keliru.');
const deployment=process.env.CLASP_DEPLOYMENT_ID||matches[0]?.deploymentId,args=['create-deployment','--description',prefix+' '+String(process.env.GITHUB_SHA||'manual').slice(0,12)];if(deployment)args.push('--deploymentId',deployment);const result=clasp(args);if(!result.deploymentId)throw Error('Deployment belum terkonfirmasi.');console.log('Web App Gudang '+(deployment?'diperbarui':'dibuat')+' untuk Cloudflare. Seluruh akses data tetap memerlukan sesi login Gudang.');
