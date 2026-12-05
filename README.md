# Blueconnect Gudang & Material

Fondasi aplikasi Gudang & Material dalam keluarga Blueconnect. Sumber Apps Script berada di `apps-script/`. Belum ada endpoint yang membuka data gudang atau melakukan transaksi stok.

## Konfigurasi satu kali

1. Aktifkan Apps Script API di https://script.google.com/home/usersettings pada akun pemilik proyek.
2. Buat repository secrets melalui Settings → Secrets and variables → Actions:
   - **APPS_SCRIPT_ID**: ID proyek Apps Script Gudang.
   - **CLASPRC_JSON**: isi file lokal `.clasprc.json` hasil clasp login, menggunakan akun yang memiliki akses ke proyek Gudang. Jangan kirim nilai ini ke chat atau commit ke repository.
   - **CLASP_DEPLOYMENT_ID**: opsional, ID deployment Web App setelah dibuat.
3. Actions → Deploy Gudang Apps Script → Run workflow. Sebelum push pertama, workflow menolak mengganti kode proyek lain yang belum dikenal. Setelah sumber berhasil tersinkron, perubahan sumber berikutnya dikirim otomatis.
4. Di Apps Script → Setelan proyek → Properti skrip, tambahkan **SPREADSHEET_ID** dengan ID Sheet Gudang. Jalankan **setupGudang** sekali dan berikan izin. Fungsi ini hanya memeriksa akses ke Sheet; tidak mengubah tab, baris, atau stok.
5. Halaman Web App sementara hanya untuk pemilik proyek. Login aplikasi, desain dan publikasi pengguna gudang akan disiapkan pada tahap selanjutnya. Jika deployment sudah dibuat, isi secret CLASP_DEPLOYMENT_ID agar workflow dapat memperbaruinya.

Tanpa secret deployment, sinkronisasi kode tetap berjalan, tetapi deployment Web App dilewati dengan pemberitahuan. Tanpa dua secret wajib, workflow berhenti dengan pesan konfigurasi. Workflow tidak mencetak kredensial, ID koneksi, atau isi kode remote. File otorisasi dan konfigurasi koneksi lokal diabaikan oleh Git.

## Rencana pengembangan

Desain mengikuti keluarga Blueconnect; login email/password mandiri; master material dan lokasi gudang; stok masuk/keluar dan kartu stok; dokumen Drive privat; penambahan kartu aplikasi ke Blueconnect Mobile setelah siap. Domain dan folder Drive belum ditentukan.
