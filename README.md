# Trạm dữ liệu — Lõi L0

Lõi trạm dữ liệu chữ thuần (plain-text) cho 2 trợ lý AI `em1` và `em2`. Toàn bộ đọc và ghi đi qua một hàm vào duy nhất `xuLy(...)`, không dùng thư viện ngoài, không gọi mạng, không lưu khoá thật hay dữ liệu thật.

## Danh sách các tệp

- `tram-core.js` — Lõi ES module thuần (`taoTram`, `kiemKhoaGia`, `dinhDangGioVN`, `hienThiGiaTri`). Không phụ thuộc Node hay trình duyệt; toàn bộ lưu trữ đi qua `kho` (`get`, `put`, `list`, `del` — hỗ trợ `async`) và thời gian đi qua `bayGio()` (giờ Việt Nam UTC+7).
- `nhanh-dau-ngay.js` — Nhánh mẫu `dau-ngay` (chỉ đọc): cửa `hom-nay` (5 dòng riêng theo `em1`/`em2`), 2 việc định kỳ (`06:45` và `23:50`) và `canh_bao_khi_mo_viec`.
- `nhanh-viec.js` — Nhánh mẫu `viec` (đọc + ghi): cửa `danh-sach`, `chi-tiet`, các khuôn `moi`, `cho-dung` (chỗ dừng riêng từng việc), `xong` và `canh_bao_khi_mo_viec`.
- `nhanh-loi.js` — Nhánh `loi` (đọc + ghi: `moi`, `tai-phat`, `kiem-lai`, không có khuôn xoá): sổ lỗi chống lặp, cảnh báo tự động khi mở việc khớp từ khoá, việc định kỳ `loi-den-han` (`06:50`) và hàm `docTomTatLoi(ngucanh)`.
- `kho-bo-nho.js` — Kho giả trong bộ nhớ (`taoKhoBoNho`) + bộ dữ liệu giả dưới 30 mục (`taoDuLieuGia`, gồm 5 việc, 3 chỗ dừng, 2 dòng quyền, 6 lỗi mẫu `D-901`…`D-906`; không chứa thông tin cá nhân hay chuỗi ≥ 9 chữ số).
- `tram-core.test.js` & `nhanh-loi.test.js` — Bộ kiểm thử chạy trực tiếp bằng `node --test`, bao phủ mọi luật lõi và luật nhánh `loi` (cả ca đúng và ca sai), in bảng kết quả `Tên ca | ĐẠT/TRƯỢT`.
- `index.html` — Giao diện xem thử 1 trang, 3 vùng (Đường dẫn mẫu, Chọn em + Dán chữ + Gửi, KẾT QUẢ chữ thuần phông đơn cách). Phiên chỉ giữ trong RAM.

### Ghi chú thay đổi bắt buộc ở `tram-core.js`
- Đã bổ sung trường `phienId` (mã băm 1 chiều 16 ký tự hex, **không** phải và **không** làm lộ chuỗi `maPhien`) vào `nguCanh` truyền cho `cua_doc` và `khuon_ghi`/`can_truoc`. Lý do: trước đó `nguCanh` chỉ có `{ em, kho, bayGio, thamSo }`, nên nhánh không thể phân biệt chính xác 2 phiên khác nhau của cùng 1 `em` để kiểm tra luật `can_truoc` ("đã đọc `/tram/doc/loi/chi-tiet?ma=<MA_LOI>` **trong phiên hiện tại**"). Mọi luật lõi và 13 ca thử cũ giữ nguyên hoàn toàn.

## Cách chạy kiểm thử

```bash
node --test tram-core.test.js nhanh-loi.test.js
```

## Danh sách đường dẫn

### Phiên & Mục lục
- `POST /tram/vao` — Đăng nhập bằng thân `KHOA: GIA-EM1` hoặc `KHOA: GIA-EM2`. Khoá sai 5 lần trong 15 phút sẽ trả `TAM_KHOA` 15 phút.
- `POST /tram/thoat` — Xoá phiên hiện tại.
- `GET /tram` — Mục lục toàn bộ cửa đọc và khuôn ghi mà `em` đang đăng nhập được phép dùng.

### Cửa đọc
- `GET /tram/doc/dau-ngay/hom-nay` — 5 dòng đầu ngày riêng cho `em1` hoặc `em2`.
- `GET /tram/doc/viec/danh-sach` — Danh sách việc của `em` hiện tại (+ việc chung), sắp theo hạn `HAN`.
- `GET /tram/doc/viec/chi-tiet?ma=V-001` — Chi tiết việc + chỗ dừng mới nhất + các dòng `CANH_BAO_n` gom từ `canh_bao_khi_mo_viec` của mọi nhánh (gồm cả cảnh báo lỗi khớp từ khoá từ nhánh `loi`).
- `GET /tram/doc/loi/danh-sach` — Các lỗi `mo` và `theo-doi`, xếp theo tái phát nhiều nhất trước rồi `NGAY_KIEM_LAI` gần nhất.
- `GET /tram/doc/loi/den-han` — Các lỗi có `NGAY_KIEM_LAI <= hôm nay` và chưa `dong` (rỗng trả `TONG: 0`).
- `GET /tram/doc/loi/chi-tiet?ma=D-901` — Đầy đủ các trường của lỗi + 5 sự kiện `LICH_SU` gần nhất (và đánh dấu đã đọc trong phiên hiện tại cho `can_truoc`).
- `GET /tram/doc/loi/tim?tu=ban tin sang` — Tìm theo từ khoá (bỏ dấu tiếng Việt, không phân biệt hoa thường) trên `TOM_TAT`, `HIEN_TUONG`, `GOC`, `LUAT_MOI`, `TU_KHOA_VIEC`.
- `GET /tram/doc/he-thong/nhat-ky` — 20 dòng nhật ký thao tác gần nhất (không lưu thân, không lưu khoá).

### Khuôn & Cửa ghi
- `GET /tram/khuon/viec/moi` → `POST /tram/ghi/viec/moi`
- `GET /tram/khuon/viec/cho-dung` → `POST /tram/ghi/viec/cho-dung`
- `GET /tram/khuon/viec/xong` → `POST /tram/ghi/viec/xong`
- `GET /tram/khuon/loi/moi` → `POST /tram/ghi/loi/moi`
- `GET /tram/khuon/loi/tai-phat` → `POST /tram/ghi/loi/tai-phat` *(yêu cầu đã đọc `/tram/doc/loi/chi-tiet?ma=<MA_LOI>` trong phiên hiện tại)*
- `GET /tram/khuon/loi/kiem-lai` → `POST /tram/ghi/loi/kiem-lai` *(yêu cầu đã đọc `/tram/doc/loi/chi-tiet?ma=<MA_LOI>` trong phiên hiện tại)*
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

## Nhánh `loi` — Sổ lỗi chống lặp

- **Chuỗi theo dõi mỗi lỗi**: `HIEN_TUONG` → `GOC` → `LUAT_MOI` → `NGAY_KIEM_LAI` → `SO_LAN_TAI_PHAT` / `SO_LAN_KIEM_DAT` → `TRANG_THAI` (`mo` | `theo-doi` | `dong`).
- **Quyền mặc định**: `em1` và `em2` đều có quyền đọc + ghi (`moi`, `tai-phat`, `kiem-lai`). **Không có khuôn xoá**; lỗi chỉ chuyển trạng thái.
- **Cảnh báo tự động khi mở việc**: `canh_bao_khi_mo_viec` đối chiếu `TEN_VIEC + BUOC` với `TU_KHOA_VIEC` của các lỗi chưa `dong` (bỏ dấu, không phân biệt hoa thường), trả tối đa 3 cảnh báo dạng `LOI <MA_LOI> (tai phat n): <LUAT_MOI>`, ưu tiên lỗi tái phát nhiều nhất.
- **Việc định kỳ `loi-den-han` (`06:50`, cửa sổ 10 phút)**: đếm lỗi đến hạn và lỗi đang mở, ghi vào kho bảng `tram_loi_tom_tat/<ngay>` dạng `{ den_han, mo }`. Nhánh `loi` export sẵn hàm `docTomTatLoi(ngucanh)` để **Claude sẽ nối thêm dòng `LOI_DEN_HAN` vào nhánh `dau-ngay` ở bước sau** (nhánh `dau-ngay` hiện giữ nguyên chưa sửa).

### Khuôn ghi nhánh `loi`

#### Ghi lỗi mới (`POST /tram/ghi/loi/moi`)
`NGAY_KIEM_LAI` tuỳ chọn (kiểu `ngay`, định dạng `YYYY-MM-DD`; bỏ trống mặc định `NGAY_GAP + 3 ngày`). Trùng `MA_LOI` đã có sẽ trả `TU_CHOI` (`DONG: MA_LOI`, `LY_DO: đã có`, `CACH_SUA: dùng khuôn tai-phat`).
```text
MA: LOI-MOI-907
MA_LOI: D-907
TOM_TAT: Quen doi chieu do sang 4 mau nen catalog
HIEN_TUONG: Tep mau catalog gui di bi lech mau trang
GOC: Khong kiem can bang mau trang truoc khi chot
LUAT_MOI: Luon doi chieu 4 mau nen sang va can bang trang truoc khi chot catalog
TU_KHOA_VIEC: catalog, mau nen sang, tep mau
AI_GAP: em2
NGAY_KIEM_LAI:
```

#### Ghi tái phát (`POST /tram/ghi/loi/tai-phat`)
Bắt buộc đọc `GET /tram/doc/loi/chi-tiet?ma=<MA_LOI>` trong phiên hiện tại trước khi ghi; nếu chưa đọc sẽ trả `CHUA_DU_BUOC` kèm `DOC_TRUOC`. Khi ghi: tăng `SO_LAN_TAI_PHAT +1`, đưa `SO_LAN_KIEM_DAT = 0`, `TRANG_THAI = mo`, `NGAY_KIEM_LAI = hôm nay + 3 ngày`, và phản hồi thêm dòng `LUAT_MOI: …`.
```text
MA: LOI-TP-907
MA_LOI: D-907
MO_TA: Quen kiem can bang trang trong luot ra soat catalog chieu
```

#### Ghi kiểm lại (`POST /tram/ghi/loi/kiem-lai`)
Bắt buộc đọc `GET /tram/doc/loi/chi-tiet?ma=<MA_LOI>` trong phiên hiện tại trước khi ghi.
- `KET_QUA: dat` → `SO_LAN_KIEM_DAT +1`, `NGAY_KIEM_LAI = hôm nay + 7 ngày`, `TRANG_THAI = theo-doi`; đủ 3 lần `dat` liền chuyển `TRANG_THAI = dong`.
- `KET_QUA: chua` → giống `tai-phat` (`SO_LAN_KIEM_DAT = 0`, `TRANG_THAI = mo`, `NGAY_KIEM_LAI = hôm nay + 3 ngày`) nhưng **không** tăng `SO_LAN_TAI_PHAT`.
```text
MA: LOI-KL-901
MA_LOI: D-901
KET_QUA: dat
GHI_CHU: Da doc du the phong va dau ngay truoc khi soan bai
```

### Luật kiểm khuôn tự động ở lõi
- Thiếu dòng bắt buộc, thiếu `MA`, dòng lạ không khai báo trong khuôn, hoặc vượt giới hạn ký tự (mặc định 500) → `TU_CHOI` kèm đủ 3 dòng `DONG:`, `LY_DO:`, `CACH_SUA:`.
- Chặn chuỗi có ≥ 9 chữ số liền nhau (kể cả chen dấu cách/chấm/gạch), trừ dòng khai báo kiểu `ngay`, `gio`, `tien`, `ma` (các nhánh mẫu L0 không dùng kiểu `ma`).
- Chặn chuỗi giống khoá (`GIA-...` hoặc ≥ 32 ký tự chữ-số liền) và không bao giờ in lại chuỗi khoá trong phản hồi hay nhật ký.
- Khuôn khai báo `can_truoc(ngucanh, duLieu)` nếu thiếu bước sẽ trả `KET_QUA: CHUA_DU_BUOC` + `THIEU:` + `DOC_TRUOC:` và không ghi.

## Những gì CHƯA làm (giới hạn hiện tại)

- Chưa nối máy chủ HTTP thật (Node/Cloudflare Workers) và chưa bọc phiên vào cookie `HttpOnly`/`Secure`.
- Chưa nối kho lưu trữ bền vững thật (SQLite/D1/KV/Postgres); hiện chỉ chạy kho giả trong RAM (`kho-bo-nho.js`).
- Chưa nối bộ quản lý khoá thật (hiện dùng `kiemKhoaGia` với `GIA-EM1` và `GIA-EM2`).
- Chưa nối bộ hẹn giờ (cron) chạy nền thật từ máy chủ; hiện mới có hàm lõi `chayDinhKy(bayGio)` và `tinhHenKeTiep(bayGio)` để máy chủ gọi vào.
- Chưa nối dòng `LOI_DEN_HAN` từ `docTomTatLoi(ngucanh)` vào nhánh `dau-ngay` (để Claude nối ở bước sau theo thiết kế).
- Chưa nối nguồn dữ liệu thật cho các trường `SO_TAY_BAN`, `THAY_DOI_CHUA_NAM`, `AN_NINH_HOM_NAY`, `CANH_BAO`, `LICH_KE_TIEP` ở nhánh `dau-ngay` (nên các trường này đang trả `chua doc duoc (chua noi nguon)` đúng theo luật L0).
