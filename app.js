/* Sổ Thu – Chi Công Đoàn Khoa — Vanilla JS, không build step.
   Backend: Google Apps Script (Code.gs) qua POST text/plain JSON để tránh lỗi CORS preflight.
   Chưa cấu hình API URL -> chế độ DEMO (dữ liệu lưu localStorage, PIN demo = 1234). */
'use strict';
const $ = id => document.getElementById(id);
const LS_API = 'ctcd_api_url', LS_PIN = 'ctcd_pin', LS_DEMO = 'ctcd_demo_v1';
// Web App URL của Code.gs đã deploy (để trống '' nếu muốn mặc định chạy DEMO).
// URL này không phải mật khẩu — bảo vệ thật sự là PIN kiểm tra ở server (Code.gs).
const DEFAULT_API_URL = 'https://script.google.com/macros/s/AKfycbwJI94LyxizNuguJsXstMqL5KTrdBDPtMiVJ5vW5a2Yqeo2SKvrqOtUvN6lxznyHkG7/exec';
let API_URL = (localStorage.getItem(LS_API) || DEFAULT_API_URL).trim();
let PIN = localStorage.getItem(LS_PIN) || '';
let DB = null;               // {danhMuc:{nhanVien,phuTrach,nguonThu,loaiChi,ngayBatDauKy1}, thu:[], chi:[]}
let thuAnhData = null, chiAnhData = null;  // {base64,mime,name} sau khi nén ảnh

const TABS = [
  { id: 'tongquan', icon: '📊', label: 'Tổng quan' },
  { id: 'nhapthu',  icon: '➕', label: 'Nhập Thu' },
  { id: 'nhapchi',  icon: '➖', label: 'Nhập Chi' },
  { id: 'tracuu',   icon: '🔍', label: 'Tra cứu' },
];

/* ---------- Tiện ích tiền / ngày / kỳ 14 ngày ---------- */
const fmtMoney = n => (Number(n) || 0).toLocaleString('vi-VN') + ' ₫';
const parseMoney = s => { const d = String(s || '').replace(/[^\d]/g, ''); return d ? parseInt(d, 10) : 0; };
const dstr = d => { const p = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };
const todayStr = () => dstr(new Date());
const parseDate = s => { if (!s) return null; const d = (s instanceof Date) ? s : new Date(s); return isNaN(d) ? null : d; };
function normDate(s) { // Sheets có thể trả Date ISO hoặc chuỗi dd/mm/yyyy
  if (!s) return '';
  if (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = parseDate(s); return d ? dstr(d) : String(s);
}
function periodOf(dateStr, startStr) {
  const start = parseDate(startStr || DB.danhMuc.ngayBatDauKy1), d = parseDate(dateStr);
  if (!start || !d) return { index: 0, label: '—', from: '', to: '' };
  const MS = 864e5, idx = Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())) / MS / 14);
  const from = new Date(start); from.setDate(start.getDate() + idx * 14);
  const to = new Date(from); to.setDate(from.getDate() + 13);
  return { index: idx, label: 'Kỳ ' + (idx + 1), from: dstr(from), to: dstr(to) };
}
function toast(msg, ms) {
  const t = $('toast'); t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.add('hidden'), ms || 3500);
}
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

/* ---------- Gọi Apps Script (POST text/plain, không preflight) ---------- */
async function api(action, payload) {
  if (!API_URL) throw new Error('Chưa cấu hình URL backend (chế độ demo).');
  const res = await fetch(API_URL, {
    method: 'POST', redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(Object.assign({ action, pin: PIN }, payload || {})),
  });
  const j = await res.json();
  if (!j.ok) throw new Error(j.error || 'Lỗi không xác định từ server.');
  return j;
}

/* ---------- Dữ liệu demo (khi chưa có API URL) ---------- */
function demoDB() {
  try { const l = localStorage.getItem(LS_DEMO); if (l) return JSON.parse(l); } catch (e) {}
  const t = new Date(), ago = n => { const d = new Date(t); d.setDate(t.getDate() - n); return dstr(d); };
  const start = ago(20); // hôm nay đang ở Kỳ 2
  return {
    danhMuc: {
      nhanVien: ['Nguyễn Văn A', 'Trần Thị B', 'Lê Văn C', 'Phạm Thị D'],
      phuTrach: ['Thủ quỹ (mẫu)', 'Phụ trách 2 (mẫu)', 'Phụ trách 3 (mẫu)'],
      nguonThu: ['Bệnh nhân cảm ơn', 'Thủ thuật', 'Khác'],
      loaiChi: ['Tiêu dùng khoa', 'Chi thủ thuật cho nhân viên', 'Khác'],
      ngayBatDauKy1: start,
    },
    thu: [
      { ngay: ago(18), nguonThu: 'Thủ thuật', benhNhan: 'BN1023', nhanVien: 'Trần Thị B', noiDung: 'Thủ thuật mẫu 1', soTien: 500000, nguoiNhan: 'Thủ quỹ (mẫu)', linkAnh: '', ghiChu: 'Demo', ky: '', kiemTra: '' },
      { ngay: ago(3), nguonThu: 'Bệnh nhân cảm ơn', benhNhan: 'Nguyễn H.', nhanVien: '', noiDung: 'BN cảm ơn khoa', soTien: 1000000, nguoiNhan: 'Thủ quỹ (mẫu)', linkAnh: '', ghiChu: 'Demo', ky: '', kiemTra: '' },
    ],
    chi: [
      { ngay: ago(2), loaiChi: 'Chi thủ thuật cho nhân viên', nguoiNhan: 'Trần Thị B', noiDung: 'Chi thủ thuật mẫu', soTien: 300000, nguoiChi: 'Thủ quỹ (mẫu)', linkAnh: '', ghiChu: 'Demo — thiếu ảnh', ky: '', kiemTra: '' },
      { ngay: ago(1), loaiChi: 'Tiêu dùng khoa', nguoiNhan: '', noiDung: 'Mua vật tư tiêu dùng (mẫu)', soTien: 200000, nguoiChi: 'Phụ trách 2 (mẫu)', linkAnh: '', ghiChu: 'Demo — thiếu ảnh', ky: '', kiemTra: '' },
    ],
  };
}
function saveDemo() { try { localStorage.setItem(LS_DEMO, JSON.stringify(DB)); } catch (e) {} }

/* ---------- Nạp dữ liệu ---------- */
async function loadData(showToast) {
  if (API_URL) {
    const j = await api('getData');
    DB = j.data;
    $('apiBadge').textContent = 'Đã kết nối Google Sheets';
  } else {
    DB = demoDB();
    $('apiBadge').textContent = 'Chế độ DEMO — dán Web App URL ở ⚙️ để đồng bộ Google Sheets';
  }
  DB.thu.forEach(r => { r.ngay = normDate(r.ngay); r.soTien = Number(r.soTien) || 0; });
  DB.chi.forEach(r => { r.ngay = normDate(r.ngay); r.soTien = Number(r.soTien) || 0; });
  DB.danhMuc.ngayBatDauKy1 = normDate(DB.danhMuc.ngayBatDauKy1) || todayStr();
  fillForms(); renderAll();
  if (showToast) toast('Đã tải dữ liệu mới nhất.');
}
function opts(arr, first) {
  const o = first ? '<option value="">' + esc(first) + '</option>' : '';
  return o + (arr || []).map(v => '<option value="' + esc(v) + '">' + esc(v) + '</option>').join('');
}
function fillForms() {
  const dm = DB.danhMuc;
  $('thuNguon').innerHTML = opts(dm.nguonThu);
  $('chiLoai').innerHTML = opts(dm.loaiChi);
  $('thuNhanVien').innerHTML = opts(dm.nhanVien, '— Chọn nhân viên —');
  $('thuNguoiNhan').innerHTML = opts(dm.phuTrach, '— Chọn người phụ trách —');
  $('chiNguoiChi').innerHTML = opts(dm.phuTrach, '— Chọn người phụ trách —');
  $('chiNguoiNhan').innerHTML = opts(dm.nhanVien, '— Chọn nhân viên —');
  // Bộ lọc nhân viên = nhân viên + người phụ trách + người xuất hiện trong lịch sử
  const names = [...new Set([...(dm.nhanVien || []), ...(dm.phuTrach || []),
    ...DB.thu.map(r => r.nhanVien), ...DB.chi.map(r => r.nguoiNhan || r.nguoiChi)].filter(Boolean))];
  const cur = $('fNhanVien').value;
  $('fNhanVien').innerHTML = opts(names, 'Tất cả nhân viên');
  if (names.includes(cur)) $('fNhanVien').value = cur;
  // Bộ lọc kỳ
  const kys = [...new Set([...DB.thu, ...DB.chi].map(r => periodOf(r.ngay).label))].filter(x => x !== '—');
  const curK = $('fKy').value;
  $('fKy').innerHTML = opts(kys.sort(), 'Tất cả kỳ');
  if (kys.includes(curK)) $('fKy').value = curK;
  toggleThuNV(); toggleChiNN();
}

/* ---------- Tổng quan ---------- */
function renderDashboard() {
  const tThu = DB.thu.reduce((s, r) => s + r.soTien, 0), tChi = DB.chi.reduce((s, r) => s + r.soTien, 0);
  $('statThu').textContent = fmtMoney(tThu);
  $('statChi').textContent = fmtMoney(tChi);
  $('statDu').textContent = fmtMoney(tThu - tChi);
  $('statDu').className = 'font-extrabold text-base sm:text-2xl mt-1 break-words ' + (tThu - tChi < 0 ? 'text-rose-700' : 'text-teal-700');
  const map = {};
  const add = (r, k) => { const p = periodOf(r.ngay); (map[p.index] = map[p.index] || { p, thu: 0, chi: 0 })[k] += r.soTien; };
  DB.thu.forEach(r => add(r, 'thu')); DB.chi.forEach(r => add(r, 'chi'));
  if (!Object.keys(map).length) { const p = periodOf(todayStr()); map[p.index] = { p, thu: 0, chi: 0 }; }
  let cum = 0;
  $('periodBody').innerHTML = Object.values(map).sort((a, b) => a.p.index - b.p.index).map(o => {
    const diff = o.thu - o.chi; cum += diff;
    return '<tr class="border-b last:border-0"><td class="py-2.5 pr-2"><b>' + esc(o.p.label) + '</b><br><span class="text-xs text-slate-400">' + esc(o.p.from) + ' → ' + esc(o.p.to) + '</span></td>'
      + '<td class="py-2.5 pr-2 text-right text-emerald-700 font-semibold">' + fmtMoney(o.thu) + '</td>'
      + '<td class="py-2.5 pr-2 text-right text-rose-700 font-semibold">' + fmtMoney(o.chi) + '</td>'
      + '<td class="py-2.5 pr-2 text-right font-semibold ' + (diff < 0 ? 'text-rose-700' : 'text-slate-700') + '">' + fmtMoney(diff) + '</td>'
      + '<td class="py-2.5 text-right font-bold">' + fmtMoney(cum) + '</td></tr>';
  }).join('');
  $('dashPeriodNote').textContent = 'Kỳ 1 bắt đầu từ ' + DB.danhMuc.ngayBatDauKy1 + ' (Sửa ô E2 trong tab DANH MỤC của Google Sheets nếu cần). Hôm nay thuộc ' + periodOf(todayStr()).label + '.';
}

/* ---------- Tra cứu / Lịch sử ---------- */
function filteredHistory() {
  const nv = $('fNhanVien').value, loai = $('fLoai').value, ky = $('fKy').value, q = $('fSearch').value.trim().toLowerCase();
  const matchQ = r => !q || [r.ngay, r.nd, r.doiTuong, r.noiDung, r.ghiChu, r.nguoiNhan, r.nhanVien, r.nguoiChi, r.loai].join(' ').toLowerCase().includes(q);
  let rows = [];
  if (loai !== 'CHI') DB.thu.forEach(r => rows.push({ ...r, type: 'THU', loai: r.nguonThu, doiTuong: r.nhanVien || r.benhNhan || '—', nd: r.noiDung }));
  if (loai !== 'THU') DB.chi.forEach(r => rows.push({ ...r, type: 'CHI', loai: r.loaiChi, doiTuong: r.nguoiNhan || 'Tiêu dùng khoa', nd: r.noiDung }));
  rows = rows.filter(r => (!nv || [r.nhanVien, r.nguoiNhan, r.nguoiChi].includes(nv)) && (!ky || periodOf(r.ngay).label === ky) && matchQ(r));
  return rows.sort((a, b) => String(b.ngay).localeCompare(String(a.ngay)));
}
function chungTuCell(r) {
  const miss = !r.linkAnh;
  return (r.linkAnh ? '<a class="btn-view" target="_blank" rel="noopener" href="' + esc(r.linkAnh) + '">Xem ảnh</a> '
    : '<span class="badge-miss">Thiếu chứng từ</span> ');
}
function renderHistory() {
  const rows = filteredHistory();
  const sumThu = rows.filter(r => r.type === 'THU').reduce((s, r) => s + r.soTien, 0);
  const sumChi = rows.filter(r => r.type === 'CHI').reduce((s, r) => s + r.soTien, 0);
  $('countInfo').innerHTML = 'Hiển thị <b>' + rows.length + '</b> khoản · Thu <b class="text-emerald-700">' + fmtMoney(sumThu) + '</b> · Chi <b class="text-rose-700">' + fmtMoney(sumChi) + '</b>';
  const nv = $('fNhanVien').value, box = $('filterChiTheoNV');
  if (nv) {
    const chiNV = DB.chi.filter(r => r.nguoiNhan === nv).reduce((s, r) => s + r.soTien, 0);
    box.textContent = 'Tổng đã chi cho ' + nv + ': ' + fmtMoney(chiNV);
    box.classList.remove('hidden');
  } else box.classList.add('hidden');

  $('historyCards').innerHTML = rows.map(r => {
    const p = periodOf(r.ngay), miss = !r.linkAnh;
    return '<article class="bg-white rounded-2xl shadow p-3 ' + (miss ? 'border-l-4 border-red-500' : '') + '">'
      + '<div class="flex items-center gap-2 mb-1"><span class="font-bold text-xs px-2 py-0.5 rounded-full ' + (r.type === 'THU' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800') + '">' + r.type + '</span>'
      + '<span class="text-xs text-slate-500">' + esc(r.ngay) + ' · ' + esc(p.label) + '</span>'
      + (miss ? '<span class="badge-miss ml-auto">Thiếu ảnh</span>' : '<span class="badge-ok ml-auto">Có chứng từ</span>') + '</div>'
      + '<p class="font-semibold">' + esc(r.nd || r.loai || '—') + '</p>'
      + '<p class="text-sm text-slate-600">' + esc(r.loai) + (r.doiTuong ? ' · ' + esc(r.doiTuong) : '') + (r.ghiChu ? ' · ' + esc(r.ghiChu) : '') + '</p>'
      + '<div class="flex items-end justify-between mt-2"><span class="font-extrabold text-lg ' + (r.type === 'THU' ? 'text-emerald-700' : 'text-rose-700') + '">' + fmtMoney(r.soTien) + '</span>' + chungTuCell(r) + '</div></article>';
  }).join('');
  $('historyTableBody').innerHTML = rows.map(r => {
    const miss = !r.linkAnh;
    return '<tr class="border-b ' + (miss ? 'bg-red-50/50' : '') + '"><td class="px-4 py-2.5 whitespace-nowrap">' + esc(r.ngay) + '</td>'
      + '<td class="px-4 py-2.5"><span class="font-bold text-xs px-2 py-0.5 rounded-full ' + (r.type === 'THU' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800') + '">' + r.type + '</span></td>'
      + '<td class="px-4 py-2.5">' + esc(r.doiTuong) + '</td><td class="px-4 py-2.5">' + esc(r.nd || r.loai) + '<br><span class="text-xs text-slate-400">' + esc(r.loai) + (r.ghiChu ? ' · ' + r.ghiChu : '') + '</span></td>'
      + '<td class="px-4 py-2.5 whitespace-nowrap">' + esc(periodOf(r.ngay).label) + '</td>'
      + '<td class="px-4 py-2.5 text-right font-bold ' + (r.type === 'THU' ? 'text-emerald-700' : 'text-rose-700') + '">' + fmtMoney(r.soTien) + '</td>'
      + '<td class="px-4 py-2.5">' + chungTuCell(r) + '</td></tr>';
  }).join('');
  $('emptyState').classList.toggle('hidden', rows.length > 0);
}
function renderAll() { renderDashboard(); renderHistory(); }

/* ---------- Ảnh: đọc + nén trước khi gửi base64 ---------- */
function fileToData(file) {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const max = 1600, k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      res({ base64: c.toDataURL('image/jpeg', 0.85).split(',')[1], mime: 'image/jpeg', name: file.name.replace(/\.[^.]+$/, '') + '.jpg', preview: c.toDataURL('image/jpeg', 0.6) });
    };
    img.onerror = () => { // file không phải ảnh hiển thị được (vd PDF): đọc thô
      const fr = new FileReader();
      fr.onload = () => res({ base64: String(fr.result).split(',')[1], mime: file.type || 'application/octet-stream', name: file.name, preview: '' });
      fr.onerror = rej; fr.readAsDataURL(file);
    };
    img.src = url;
  });
}
function bindImage(inputId, nameId, prevId, set) {
  $(inputId).addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const d = await fileToData(f); set(d);
      $(nameId).textContent = '✓ ' + d.name;
      if (d.preview) { const p = $(prevId); p.src = d.preview; p.classList.remove('hidden'); }
      if (inputId === 'chiAnh') $('chiAnhWarn').classList.add('hidden');
    } catch (err) { toast('Không đọc được ảnh: ' + err.message); }
  });
}
function resetImage(inputId, nameId, prevId, set, defText) {
  $(inputId).value = ''; set(null); $(nameId).textContent = defText; $(prevId).classList.add('hidden');
}

/* ---------- Điều kiện hiển thị trường phụ thuộc ---------- */
function toggleThuNV() {
  const isTT = $('thuNguon').value === 'Thủ thuật';
  $('thuNhanVienWrap').classList.toggle('hidden', !isTT);
  $('thuNhanVienWrap').classList.toggle('block', isTT);
  $('thuNhanVien').required = isTT;
}
function toggleChiNN() {
  const isTD = $('chiLoai').value === 'Tiêu dùng khoa';
  $('chiNguoiNhanWrap').classList.toggle('hidden', isTD);
  if (isTD) $('chiNguoiNhan').value = '';
}

/* ---------- Lưu Thu / Chi ---------- */
async function submitThu(e) {
  e.preventDefault();
  const data = {
    ngay: $('thuNgay').value, nguonThu: $('thuNguon').value, benhNhan: $('thuBenhNhan').value.trim(),
    nhanVien: $('thuNguon').value === 'Thủ thuật' ? $('thuNhanVien').value : '',
    noiDung: $('thuNoiDung').value.trim(), soTien: parseMoney($('thuTien').value),
    nguoiNhan: $('thuNguoiNhan').value, ghiChu: $('thuGhiChu').value.trim(), image: thuAnhData,
  };
  if (!data.soTien) return toast('Nhập số tiền hợp lệ.');
  const btn = $('thuSubmit'); btn.disabled = true; btn.textContent = 'Đang lưu…';
  try {
    let link = '';
    if (API_URL) { const j = await api('addThu', { data }); link = j.linkAnh || ''; }
    else if (data.image) link = '(demo) ảnh: ' + data.image.name;
    DB.thu.push({ ...data, linkAnh: link }); if (!API_URL) saveDemo();
    e.target.reset(); $('thuNgay').value = todayStr(); resetImage('thuAnh', 'thuAnhName', 'thuAnhPreview', v => thuAnhData = v, 'Chạm để chụp / chọn ảnh chứng từ');
    fillForms(); renderAll(); toast('✓ Đã lưu khoản Thu ' + fmtMoney(data.soTien)); switchTab('tracuu');
  } catch (err) { toast('Lỗi lưu Thu: ' + err.message, 5000); }
  finally { btn.disabled = false; btn.textContent = 'Lưu khoản Thu'; }
}
async function submitChi(e) {
  e.preventDefault();
  const data = {
    ngay: $('chiNgay').value, loaiChi: $('chiLoai').value,
    nguoiNhan: $('chiLoai').value === 'Tiêu dùng khoa' ? '' : $('chiNguoiNhan').value,
    noiDung: $('chiNoiDung').value.trim(), soTien: parseMoney($('chiTien').value),
    nguoiChi: $('chiNguoiChi').value, ghiChu: $('chiGhiChu').value.trim(), image: chiAnhData,
  };
  if (!data.soTien) return toast('Nhập số tiền hợp lệ.');
  if (!data.image && !confirm('Chưa đính kèm ảnh hóa đơn/ký nhận.\nKhoản chi sẽ bị đánh dấu “Thiếu chứng từ”.\nVẫn lưu chứ?')) return;
  const btn = $('chiSubmit'); btn.disabled = true; btn.textContent = 'Đang lưu…';
  try {
    let link = '';
    if (API_URL) { const j = await api('addChi', { data }); link = j.linkAnh || ''; }
    else if (data.image) link = '(demo) ảnh: ' + data.image.name;
    DB.chi.push({ ...data, linkAnh: link }); if (!API_URL) saveDemo();
    e.target.reset(); $('chiNgay').value = todayStr();
    resetImage('chiAnh', 'chiAnhName', 'chiAnhPreview', v => chiAnhData = v, 'Chạm để chụp / chọn ảnh hóa đơn hoặc ký nhận');
    $('chiAnhWarn').classList.remove('hidden');
    fillForms(); renderAll(); toast('✓ Đã lưu khoản Chi ' + fmtMoney(data.soTien)); switchTab('tracuu');
  } catch (err) { toast('Lỗi lưu Chi: ' + err.message, 5000); }
  finally { btn.disabled = false; btn.textContent = 'Lưu khoản Chi'; }
}

/* ---------- Đăng nhập PIN / Đăng xuất ---------- */
async function tryLogin() {
  const pin = $('pinInput').value.trim();
  $('pinError').classList.add('hidden');
  if (!pin) return;
  if (API_URL) {
    const old = PIN; PIN = pin; // api() đính PIN hiện tại vào payload
    try { await api('verifyPin', {}); }
    catch (e) { PIN = old; $('pinError').textContent = 'Sai mã PIN (hoặc lỗi kết nối tới Apps Script).'; $('pinError').classList.remove('hidden'); return; }
  } else if (pin !== '1234') { $('pinError').textContent = 'PIN demo là 1234. Đổi PIN thật trong Code.gs (biến PIN_CODE).'; $('pinError').classList.remove('hidden'); return; }
  PIN = pin; localStorage.setItem(LS_PIN, pin);
  await unlock();
}
async function unlock() {
  $('lockScreen').classList.add('hidden'); $('appMain').classList.remove('hidden');
  try { await loadData(false); } catch (e) { toast('Không tải được dữ liệu: ' + e.message + ' — kiểm tra lại Web App URL ở ⚙️', 6000); DB = demoDB(); fillForms(); renderAll(); }
}
function logout() { localStorage.removeItem(LS_PIN); PIN = ''; $('appMain').classList.add('hidden'); $('lockScreen').classList.remove('hidden'); $('pinInput').value = ''; $('pinInput').focus(); }

/* ---------- Điều hướng 4 tab ---------- */
function switchTab(id) {
  // Form Thu/Chi nằm ngay trong tab Tổng quan: bấm tab Nhập Thu/Chi -> hiện Tổng quan rồi cuộn tới form đó
  const panel = (id === 'nhapthu' || id === 'nhapchi') ? 'tongquan' : id;
  TABS.forEach(t => {
    const el = $('tab-' + t.id);
    if (el) el.classList.toggle('hidden', t.id !== panel);
  });
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === id));
  if (id === 'nhapthu' || id === 'nhapchi') {
    const f = $(id === 'nhapchi' ? 'formChi' : 'formThu');
    setTimeout(() => f && f.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  } else window.scrollTo({ top: 0 });
}
function buildNav() {
  const mk = desktop => TABS.map(t => '<button type="button" class="nav-btn' + (desktop ? '' : '') + '" data-tab="' + t.id + '"><span class="ic">' + t.icon + '</span><span>' + t.label + '</span></button>').join('');
  $('bottomNav').innerHTML = mk(false); $('topNav').innerHTML = mk(true);
  document.querySelectorAll('.nav-btn').forEach(b => b.addEventListener('click', () => switchTab(b.dataset.tab)));
}

/* ---------- Khởi tạo ---------- */
document.addEventListener('DOMContentLoaded', () => {
  // Đưa form Thu/Chi vào ngay tab Tổng quan (bỏ 2 section tab riêng)
  const tongquan = $('tab-tongquan');
  const grid = document.createElement('div');
  grid.className = 'grid lg:grid-cols-2 gap-4 mt-4 items-start';
  ['formThu', 'formChi'].forEach(fid => {
    const f = $(fid);
    f.classList.remove('max-w-2xl', 'mx-auto');
    const wrap = document.createElement('div');
    wrap.appendChild(f); grid.appendChild(wrap);
  });
  tongquan.appendChild(grid);
  ['tab-nhapthu', 'tab-nhapchi'].forEach(id => { const s = $(id); if (s) s.remove(); });
  buildNav();
  $('thuNgay').value = todayStr(); $('chiNgay').value = todayStr();
  $('thuTien').addEventListener('input', e => e.target.value = e.target.value.replace(/[^\d]/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.'));
  $('chiTien').addEventListener('input', e => e.target.value = e.target.value.replace(/[^\d]/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.'));
  $('thuNguon').addEventListener('change', toggleThuNV);
  $('chiLoai').addEventListener('change', toggleChiNN);
  bindImage('thuAnh', 'thuAnhName', 'thuAnhPreview', v => thuAnhData = v);
  bindImage('chiAnh', 'chiAnhName', 'chiAnhPreview', v => chiAnhData = v);
  $('formThu').addEventListener('submit', submitThu);
  $('formChi').addEventListener('submit', submitChi);
  ['fNhanVien', 'fLoai', 'fKy'].forEach(id => $(id).addEventListener('change', renderHistory));
  $('fSearch').addEventListener('input', renderHistory);
  $('pinBtn').addEventListener('click', tryLogin);
  $('pinInput').addEventListener('keydown', e => { if (e.key === 'Enter') tryLogin(); });
  $('btnLogout').addEventListener('click', logout);
  $('btnRefresh').addEventListener('click', () => loadData(true).catch(e => toast('Lỗi tải dữ liệu: ' + e.message, 5000)));
  $('btnSettings').addEventListener('click', () => { $('apiUrlInput').value = API_URL; $('settingsModal').classList.remove('hidden'); });
  $('btnCloseSettings').addEventListener('click', () => $('settingsModal').classList.add('hidden'));
  $('btnSaveApi').addEventListener('click', async () => {
    API_URL = $('apiUrlInput').value.trim(); localStorage.setItem(LS_API, API_URL);
    $('settingsModal').classList.add('hidden');
    if (API_URL) { try { await loadData(false); toast('✓ Đã kết nối Google Sheets.'); } catch (e) { toast('Kết nối thất bại: ' + e.message, 6000); } }
    else { DB = demoDB(); fillForms(); renderAll(); $('apiBadge').textContent = 'Chế độ DEMO'; toast('Đã chuyển về chế độ demo.'); }
  });
  switchTab('tongquan');
  if (PIN) unlock(); else $('pinInput').focus();
});
