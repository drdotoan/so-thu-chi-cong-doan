# 📒 Sổ Thu – Chi Công Đoàn Khoa

Ứng dụng web tĩnh (HTML + TailwindCSS qua CDN + Vanilla JavaScript) để ghi thu/chi của công đoàn khoa,
đồng bộ với **Google Sheets** (lưu sổ) và **Google Drive** (lưu ảnh chứng từ/hóa đơn) qua backend miễn phí
**Google Apps Script** (`Code.gs`). Chạy tốt trên điện thoại và máy tính; deploy bằng GitHub Pages.

## Cấu trúc file

| File | Vai trò |
|---|---|
| `index.html` | Giao diện: khóa PIN, 4 tab (Tổng quan / Nhập Thu / Nhập Chi / Tra cứu) |
| `style.css` | CSS bổ trợ (điều hướng dưới trên mobile, badge, input) |
| `app.js` | Logic: PIN (localStorage), kỳ 14 ngày, chụp/nén ảnh, gọi Apps Script |
| `Code.gs` | Backend Google Apps Script: tạo tab, đọc/ghi Sheets, upload ảnh lên Drive |
| `README.md` | Tài liệu này |

## Cấu trúc Google Sheets (tự tạo khi chạy `setupSheets()`)

- **`DANH MỤC`** — A: Danh sách nhân viên · B: 3 người phụ trách · C: Nguồn thu · D: Loại chi · **E2: Ngày bắt đầu Kỳ 1** (mỗi kỳ 14 ngày, sửa trực tiếp tại ô này).
- **`THU`** — A Ngày | B Nguồn thu | C Bệnh nhân/người nộp (mã BN/viết tắt) | D Nhân viên thực hiện | E Nội dung/thủ thuật | F Số tiền | G Người nhận tiền | H Link ảnh chứng từ | I Ghi chú | J Kỳ 14 ngày *(công thức)* | K Kiểm tra *(công thức)*
- **`CHI`** — A Ngày | B Loại chi | C Người nhận tiền (trống nếu chi tiêu dùng) | D Nội dung chi | E Số tiền | F Người chi (phụ trách) | G Link ảnh hóa đơn/ký nhận | H Ghi chú | I Kỳ 14 ngày *(công thức)* | J Kiểm tra *(công thức)*

Ảnh chứng từ được lưu vào thư mục Drive **`CHUNG_TU_CONG_DOAN`** (tự tạo nếu chưa có, quyền “ai có link đều xem được”).

Bảo mật: màn hình khóa bằng **PIN cấu hình trong `Code.gs`** (`PIN_CODE`, mặc định `1234` — **đổi ngay trước khi dùng thật**).
Trạng thái đăng nhập lưu ở `localStorage`, có nút **Đăng xuất**. Frontend gửi POST dạng `text/plain` JSON để tránh lỗi CORS preflight của Apps Script.

Chưa cấu hình backend thì app chạy **chế độ DEMO** (PIN `1234`, dữ liệu mẫu lưu trong localStorage của thiết bị) để xem thử giao diện.

## 🚀 2 bước cuối cùng để đưa vào sử dụng

### Bước 1 — Dán `Code.gs` vào Google Sheets và lấy Web App URL

1. Tạo một Google Sheet mới (Sheets rỗng là được), vào **Tiện ích mở rộng (Extensions) → Apps Script**.
2. Xóa nội dung mặc định trong `Code.gs`, dán toàn bộ file `Code.gs` của repo này, **đổi `PIN_CODE`** thành mã thật, rồi bấm **Chạy ▶ `setupSheets`** (chấp nhận cấp quyền Sheets/Drive khi được hỏi). Ba tab `THU`, `CHI`, `DANH MỤC` + dữ liệu nhân viên mẫu sẽ tự được tạo — sửa danh sách nhân viên/người phụ trách ngay trong tab `DANH MỤC`.
3. **Triển khai (Deploy) → Triển khai mới (New deployment) → Web app**: *Execute as* = **Tôi (Me)**, *Who has access* = **Bất kỳ ai (Anyone)** → **Deploy** → cấp quyền → copy **Web App URL** (dạng `https://script.google.com/macros/s/…/exec`).
4. Mở trang web (GitHub Pages), đăng nhập bằng PIN vừa đặt, bấm nút **⚙️**, dán Web App URL vào ô cấu hình và lưu. Từ giờ số liệu đồng bộ trực tiếp với Google Sheets.

> Lưu ý: mỗi lần sửa `Code.gs` phải **Deploy lại (Manage deployments → Edit → New version)** thì URL cũ mới cập nhật.

### Bước 2 — Bật GitHub Pages

1. Vào repo `so-thu-chi-cong-doan` trên GitHub → **Settings → Pages**.
2. Chọn **Deploy from a branch**, nhánh **`main`**, thư mục **`/ (root)`** → **Save**.
3. Chờ ~1 phút, mở địa chỉ `https://<tên-user>\.github.io/so-thu-chi-cong-doan/` (thấy trong Settings → Pages), đăng nhập PIN và cấu hình Web App URL như Bước 1.4. Trên điện thoại: mở trình duyệt → **“Thêm vào màn hình chính”** để dùng như app.

## Cách dùng hàng ngày

- **Tổng quan:** thẻ Tổng Thu / Tổng Chi / Số dư còn + bảng theo từng kỳ 14 ngày (thu, chi, chênh lệch kỳ, tồn lũy kế) + nhập Thu/Chi ngay tại đây (nút hoặc thanh điều hướng Nhập Thu/Nhập Chi sẽ cuộn tới form).
- **Nhập Thu:** ngày, nguồn thu (chọn *Thủ thuật* mới hiện ô nhân viên), mã BN/viết tắt, nội dung, số tiền, người nhận (phụ trách), ảnh chứng từ chụp từ điện thoại.
- **Nhập Chi:** loại chi (là *Tiêu dùng khoa* thì ẩn ô người nhận), số tiền, người chi, ảnh hóa đơn/ký nhận — app cảnh báo đỏ ngay nếu chưa đính kèm ảnh.
- **Tra cứu:** lọc theo nhân viên / Thu-Chi / kỳ 14 ngày / tìm nội dung; hiển thị tổng đã chi cho nhân viên đang lọc; khoản thiếu ảnh có badge đỏ và nút **Xem ảnh** trực tiếp.
