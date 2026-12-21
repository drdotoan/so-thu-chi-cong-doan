/**
 * Sổ Thu – Chi Công Đoàn Khoa — Google Apps Script backend (miễn phí)
 * ------------------------------------------------------------------
 * DÁN TOÀN BỘ FILE NÀY vào: Google Sheets > Extensions > Apps Script > Code.gs
 * 1) ĐỔI PIN_CODE ngay bên dưới (PIN dùng để đăng nhập trên GitHub Pages).
 * 2) Chạy hàm setupSheets() 1 lần (cấp quyền Sheets + Drive khi được hỏi).
 * 3) Deploy > New deployment > Web app: Execute as=Me, Who has access=Anyone
 *    -> copy "Web app URL" và dán vào ứng dụng trên GitHub Pages (nút ⚙️ Cài đặt).
 * Frontend gọi bằng POST text/plain (JSON) -> tránh lỗi CORS preflight của Apps Script.
 */

var PIN_CODE = '1234'; // <-- ĐỔI NGAY mã PIN này trước khi dùng thật
var FOLDER_NAME = 'CHUNG_TU_CONG_DOAN';
// ID của Google Sheet "Sổ Thu – Chi Công Đoàn Khoa" (để project Apps Script độc lập mở đúng file).
// Nếu dán code vào Apps Script gắn trực tiếp trong Sheet thì để trống '' — script sẽ dùng Sheet đang mở.
var SPREADSHEET_ID = '1gfG1qFYoA3lly0Fdy6sOp6jAHrOlMSFXU3NwZe5mQ28';

function ss_() {
  return SPREADSHEET_ID ? SpreadsheetApp.openById(SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
}

var HEADERS = {
  'DANH MỤC': ['Danh sách nhân viên', 'Người phụ trách', 'Nguồn thu', 'Loại chi', 'Ngày bắt đầu Kỳ 1'],
  'THU': ['Ngày', 'Nguồn thu', 'Bệnh nhân/người nộp', 'Nhân viên thực hiện', 'Nội dung/thủ thuật', 'Số tiền', 'Người nhận tiền', 'Link ảnh chứng từ', 'Ghi chú', 'Kỳ 14 ngày', 'Kiểm tra'],
  'CHI': ['Ngày', 'Loại chi', 'Người nhận tiền', 'Nội dung chi', 'Số tiền', 'Người chi', 'Link ảnh hóa đơn/ký nhận', 'Ghi chú', 'Kỳ 14 ngày', 'Kiểm tra']
};

/* ============ Xử lý yêu cầu ============ */
function doPost(e) {
  try {
    var req = JSON.parse(e.postData.contents || '{}');
    if (req.pin !== PIN_CODE) return json_({ ok: false, error: 'Sai mã PIN' });
    setupSheets();
    var data = null, linkAnh = '';
    switch (req.action) {
      case 'verifyPin':
        return json_({ ok: true });
      case 'getData':
        return json_({ ok: true, data: getData_() });
      case 'addThu':
        linkAnh = uploadIfAny_(req.data && req.data.image);
        appendThu_(req.data || {}, linkAnh);
        return json_({ ok: true, linkAnh: linkAnh });
      case 'addChi':
        linkAnh = uploadIfAny_(req.data && req.data.image);
        appendChi_(req.data || {}, linkAnh);
        return json_({ ok: true, linkAnh: linkAnh });
      case 'uploadImage':
        return json_({ ok: true, linkAnh: uploadIfAny_(req.file) });
      default:
        return json_({ ok: false, error: 'action không hợp lệ: ' + req.action });
    }
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

function doGet(e) { // tiện kiểm tra nhanh trên trình duyệt: ?pin=...&action=getData
  try {
    var p = (e && e.parameter) || {};
    if (p.pin !== PIN_CODE) return json_({ ok: false, error: 'Sai mã PIN' });
    setupSheets();
    return json_({ ok: true, data: getData_() });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* ============ Tạo tab + dữ liệu mẫu nếu chưa có ============ */
function setupSheets() {
  var ss = ss_();
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    Object.keys(HEADERS).forEach(function (name) {
      var sh = ss.getSheetByName(name) || ss.insertSheet(name);
      var headers = HEADERS[name];
      var range = sh.getRange(1, 1, 1, headers.length);
      if (!sh.getRange('A1').getValue()) range.setValues([headers]);
      range.setFontWeight('bold').setBackground('#0f766e').setFontColor('#ffffff');
      sh.setFrozenRows(1);
    });

    var dm = ss.getSheetByName('DANH MỤC');
    if (!dm.getRange('E2').getValue()) {
      dm.getRange('E1').setValue('Ngày bắt đầu Kỳ 1').setFontWeight('bold');
      dm.getRange('E2').setValue(new Date()).setNumberFormat('yyyy-mm-dd');
    }
    if (!dm.getRange('A2').getValue()) { // dữ liệu mẫu — sửa/xóa tùy ý trong Sheets
      var ex = {
        A: ['Nguyễn Văn A', 'Trần Thị B', 'Lê Văn C', 'Phạm Thị D'],
        B: ['Thủ quỹ (đổi tên)', 'Phụ trách 2 (đổi tên)', 'Phụ trách 3 (đổi tên)'],
        C: ['Bệnh nhân cảm ơn', 'Thủ thuật', 'Khác'],
        D: ['Tiêu dùng khoa', 'Chi thủ thuật cho nhân viên', 'Khác']
      };
      Object.keys(ex).forEach(function (col) {
        dm.getRange(col + '2:' + col + (ex[col].length + 1)).setValues(ex[col].map(function (v) { return [v]; }));
      });
    }
    // Định dạng cột tiền + ngày cho THU/CHI
    [['THU', 'F'], ['CHI', 'E']].forEach(function (p) {
      var sh = ss.getSheetByName(p[0]);
      sh.getRange(p[1] + '2:' + p[1] + '1000').setNumberFormat('#,##0');
      sh.getRange('A2:A1000').setNumberFormat('yyyy-mm-dd');
    });
  } finally { lock.releaseLock(); }
}

/* ============ Đọc dữ liệu cho frontend ============ */
function getData_() {
  var ss = ss_();
  var dm = rows_(ss.getSheetByName('DANH MỤC'));
  var col = function (i) { return dm.map(function (r) { return r[i]; }).filter(function (v) { return v !== '' && v != null; }); };
  var thu = rows_(ss.getSheetByName('THU')).map(function (r) {
    return { ngay: r[0], nguonThu: r[1], benhNhan: r[2], nhanVien: r[3], noiDung: r[4], soTien: Number(r[5]) || 0, nguoiNhan: r[6], linkAnh: r[7], ghiChu: r[8], ky: r[9], kiemTra: r[10] };
  }).filter(function (r) { return r.ngay !== '' && r.ngay != null; });
  var chi = rows_(ss.getSheetByName('CHI')).map(function (r) {
    return { ngay: r[0], loaiChi: r[1], nguoiNhan: r[2], noiDung: r[3], soTien: Number(r[4]) || 0, nguoiChi: r[5], linkAnh: r[6], ghiChu: r[7], ky: r[8], kiemTra: r[9] };
  }).filter(function (r) { return r.ngay !== '' && r.ngay != null; });
  return {
    danhMuc: {
      nhanVien: col(0), phuTrach: col(1),
      nguonThu: col(2).length ? col(2) : HEADERS['DANH MỤC'] && ['Bệnh nhân cảm ơn', 'Thủ thuật', 'Khác'],
      loaiChi: col(3).length ? col(3) : ['Tiêu dùng khoa', 'Chi thủ thuật cho nhân viên', 'Khác'],
      ngayBatDauKy1: ss.getSheetByName('DANH MỤC').getRange('E2').getValue()
    },
    thu: thu, chi: chi
  };
}

function rows_(sh) {
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues();
}

/* ============ Ghi khoản mới (kèm công thức Kỳ + Kiểm tra) ============ */
function appendThu_(d, linkAnh) {
  var sh = ss_().getSheetByName('THU');
  var r = sh.getLastRow() + 1;
  sh.getRange(r, 1, 1, 11).setValues([[
    parseDate_(d.ngay), d.nguonThu || '', d.benhNhan || '', d.nhanVien || '', d.noiDung || '',
    Number(d.soTien) || 0, d.nguoiNhan || '', linkAnh || '', d.ghiChu || '',
    '=IF(A' + r + '="","", "Kỳ " & (INT((A' + r + " - 'DANH MỤC'!$E$2)/14)+1))",
    '=IF(A' + r + '="","",IF(F' + r + '="","⚠ Thiếu tiền",IF(H' + r + '="","⚠ Thiếu ảnh","OK")))'
  ]]);
  sh.getRange(r, 1).setNumberFormat('yyyy-mm-dd');
  sh.getRange(r, 6).setNumberFormat('#,##0');
}

function appendChi_(d, linkAnh) {
  var sh = ss_().getSheetByName('CHI');
  var r = sh.getLastRow() + 1;
  sh.getRange(r, 1, 1, 10).setValues([[
    parseDate_(d.ngay), d.loaiChi || '', d.nguoiNhan || '', d.noiDung || '',
    Number(d.soTien) || 0, d.nguoiChi || '', linkAnh || '', d.ghiChu || '',
    '=IF(A' + r + '="","", "Kỳ " & (INT((A' + r + " - 'DANH MỤC'!$E$2)/14)+1))",
    '=IF(A' + r + '="","",IF(E' + r + '="","⚠ Thiếu tiền",IF(G' + r + '="","⚠ Thiếu ảnh hóa đơn","OK")))'
  ]]);
  sh.getRange(r, 1).setNumberFormat('yyyy-mm-dd');
  sh.getRange(r, 5).setNumberFormat('#,##0');
}

function parseDate_(s) {
  var d = s ? new Date(s) : new Date();
  return isNaN(d) ? new Date() : d;
}

/* ============ Upload ảnh base64 lên Drive: CHUNG_TU_CONG_DOAN ============ */
function uploadIfAny_(image) {
  if (!image || !image.base64) return '';
  var folder = getFolder_();
  var bytes = Utilities.base64Decode(image.base64.replace(/^data:[^,]+,/, ''));
  var name = (image.name || 'chung_tu') + '_' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd_HHmmss');
  var file = folder.createFile(Utilities.newBlob(bytes, image.mime || MimeType.JPEG, name));
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return file.getUrl();
}

function getFolder_() {
  var it = DriveApp.getFoldersByName(FOLDER_NAME);
  return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER_NAME);
}
