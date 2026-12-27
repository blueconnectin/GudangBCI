# Blueconnect Gudang & Material

Aplikasi awal Gudang & Material, mengikuti tema oranye tembaga keluarga Blueconnect. Sidebar tersedia di desktop dan lima tab bawah di HP: Beranda, Material, Pergerakan, Gudang, Laporan. Master Data tersedia di menu akun HP dan sidebar desktop.

## Fitur awal

- Ringkasan jenis material aktif, stok di bawah minimum, jumlah transaksi masuk/keluar bulan berjalan, grafik aktivitas dan pergerakan terbaru. Transfer tidak dihitung ganda sebagai transaksi masuk/keluar.
- Tambah/edit material dan gudang, aktif/nonaktif, kategori dan satuan mandiri.
- Stok masuk, keluar dan transfer antar gudang. Jumlah memakai satuan masing-masing material dan maksimal tiga desimal; satuan berbeda tidak dijumlahkan menjadi satu total.
- Riwayat stok dengan snapshot nama material, satuan dan nama gudang saat transaksi. Satuan material yang sudah memiliki riwayat tidak dapat diubah. Material/gudang dengan sisa stok tidak dapat dinonaktifkan.
- Saldo per gudang, pencarian/filter riwayat, laporan rentang tanggal serta unduhan stok CSV. CSV adalah snapshot stok saat ini; filter tanggal hanya berlaku untuk tabel pergerakan.
- Stock writes use ScriptLock and durable request IDs. Transfers occupy one ledger row containing both legs. Insufficient source stock, future dates and backdating that makes historical daily balances negative are rejected. Repeating an identical confirmed/uncertain request does not create another movement.

## Akses dan konfigurasi

Kode login mandiri dan transport HTTP terautentikasi sudah disiapkan. Pemilik telah menyetujui transport backend tanpa login Google. Setiap permintaan data tetap memerlukan sesi login akun Gudang.

Repository secrets: APPS_SCRIPT_ID dan CLASPRC_JSON. CLASP_DEPLOYMENT_ID opsional jika ingin memilih deployment tertentu. ID koneksi dan token tidak dicantumkan di repository. Script Property SPREADSHEET_ID diatur pada proyek Apps Script. Fungsi setupGudang hanya memeriksa koneksi, tanpa mengubah data.

Workflow menyinkronkan sumber lalu membuat backend Web App terautentikasi sekali, atau memperbarui deployment yang sama berdasarkan deskripsi `Blueconnect Gudang managed`. URL tersedia di Apps Script → Terapkan → Kelola deployment. Jika Google meminta otorisasi ulang untuk akses email akun, izinkan dari akun pemilik proyek. Workflow tidak mencetak ID atau URL privat ke log publik.

On first authorized app load, missing namespaced sheets are created: GM_Material, GM_Gudang, GM_Pergerakan, GM_Kategori, GM_Satuan, GM_Audit. Existing headers are checked before creation; unrelated sheets are untouched. Standard unit labels are initialized; no example material, warehouse or stock transaction is inserted. If headers or ledger rows are inconsistent, processing stops rather than silently changing or ignoring data.

## Validation

`npm test` checks authorization, nondestructive initialization, per-unit/per-warehouse balances, transfers, idempotent retries, overdraw/backdating rejection, metadata revisions, history protection, formula escaping and private deployment handling. Browser tests at 360, 390, 768, 1366 and 1920 px use the same Apps Script module with an in-memory spreadsheet. They exercise forms, a lost-response retry, five-tab navigation, native Back, warehouse transfer and CSV downloads. Test data is never written to the real Spreadsheet.

Files under apps-script are Apps Script sources. The logo is an embedded optimized image asset generated for the Blueconnect family design. Drive document attachments and a custom domain are subsequent stages.

## Frontend Cloudflare dan login mandiri

Frontend kini dibangun dengan `npm run build` ke folder `web/`, untuk Cloudflare Pages. Kode backend memvalidasi sesi aplikasi sebelum setiap akses data melalui POST JSON; transport Cloudflare menggunakan endpoint Google dengan login aplikasi yang diperiksa di backend. Tampilan tidak dimuat dari Apps Script/iframe sehingga banner Google tidak ditampilkan pada frontend. Panduan aktivasi lengkap: [docs/cloudflare-setup.md](docs/cloudflare-setup.md).

Akun native berada di GM_Akun dan sesi di GM_Sesi. Password diproses PBKDF2 SHA-256 100.000 iterasi di edge lalu diberi pepper HMAC di Apps Script; password mentah tidak disimpan di Sheet. Sesi acak disimpan di cookie HttpOnly/Secure/SameSite dan hanya hash HMAC token disimpan di Sheet, berlaku 8 jam. Reset password/nonaktifkan akun mencabut sesi melalui versi akun. Pembuatan admin pertama memerlukan kode sekali pakai yang dibuat pemilik melalui editor Apps Script, bukan endpoint publik.

Role ADMIN mengelola material, gudang, master data dan pengguna. Role GUDANG membaca stok/riwayat dan mencatat pergerakan. Pembatasan diperiksa di server, bukan hanya menyembunyikan tombol. Google RPC lama tetap khusus pemilik; akses HTTP frontend membutuhkan sesi native, tidak mempercayai identitas/role dari browser. Build tidak menyertakan Script ID, Spreadsheet ID, URL backend atau kredensial.

Kartu Gudang ditambahkan pada repository portal Mobile, dengan gateway tetap ke gudang.blueconnect.id. Hosting Pages, Secret GUDANG_APPS_SCRIPT_URL, dan custom domain harus diaktifkan pemilik akun Cloudflare sebelum kartu tersebut dapat membuka aplikasi. Saat layanan belum aktif, portal menampilkan pemulihan yang jelas, bukan layar kosong.

**Status aktivasi:** pemilik secara eksplisit mengizinkan akses jaringan backend untuk Cloudflare. Backend menolak data tanpa sesi aplikasi. Hosting/domain Cloudflare, Secret GUDANG_APPS_SCRIPT_URL dan akun admin pertama tetap memerlukan konfigurasi pemilik.

## Sprint 1 — keamanan dan integritas

Database hanya untuk akun pemilik/layanan backend; akses pengguna tetap melalui sesi Gudang. Validasi menolak ID kosong atau ganda pada baris yang berisi data, kode material ganda, pengulangan identitas permintaan lintas transaksi/master, kaki mutasi yang tidak sesuai, dan jumlah nonnumerik. Perhitungan stok menggunakan jumlah berskala bilangan bulat yang diperiksa batasnya. Jika data sumber ambigu, saldo tidak ditampilkan dan perubahan stok dihentikan; tidak ada koreksi/penghapusan otomatis. Pemeriksaan sesi HTTP dilakukan di dalam lock yang sama dengan perubahan akun. Seluruh pengujian menggunakan spreadsheet in-memory, bukan database produksi.

## Sprint 2 — kartu stok

Buka Material → Kartu stok, atau Laporan → Kartu stok material. Pilih satu material, gudang (atau semua gudang), dan rentang tanggal hingga snapshot hari ini. Saldo awal, masuk, keluar, transfer masuk/keluar, saldo akhir per hari, serta referensi dan catatan tersedia dari riwayat yang sudah dilindungi sesi. Transfer internal tidak dihitung sebagai pemasukan/keluaran total; satuan berbeda tidak dijumlahkan. Minimum material berlaku pada total saat ini; kekurangan ditampilkan sebagai informasi, bukan perubahan stok. Tidak ada penulisan atau API tambahan.

## Sprint 3 — stock opname sementara

Laporan → Stock opname: pilih gudang aktif, masukkan hasil hitung fisik tiap material (termasuk stok sistem nol). Kosong berbeda dengan nol; jumlah nonnegatif hingga tiga desimal (koma/titik) dibandingkan tepat dalam bilangan bulat. Status sesuai/lebih/kurang ditampilkan per satuan, tanpa menjumlahkan satuan yang berbeda. Jumlah jenis material dihitung terpisah. Selisih bukan koreksi stok. Tidak ada API, riwayat tersimpan, jurnal penyesuaian, atau perubahan otorisasi. Isian hanya tersedia di memori browser sampai mengganti gudang, menghapus isian, me-refresh/memuat ulang data, atau keluar; hitung ulang setelah pergerakan baru.

## Sprint 5 — analisis dan laporan

Beranda menampilkan jenis material aktif cukup/rendah/kosong (kategori saling eksklusif; kosong termasuk material tanpa minimum) dan jumlah jenis material dengan stok positif per gudang aktif, bukan jumlah satuan campuran. Jenis material yang sama dapat muncul di beberapa gudang. Grafik aktivitas menggunakan jumlah transaksi dan tersedia pada layar kecil.
Riwayat pergerakan mendukung pencarian, jenis, gudang, dan rentang tanggal opsional; referensi/catatan ditampilkan saat tombol Rincian dibuka. Unduhan mutasi CSV mengikuti gudang dan periode laporan, memuat jumlah asli per satuan serta referensi/catatan, dengan perlindungan formula CSV. Satu transfer hanya satu baris. Tidak ada perubahan alur maupun hak akses, dan tidak ada integrasi FTTH otomatis.

## Panduan singkat — UI Gudang

1. **Beranda:** pantau stok rendah dan kosong, distribusi jenis material, serta aktivitas transaksi. Grafik memakai jumlah jenis atau transaksi, bukan penjumlahan satuan berbeda.
2. **Material:** cari nama/kode; ADMIN dapat tambah/edit master. Pilih Kartu stok untuk saldo historis.
3. **Pergerakan:** catat masuk, keluar, transfer; periksa gudang, satuan, tanggal, jumlah dan referensi sebelum menyimpan. Bila respons penyimpanan tidak terkonfirmasi, ulangi dengan isi identik atau muat ulang riwayat. Rincian menyimpan referensi/catatan yang telah dicatat, bukan persetujuan otomatis.
4. **Gudang:** lihat lokasi dan stok per gudang. **Laporan** dipisah menjadi Stok gudang (CSV snapshot), Kartu stok, Stock opname (sementara tanpa koreksi), dan Mutasi (CSV terfilter). Gunakan pilihan gudang yang sesuai; tiap kartu/opname mempunyai pemilih sendiri.
5. **Akun:** ADMIN mengelola master dan pengguna; GUDANG membaca serta mencatat pergerakan. Keluar setelah selesai. Tidak tampilkan saldo jika data tidak valid; admin perlu memeriksa sumber sebelum melanjutkan.
