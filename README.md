# Trạm dữ liệu — Lõi L0

Lõi trạm dữ liệu chữ thuần (plain-text) cho 2 trợ lý AI `em1` và `em2`. Toàn bộ đọc và ghi đi qua một hàm vào duy nhất `xuLy(...)`, không dùng thư viện ngoài, không gọi mạng, không lưu khoá thật hay dữ liệu thật.

## Danh sách các tệp

- `tram-core.js` — Lõi ES module thuần (`taoTram`, `kiemKhoaGia`, `dinhDangGioVN`, `hienThiGiaTri`). Không phụ thuộc Node hay trình duyệt; toàn bộ lưu trữ đi qua `kho` (`get`, `put`, `list`, `del` — hỗ trợ `async`) và thời gian đi qua `bayGio()` (giờ Việt Nam UTC+7).
- `nhanh-dau-ngay.js` — Nhánh mẫu `dau-ngay` (chỉ đọc): cửa `hom-nay` (5 dòng riêng theo `em1`/`em2`), 2 việc định kỳ (`06:45` và `23:50`) và `canh_bao_khi_mo_viec`.
- `nhanh-viec.js` — Nhánh mẫu `viec` (đọc + ghi): cửa `danh-sach`, `chi-tiet`, các khuôn `moi`, `cho-dung` (chỗ dừng riêng từng việc), `xong` và `canh_bao_khi_mo_viec`.
- `kho-bo-nho.js` — Kho giả trong bộ nhớ (`taoKhoBoNho`) + bộ dữ liệu giả dưới 30 mục (`taoDuLieuGia`, không chứa thông tin cá nhân hay chuỗi ≥ 9 chữ số).
- `tram-core.test.js` — Bộ kiểm thử chạy trực tiếp bằng `node --test`, bao phủ mọi luật lõi (cả ca đúng và ca sai) và in bảng kết quả `Tên ca | ĐẠT/TRƯỢT`.
- `index.html` — Giao diện xem thử 1 trang, 3 vùng (Đường dẫn mẫu, Chọn em + Dán chữ + Gửi, KẾT QUẢ chữ thuần phông đơn cách). Phiên chỉ giữ trong RAM.

## Cách chạy kiểm thử

```bash
node --test tram-core.test.js
```

## Danh sách đường dẫn

### Phiên & Mục lục
- `POST /tram/vao` — Đăng nhập bằng thân `KHOA: GIA-EM1` hoặc `KHOA: GIA-EM2`. Khoá sai 5 lần trong 15 phút sẽ trả `TAM_KHOA` 15 phút.
- `POST /tram/thoat` — Xoá phiên hiện tại.
- `GET /tram` — Mục lục toàn bộ cửa đọc và khuôn ghi mà `em` đang đăng nhập được phép dùng.

### Cửa đọc
- `GET /tram/doc/dau-ngay/hom-nay` — 5 dòng đầu ngày riêng cho `em1` hoặc `em2`.
- `GET /tram/doc/viec/danh-sach` — Danh sách việc của `em` hiện tại (+ việc chung), sắp theo hạn `HAN`.
- `GET /tram/doc/viec/chi-tiet?ma=V-001` — Chi tiết việc + chỗ dừng mới nhất + các dòng `CANH_BAO_n` gom từ `canh_bao_khi_mo_viec` của mọi nhánh.
- `GET /tram/doc/he-thong/nhat-ky` — 20 dòng nhật ký thao tác gần nhất (không lưu thân, không lưu khoá).

### Khuôn & Cửa ghi
- `GET /tram/khuon/viec/moi` → `POST /tram/ghi/viec/moi`
- `GET /tram/khuon/viec/cho-dung` → `POST /tram/ghi/viec/cho-dung`
- `GET /tram/khuon/viec/xong` → `POST /tram/ghi/viec/xong`
- `GET /tram/khuon/he-thong/chay-ngay` → `POST /tram/ghi/he-thong/chay-ngay` (chạy tay việc định kỳ, ghi mốc riêng vào `tram_moc_tay` để không làm bỏ qua lượt máy `tram_moc_may`).

## Khuôn ghi mẫu

Mọi khuôn đều bắt buộc có dòng `MA` để chống ghi đôi (gửi lại cùng `MA` trả `KET_QUA: TRUNG #id`).

### 1. Tạo việc mới (`POST /tram/ghi/viec/moi`)
```text
MA: MAU-001
TEN_VIEC: Soat ban nhap bai chieu
AI_LAM: em1
BUOC: Buoc 1: kiem tieu de va bo cuc
CHO_AI: khong
HAN: 2026-12-08 16:30
AI_GIAO: tung
GIOI_HAN: toi da 300 tu
```

### 2. Ghi chỗ dừng riêng cho từng việc (`POST /tram/ghi/viec/cho-dung`)
```text
MA: CD-001
MA_VIEC: V-001
BUOC_DANG_TOI: Da kiem xong doan giua
KET_QUA_GIUA_CHUNG: Noi dung on, chua thay loi lon
VIEC_CON_LAI: Chot gio len bai
CHUA_KIEM: Chua doc lai tren di dong
GIO_DUNG: 2026-12-08 10:15
```

### 3. Đánh dấu xong việc (`POST /tram/ghi/viec/xong`)
```text
MA: XONG-001
MA_VIEC: V-001
KET_QUA: Da hoan tat bai dang sang
```

### 4. Chạy tay việc định kỳ (`POST /tram/ghi/he-thong/chay-ngay`)
```text
MA: TAY-01
VIEC: tong-ket-cuoi-ngay
```

### Luật kiểm khuôn tự động ở lõi
- Thiếu dòng bắt buộc, thiếu `MA`, dòng lạ không khai báo trong khuôn, hoặc vượt giới hạn ký tự (mặc định 500) → `TU_CHOI` kèm đủ 3 dòng `DONG:`, `LY_DO:`, `CACH_SUA:`.
- Chặn chuỗi có ≥ 9 chữ số liền nhau (kể cả chen dấu cách/chấm/gạch), trừ dòng khai báo kiểu `ngay`, `gio`, `tien`, `ma` (nhánh mẫu L0 không dùng kiểu `ma`).
- Chặn chuỗi giống khoá (`GIA-...` hoặc ≥ 32 ký tự chữ-số liền) và không bao giờ in lại chuỗi khoá trong phản hồi hay nhật ký.
- Khuôn khai báo `can_truoc(ngucanh)` nếu thiếu bước sẽ trả `KET_QUA: CHUA_DU_BUOC` + `THIEU:` + `DOC_TRUOC:` và không ghi.

## Những gì CHƯA làm (giới hạn bản L0)

- Chưa nối máy chủ HTTP thật (Node/Cloudflare Workers) và chưa bọc phiên vào cookie `HttpOnly`/`Secure`.
- Chưa nối kho lưu trữ bền vững thật (SQLite/D1/KV/Postgres); hiện chỉ chạy kho giả trong RAM (`kho-bo-nho.js`).
- Chưa nối bộ quản lý khoá thật (hiện dùng `kiemKhoaGia` với `GIA-EM1` và `GIA-EM2`).
- Chưa nối bộ hẹn giờ (cron) chạy nền thật từ máy chủ; hiện mới có hàm lõi `chayDinhKy(bayGio)` và `tinhHenKeTiep(bayGio)` để máy chủ gọi vào.
- Chưa nối nguồn dữ liệu thật cho các trường `SO_TAY_BAN`, `THAY_DOI_CHUA_NAM`, `AN_NINH_HOM_NAY`, `CANH_BAO`, `LICH_KE_TIEP` ở nhánh `dau-ngay` (nên các trường này đang trả `chua doc duoc (chua noi nguon)` đúng theo luật L0).
