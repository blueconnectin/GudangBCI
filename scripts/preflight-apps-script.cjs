const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'gudang-preflight-'));
function files(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(path.join(dir,e.name)):[path.join(dir,e.name)]);}
function key(file,root){return path.relative(root,file).replace(/\\/g,'/').replace(/\.(gs|js)$/i,'.script');}
try{
 fs.writeFileSync(path.join(temp,'.clasp.json'),JSON.stringify({scriptId:process.env.APPS_SCRIPT_ID,rootDir:'.'}));
 try{execFileSync('clasp',['pull'],{cwd:temp,stdio:['ignore','pipe','pipe']});}catch(error){
  const detail=String(error.stdout||'')+' '+String(error.stderr||'');
  const reasons=[
   [/invalid_grant|invalid_rapt|expired or revoked|token.*expired/i,'GOOGLE_LOGIN_EXPIRED: Otorisasi clasp perlu diperbarui melalui clasp login dan secret CLASPRC_JSON.'],
   [/has not enabled.*Apps Script API|accessNotConfigured|SERVICE_DISABLED|API has not been used|Apps Script API.*disabled/i,'APPS_SCRIPT_API_DISABLED: Aktifkan Apps Script API pada akun pemilik proyek di halaman usersettings Apps Script.'],
   [/insufficient.*scope|ACCESS_TOKEN_SCOPE_INSUFFICIENT/i,'GOOGLE_SCOPE_REQUIRED: Otorisasi clasp belum memiliki izin yang diperlukan. Jalankan clasp login pada akun pemilik proyek.'],
   [/not found|NOT_FOUND|requested entity|404/i,'SCRIPT_NOT_FOUND: Periksa APPS_SCRIPT_ID dan pastikan akun clasp memiliki akses ke proyek tersebut.'],
   [/permission|PERMISSION_DENIED|403|access.*denied/i,'SCRIPT_ACCESS_DENIED: Akun clasp belum mendapat akses ke proyek Apps Script atau API akun belum diaktifkan.'],
   [/not logged|login required|unauthenticated|401|credentials|invalid_client/i,'GOOGLE_AUTH_REQUIRED: Periksa otorisasi akun pada secret CLASPRC_JSON.'],
   [/unknown command|unknown option|ENOENT|rootDir|settings file/i,'CLASP_CONFIGURATION_ERROR: Konfigurasi lokal clasp belum valid.']
  ];
  const reason=reasons.find(([pattern])=>pattern.test(detail));
  throw Error(reason?reason[1]:'GOOGLE_CONNECTION_FAILED: Pembacaan proyek gagal; kode belum dikirim.');
 }
 const local=path.resolve('apps-script'),localKeys=new Set(files(local).map(f=>key(f,local))),remote=files(temp).filter(f=>!path.basename(f).startsWith('.')&&path.basename(f)!=='appsscript.json'),managed=remote.some(f=>/\.(gs|js)$/.test(f)&&fs.readFileSync(f,'utf8').includes('// BLUECONNECT_GUDANG_MANAGED_V1'));
 const significant=remote.filter(f=>{if(!/\.(gs|js|html)$/.test(f))return true;const content=fs.readFileSync(f,'utf8').replace(/\/\*[\s\S]*?\*\//g,'').replace(/\/\/[^\n]*/g,'').trim();return content&&!/^function\s+myFunction\s*\(\s*\)\s*\{\s*\}\s*;?$/.test(content);});
 if(significant.length&&(!managed||remote.some(f=>!localKeys.has(key(f,temp)))))throw Error('Proyek tujuan memiliki kode yang belum dikelola repository ini. Sinkronisasi dihentikan agar kode lama tidak tertimpa.');
 console.log('Pemeriksaan proyek tujuan berhasil.');
}finally{fs.rmSync(temp,{recursive:true,force:true});}
