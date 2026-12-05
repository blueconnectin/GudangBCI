# Aktivasi Cloudflare Gudang

Kode frontend disiapkan di repository GudangBCI. Cloudflare Pages belum dihubungkan oleh pemilik akun. Tidak diperlukan perubahan Sheet ID atau otorisasi clasp yang sudah berjalan.

## 1. Buat Pages project

Cloudflare → Workers & Pages → Create application → Pages → Connect to Git → pilih repository GudangBCI.

- Production branch: main
- Framework: None
- Build command: npm run build
- Build output directory: web
- Root directory: kosong/default

Gunakan Pages dengan Functions; jangan gunakan formulir Worker yang meminta `npx wrangler deploy`. Folder functions/api/gudang.js di root repository menjadi API server Cloudflare. Source tidak memuat URL backend atau token koneksi.

## 2. Hubungkan backend

Di Apps Script → Terapkan → Kelola deployment, salin URL aplikasi web backend. Di Cloudflare project → Settings → Variables and Secrets tambahkan **GUDANG_APPS_SCRIPT_URL** sebagai Secret untuk Production (dan Preview jika dibutuhkan). Gunakan URL exec, bukan URL editor/Drive. URL yang mengandung indeks akun Google akan dinormalisasi di server. Deploy ulang setelah menambah variabel.

Kode transport HTTP sudah siap, tetapi deployment Google tetap MYSELF. Aktivasi koneksi server Cloudflare menunggu persetujuan eksplisit pemilik atas perubahan akses Google. Setiap permintaan data tetap akan membutuhkan sesi aplikasi. Pengunjung selain akun Google pemilik hanya mendapat tautan frontend; RPC data tetap memeriksa pemilik. RPC lama tetap membutuhkan akun Google pemilik. Jangan menaruh URL backend atau file clasp di kode frontend atau chat publik.

## 3. Domain

Pages project → Custom domains → Set up a custom domain → gudang.blueconnect.id. Ikuti pengaturan DNS Cloudflare dan tunggu sertifikat HTTPS aktif. Setelah domain aktif, kartu Gudang di mobile.blueconnect.id akan membuka /gudang/ melalui gateway ke domain tersebut. Manifest Mobile tetap digunakan di dalam PWA Mobile; tanpa iframe atau bilah Google Apps Script.

## 4. Akun admin pertama

Jalankan **prepareGudangAdminSetup** dari editor Apps Script sebagai pemilik. Salin kode penyiapan dari Log eksekusi privat (berlaku 15 menit). Buka frontend Gudang → Siapkan akun admin → isi nama, email, password dan kode. Setelah dibuat, login dengan akun tersebut. Kode tidak tersedia melalui API dan hanya dapat dipakai sekali. Jangan mengirim kode atau password ke chat/repository.

Menu akun → Pengguna dapat membuat akun ADMIN / Tim Gudang, mengatur password langsung dan mengaktifkan/nonaktifkan akun. Admin mengelola master material/gudang; Tim Gudang membaca data dan mencatat pergerakan. Akun aplikasi ini independen dari Finance, Project, Invoice dan akun Google.

## Otomasi

GitHub push menyinkronkan Apps Script dan memperbarui deployment backend yang sama. Cloudflare Git integration membangun ulang frontend dari sumber yang sama. Pengaturan Cloudflare dan Secret dikelola pemilik akun sekali. GitHub Actions tidak memiliki akses ke dashboard Cloudflare atau Secret Pages, sehingga aktivasi tersebut tidak dilakukan oleh kode repository.

## Jika sudah membuat Cloudflare Worker

Worker bernama gudangbci juga didukung. Konfigurasi wrangler.jsonc memakai worker/index.js untuk API terautentikasi dan folder web/ sebagai Static Assets. Tidak perlu menghapus Worker atau membuat Pages baru. Build command: npm run build. Deploy command: npx wrangler deploy. Binding ASSETS disediakan oleh Wrangler dan tidak perlu diisi manual.

Buka Worker gudangbci → Domains → Add custom domain → gudang.blueconnect.id. Secret GUDANG_APPS_SCRIPT_URL diatur pada Settings → Variables and Secrets Worker tersebut, bukan hanya Build variables. Perubahan akses Google tetap menunggu persetujuan eksplisit pemilik sesuai status di atas.
