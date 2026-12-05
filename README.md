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

Versi awal Web App ini dibatasi untuk pemilik proyek Google (MYSELF). Pemeriksaan akun aktif dilakukan di server sebelum membuka Spreadsheet. Login email/password mandiri, akses pegawai dan kartu Blueconnect Mobile belum diterapkan pada tahap ini. Jangan ubah akses menjadi publik sebelum autentikasi aplikasi disiapkan.

Repository secrets: APPS_SCRIPT_ID dan CLASPRC_JSON. CLASP_DEPLOYMENT_ID opsional jika ingin memilih deployment tertentu. ID koneksi dan token tidak dicantumkan di repository. Script Property SPREADSHEET_ID diatur pada proyek Apps Script. Fungsi setupGudang hanya memeriksa koneksi, tanpa mengubah data.

Workflow menyinkronkan sumber lalu membuat Web App khusus pemilik sekali, atau memperbarui deployment yang sama berdasarkan deskripsi `Blueconnect Gudang managed`. URL tersedia di Apps Script → Terapkan → Kelola deployment. Jika Google meminta otorisasi ulang untuk akses email akun, izinkan dari akun pemilik proyek. Workflow tidak mencetak ID atau URL privat ke log publik.

On first authorized app load, missing namespaced sheets are created: GM_Material, GM_Gudang, GM_Pergerakan, GM_Kategori, GM_Satuan, GM_Audit. Existing headers are checked before creation; unrelated sheets are untouched. Standard unit labels are initialized; no example material, warehouse or stock transaction is inserted. If headers or ledger rows are inconsistent, processing stops rather than silently changing or ignoring data.

## Validation

`npm test` checks authorization, nondestructive initialization, per-unit/per-warehouse balances, transfers, idempotent retries, overdraw/backdating rejection, metadata revisions, history protection, formula escaping and private deployment handling. Browser tests at 360, 390, 768, 1366 and 1920 px use the same Apps Script module with an in-memory spreadsheet. They exercise forms, a lost-response retry, five-tab navigation, native Back, warehouse transfer and CSV downloads. Test data is never written to the real Spreadsheet.

Files under apps-script are Apps Script sources. The logo is an embedded optimized image asset generated for the Blueconnect family design. Drive document attachments and a custom domain are subsequent stages.
