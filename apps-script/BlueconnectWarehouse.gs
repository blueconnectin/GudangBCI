// BLUECONNECT_GUDANG_MANAGED_V1
/** Foundation only: no stock or account endpoints are exposed. */
function doGet(){return HtmlService.createHtmlOutputFromFile('WarehouseIndex').setTitle('Blueconnect Gudang & Material');}
function setupGudang(){
 const id=PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
 if(!id)throw new Error('Tambahkan SPREADSHEET_ID di Properti skrip terlebih dahulu.');
 const spreadsheet=SpreadsheetApp.openById(id);
 if(!spreadsheet)throw new Error('Spreadsheet belum dapat diakses.');
 console.log('Koneksi Spreadsheet Gudang berhasil. Tidak ada data yang diubah.');
}
