// nhanh-loi.test.js — Bộ kiểm thử cho nhánh "loi"
// Chạy bằng: node --test nhanh-loi.test.js

import test from 'node:test';
import assert from 'node:assert/strict';

import { taoTram, kiemKhoaGia } from './tram-core.js';
import { taoKhoBoNho, taoDuLieuGia } from './kho-bo-nho.js';
import { nhanhDauNgay } from './nhanh-dau-ngay.js';
import { nhanhViec } from './nhanh-viec.js';
import { nhanhLoi, docTomTatLoi } from './nhanh-loi.js';

const bangKetQua = [];

function caThu(ten, ham) {
  test(ten, async () => {
    try {
      await ham();
      bangKetQua.push({ ten, ketQua: 'ĐẠT' });
    } catch (err) {
      bangKetQua.push({ ten, ketQua: 'TRƯỢT' });
      throw err;
    }
  });
}

function taoMoiTruong(gioKhoiDauIso = '2026-12-08T08:00:00+07:00') {
  let nowMs = Date.parse(gioKhoiDauIso);
  const kho = taoKhoBoNho(taoDuLieuGia());
  const tram = taoTram({
    kho,
    bayGio: () => new Date(nowMs),
    kiemKhoa: kiemKhoaGia,
  });
  tram.dangKyNhanh(nhanhLoi);
  tram.dangKyNhanh(nhanhDauNgay);
  tram.dangKyNhanh(nhanhViec);
  return {
    tram,
    kho,
    bayGio: () => new Date(nowMs),
    datGio(iso) {
      nowMs = Date.parse(iso);
    },
    tangNgay(n) {
      nowMs += n * 24 * 60 * 60 * 1000;
    },
  };
}

async function dangNhap(tram, khoa = 'GIA-EM1') {
  const r = await tram.xuLy({
    phuongThuc: 'POST',
    duongDan: '/tram/vao',
    than: `KHOA: ${khoa}`,
  });
  assert.equal(r.ma, 200);
  return r.datPhien.maPhien;
}

caThu('01. Quyen mac dinh em1/em2 doc+ghi, khong co khuon xoa', async () => {
  const { tram } = taoMoiTruong();
  const p1 = await dangNhap(tram, 'GIA-EM1');
  const p2 = await dangNhap(tram, 'GIA-EM2');

  const ml1 = await tram.xuLy({ phuongThuc: 'GET', duongDan: '/tram', phien: p1 });
  const ml2 = await tram.xuLy({ phuongThuc: 'GET', duongDan: '/tram', phien: p2 });
  assert.match(ml1.chu, /\/tram\/doc\/loi\/danh-sach/);
  assert.match(ml1.chu, /\/tram\/ghi\/loi\/moi/);
  assert.match(ml1.chu, /\/tram\/ghi\/loi\/tai-phat/);
  assert.match(ml1.chu, /\/tram\/ghi\/loi\/kiem-lai/);
  assert.match(ml2.chu, /\/tram\/ghi\/loi\/moi/);
  assert.equal(/\/tram\/ghi\/loi\/xoa/.test(ml1.chu), false);

  // Thử gọi khuôn xoá không tồn tại -> 404 KHONG_TIM_THAY
  const xoa = await tram.xuLy({
    phuongThuc: 'POST',
    duongDan: '/tram/ghi/loi/xoa',
    phien: p1,
    than: 'MA: X-1\nMA_LOI: D-901',
  });
  assert.equal(xoa.ma, 404);
  assert.match(xoa.chu, /^KET_QUA: KHONG_TIM_THAY/);
});

caThu('02. Khuon loi/moi: tao loi moi mac dinh NGAY_KIEM_LAI = NGAY_GAP + 3 ngay va tuy chon ngay', async () => {
  const { tram, kho } = taoMoiTruong('2026-12-08T09:00:00+07:00');
  const phien = await dangNhap(tram, 'GIA-EM2');

  const khuon = await tram.xuLy({ phuongThuc: 'GET', duongDan: '/tram/khuon/loi/moi', phien });
  assert.equal(khuon.ma, 200);
  assert.match(khuon.chu, /^MA_LOI: /m);
  assert.match(khuon.chu, /^NGAY_KIEM_LAI: /m);

  // Không điền NGAY_KIEM_LAI -> mặc định 2026-12-08 + 3 = 2026-12-11
  const tao1 = await tram.xuLy({
    phuongThuc: 'POST',
    duongDan: '/tram/ghi/loi/moi',
    phien,
    than: [
      'MA: LOI-MOI-01',
      'MA_LOI: D-907',
      'TOM_TAT: Quen kiem can bang mau nen catalog',
      'HIEN_TUONG: Tep mau catalog gui di bi lech do sang nen',
      'GOC: Bo qua buoc doi chieu mau trang truoc khi luu',
      'LUAT_MOI: Luon doi chieu 4 mau nen sang va can bang trang truoc khi chot',
      'TU_KHOA_VIEC: catalog, mau nen sang, tep mau',
      'AI_GAP: em2',
    ].join('\n'),
  });
  assert.equal(tao1.ma, 200);
  assert.match(tao1.chu, /^KET_QUA: DA_GHI #D-907/);
  assert.match(tao1.chu, /NGAY_KIEM_LAI: 2026-12-11/);

  const rec1 = await kho.get('loi', 'D-907');
  assert.equal(rec1.NGAY_GAP, '2026-12-08');
  assert.equal(rec1.NGAY_KIEM_LAI, '2026-12-11');
  assert.equal(rec1.SO_LAN_KIEM_DAT, 0);
  assert.equal(rec1.SO_LAN_TAI_PHAT, 0);
  assert.equal(rec1.TRANG_THAI, 'mo');
  assert.equal(rec1.LICH_SU.length, 1);
  assert.equal(rec1.LICH_SU[0].loai, 'tao');

  // Có điền NGAY_KIEM_LAI tuỳ chọn
  const tao2 = await tram.xuLy({
    phuongThuc: 'POST',
    duongDan: '/tram/ghi/loi/moi',
    phien,
    than: [
      'MA: LOI-MOI-02',
      'MA_LOI: E1-07',
      'TOM_TAT: Quen dong dau gio chot ban nhap',
      'HIEN_TUONG: Khong ghi gio chot trong ban nhap tuan',
      'GOC: Ghi nhanh bo qua truong gio',
      'LUAT_MOI: Luon dien day du ngay gio UTC+7 khi chot ban nhap',
      'TU_KHOA_VIEC: ban nhap, gio chot',
      'AI_GAP: ca-hai',
      'NGAY_KIEM_LAI: 2026-12-20',
    ].join('\n'),
  });
  assert.equal(tao2.ma, 200);
  assert.match(tao2.chu, /NGAY_KIEM_LAI: 2026-12-20/);
});

caThu('03. Khuon loi/moi ca SAI: trung MA_LOI, AI_GAP sai, TOM_TAT > 120, day >= 9 chu so', async () => {
  const { tram } = taoMoiTruong();
  const phien = await dangNhap(tram, 'GIA-EM1');

  // Trùng MA_LOI đã có (D-901) -> TU_CHOI (DONG: MA_LOI, LY_DO: đã có, CACH_SUA: dùng khuôn tai-phat)
  const trungMa = await tram.xuLy({
    phuongThuc: 'POST',
    duongDan: '/tram/ghi/loi/moi',
    phien,
    than: [
      'MA: ERR-TRUNG-01',
      'MA_LOI: D-901',
      'TOM_TAT: Thu tao trung ma',
      'HIEN_TUONG: Mo ta',
      'GOC: Goc',
      'LUAT_MOI: Luat moi',
      'TU_KHOA_VIEC: ban tin',
      'AI_GAP: em1',
    ].join('\n'),
  });
  assert.equal(trungMa.ma, 400);
  assert.match(trungMa.chu, /^KET_QUA: TU_CHOI/);
  assert.match(trungMa.chu, /DONG: MA_LOI/);
  assert.match(trungMa.chu, /LY_DO: đã có/);
  assert.match(trungMa.chu, /CACH_SUA: dùng khuôn tai-phat/);

  // AI_GAP không hợp lệ -> TU_CHOI
  const saiAi = await tram.xuLy({
    phuongThuc: 'POST',
    duongDan: '/tram/ghi/loi/moi',
    phien,
    than: [
      'MA: ERR-AI-01',
      'MA_LOI: D-990',
      'TOM_TAT: Thu sai AI_GAP',
      'HIEN_TUONG: Mo ta',
      'GOC: Goc',
      'LUAT_MOI: Luat moi',
      'TU_KHOA_VIEC: ban tin',
      'AI_GAP: nguoi-la',
    ].join('\n'),
  });
  assert.equal(saiAi.ma, 400);
  assert.match(saiAi.chu, /DONG: AI_GAP/);

  // TOM_TAT vượt 120 ký tự -> lõi chặn TU_CHOI
  const quaDai = await tram.xuLy({
    phuongThuc: 'POST',
    duongDan: '/tram/ghi/loi/moi',
    phien,
    than: [
      'MA: ERR-DAI-01',
      'MA_LOI: D-991',
      `TOM_TAT: ${'x'.repeat(125)}`,
      'HIEN_TUONG: Mo ta',
      'GOC: Goc',
      'LUAT_MOI: Luat moi',
      'TU_KHOA_VIEC: ban tin',
      'AI_GAP: em1',
    ].join('\n'),
  });
  assert.equal(quaDai.ma, 400);
  assert.match(quaDai.chu, /DONG: TOM_TAT/);

  // Chuỗi >= 9 chữ số bị lõi chặn -> TU_CHOI
  const soDai = await tram.xuLy({
    phuongThuc: 'POST',
    duongDan: '/tram/ghi/loi/moi',
    phien,
    than: [
      'MA: ERR-SO-01',
      'MA_LOI: D-992',
      'TOM_TAT: Thu so dai 111 222 3333',
      'HIEN_TUONG: Mo ta',
      'GOC: Goc',
      'LUAT_MOI: Luat moi',
      'TU_KHOA_VIEC: ban tin',
      'AI_GAP: em1',
    ].join('\n'),
  });
  assert.equal(soDai.ma, 400);
  assert.match(soDai.chu, /DONG: TOM_TAT/);
});

caThu('04. Cua doc danh-sach: chi mo+theo-doi, xep tai phat nhieu truoc roi NGAY_KIEM_LAI gan nhat', async () => {
  const { tram } = taoMoiTruong('2026-12-08T08:00:00+07:00');
  const phien = await dangNhap(tram, 'GIA-EM1');

  const ds = await tram.xuLy({ phuongThuc: 'GET', duongDan: '/tram/doc/loi/danh-sach', phien });
  assert.equal(ds.ma, 200);
  assert.match(ds.chu, /^KET_QUA: OK/);
  // D-906 là dong -> không xuất hiện, tổng 5 mục: D-901 (tp=2), D-902 (tp=1, 12-08), D-903 (tp=1, 12-10), D-904 (tp=0, 12-08), D-905 (tp=0, 12-12)
  assert.match(ds.chu, /MUC_1: D-901 · mo · TAI_PHAT=2 · KIEM_LAI=2026-12-07 · /);
  assert.match(ds.chu, /MUC_2: D-902 · mo · TAI_PHAT=1 · KIEM_LAI=2026-12-08 · /);
  assert.match(ds.chu, /MUC_3: D-903 · theo-doi · TAI_PHAT=1 · KIEM_LAI=2026-12-10 · /);
  assert.match(ds.chu, /MUC_4: D-904 · mo · TAI_PHAT=0 · KIEM_LAI=2026-12-08 · /);
  assert.match(ds.chu, /MUC_5: D-905 · theo-doi · TAI_PHAT=0 · KIEM_LAI=2026-12-12 · /);
  assert.match(ds.chu, /TONG: 5/);
  assert.equal(ds.chu.includes('D-906'), false);
});

caThu('05. Cua doc den-han: loc NGAY_KIEM_LAI <= hom nay va chua dong; rong tra TONG: 0', async () => {
  const { tram, datGio } = taoMoiTruong('2026-12-08T08:00:00+07:00');
  const phien = await dangNhap(tram, 'GIA-EM1');

  // Hôm nay 2026-12-08: D-901 (12-07), D-902 (12-08), D-904 (12-08) đến hạn; D-906 đã dong bị loại
  const dh = await tram.xuLy({ phuongThuc: 'GET', duongDan: '/tram/doc/loi/den-han', phien });
  assert.equal(dh.ma, 200);
  assert.match(dh.chu, /MUC_1: D-901/);
  assert.match(dh.chu, /MUC_2: D-902/);
  assert.match(dh.chu, /MUC_3: D-904/);
  assert.match(dh.chu, /TONG: 3/);
  assert.equal(dh.chu.includes('D-906'), false);

  // Lùi ngày về 2026-12-01 (trước mọi NGAY_KIEM_LAI của lỗi mở) -> TONG: 0, KHÔNG ghi "chua doc duoc"
  datGio('2026-12-01T08:00:00+07:00');
  const phienCu = await dangNhap(tram, 'GIA-EM1');
  const rong = await tram.xuLy({ phuongThuc: 'GET', duongDan: '/tram/doc/loi/den-han', phien: phienCu });
  assert.equal(rong.ma, 200);
  assert.match(rong.chu, /TONG: 0/);
  assert.equal(rong.chu.includes('chua doc duoc'), false);
});

caThu('06. Cua doc chi-tiet: du truong + 5 su kien LICH_SU gan nhat; ca SAI thieu ma / khong ton tai', async () => {
  const { tram, kho } = taoMoiTruong();
  const phien = await dangNhap(tram, 'GIA-EM1');

  // Thêm lịch sử > 5 sự kiện vào D-903 để kiểm tra chỉ trả 5 sự kiện gần nhất
  const rec = await kho.get('loi', 'D-903');
  rec.LICH_SU.push(
    { loai: 'kiem-lai', gio: '2026-12-06 09:00', em: 'em1', ghi_chu: '[dat] Su kien thu 5' },
    { loai: 'kiem-lai', gio: '2026-12-07 09:00', em: 'em2', ghi_chu: '[dat] Su kien thu 6 moi nhat' }
  );
  await kho.put('loi', 'D-903', rec);

  const ct = await tram.xuLy({ phuongThuc: 'GET', duongDan: '/tram/doc/loi/chi-tiet?ma=D-903', phien });
  assert.equal(ct.ma, 200);
  assert.match(ct.chu, /MA_LOI: D-903/);
  assert.match(ct.chu, /HIEN_TUONG: /);
  assert.match(ct.chu, /GOC: /);
  assert.match(ct.chu, /LUAT_MOI: /);
  assert.match(ct.chu, /LICH_SU_1: .*Su kien thu 6 moi nhat/);
  assert.match(ct.chu, /LICH_SU_5: /);
  assert.equal(/LICH_SU_6:/.test(ct.chu), false);
  assert.match(ct.chu, /TONG_LICH_SU: 6/);

  // Ca sai: thiếu ?ma= và mã không tồn tại
  const thieuMa = await tram.xuLy({ phuongThuc: 'GET', duongDan: '/tram/doc/loi/chi-tiet', phien });
  assert.equal(thieuMa.ma, 400);
  const khongCo = await tram.xuLy({ phuongThuc: 'GET', duongDan: '/tram/doc/loi/chi-tiet?ma=D-999', phien });
  assert.equal(khongCo.ma, 404);
  assert.match(khongCo.chu, /^KET_QUA: KHONG_TIM_THAY/);
});

caThu('07. Cua doc tim?tu=...: khong phan biet hoa thuong va bo dau tieng Viet; ca SAI thieu tu', async () => {
  const { tram } = taoMoiTruong();
  const phien = await dangNhap(tram, 'GIA-EM1');

  // Tìm có dấu tiếng Việt + chữ hoa khớp với từ khoá không dấu / có dấu
  const tim1 = await tram.xuLy({
    phuongThuc: 'GET',
    duongDan: `/tram/doc/loi/tim?tu=${encodeURIComponent('BẢN TIN SÁNG')}`,
    phien,
  });
  assert.equal(tim1.ma, 200);
  assert.match(tim1.chu, /MUC_1: D-901/);
  assert.match(tim1.chu, /TONG: 1/);

  // Tìm theo nội dung trong GOC/LUAT_MOI
  const tim2 = await tram.xuLy({
    phuongThuc: 'GET',
    duongDan: `/tram/doc/loi/tim?tu=${encodeURIComponent('ước lượng')}`,
    phien,
  });
  assert.equal(tim2.ma, 200);
  assert.match(tim2.chu, /MUC_1: D-902/);

  // Không khớp -> TONG: 0
  const timRong = await tram.xuLy({
    phuongThuc: 'GET',
    duongDan: '/tram/doc/loi/tim?tu=khong-co-tu-nay',
    phien,
  });
  assert.equal(timRong.ma, 200);
  assert.match(timRong.chu, /TONG: 0/);

  // Ca sai: thiếu ?tu=
  const thieuTu = await tram.xuLy({ phuongThuc: 'GET', duongDan: '/tram/doc/loi/tim', phien });
  assert.equal(thieuTu.ma, 400);
  assert.match(thieuTu.chu, /^KET_QUA: TU_CHOI/);
});

caThu('08. can_truoc tai-phat & kiem-lai: chua doc chi-tiet trong phien hien tai -> CHUA_DU_BUOC, KHONG ghi', async () => {
  const { tram, kho } = taoMoiTruong('2026-12-08T08:00:00+07:00');
  const phien1 = await dangNhap(tram, 'GIA-EM1');

  const truocTP = await kho.get('loi', 'D-901');
  // Chưa đọc chi-tiet?ma=D-901 -> tai-phat bị chặn CHUA_DU_BUOC
  const chanTP = await tram.xuLy({
    phuongThuc: 'POST',
    duongDan: '/tram/ghi/loi/tai-phat',
    phien: phien1,
    than: 'MA: TP-CHAN-1\nMA_LOI: D-901\nMO_TA: Quen doc the phong sang nay',
  });
  assert.equal(chanTP.ma, 409);
  assert.match(chanTP.chu, /^KET_QUA: CHUA_DU_BUOC/);
  assert.match(chanTP.chu, /DOC_TRUOC: \/tram\/doc\/loi\/chi-tiet\?ma=D-901/);
  assert.equal((await kho.get('loi', 'D-901')).SO_LAN_TAI_PHAT, truocTP.SO_LAN_TAI_PHAT);

  // Chưa đọc chi-tiet?ma=D-903 -> kiem-lai bị chặn CHUA_DU_BUOC
  const chanKL = await tram.xuLy({
    phuongThuc: 'POST',
    duongDan: '/tram/ghi/loi/kiem-lai',
    phien: phien1,
    than: 'MA: KL-CHAN-1\nMA_LOI: D-903\nKET_QUA: dat\nGHI_CHU: Kiem tra lan 3',
  });
  assert.equal(chanKL.ma, 409);
  assert.match(chanKL.chu, /^KET_QUA: CHUA_DU_BUOC/);
  assert.match(chanKL.chu, /DOC_TRUOC: \/tram\/doc\/loi\/chi-tiet\?ma=D-903/);

  // Đọc chi-tiet ở phien1, nhưng thử ghi ở phien2 (phiên khác của cùng em1) -> VẪN CHUA_DU_BUOC!
  await tram.xuLy({ phuongThuc: 'GET', duongDan: '/tram/doc/loi/chi-tiet?ma=D-901', phien: phien1 });
  const phien2 = await dangNhap(tram, 'GIA-EM1');
  const chanPhienKhac = await tram.xuLy({
    phuongThuc: 'POST',
    duongDan: '/tram/ghi/loi/tai-phat',
    phien: phien2,
    than: 'MA: TP-CHAN-2\nMA_LOI: D-901\nMO_TA: Thu ghi bang phien chua doc',
  });
  assert.equal(chanPhienKhac.ma, 409);
  assert.match(chanPhienKhac.chu, /^KET_QUA: CHUA_DU_BUOC/);
});

caThu('09. Khuon tai-phat sau khi doc chi-tiet: +1 tai phat, dat ve 0, trang thai mo, +3 ngay, co LUAT_MOI', async () => {
  const { tram, kho } = taoMoiTruong('2026-12-08T10:00:00+07:00');
  const phien = await dangNhap(tram, 'GIA-EM2');

  // D-903 đang ở theo-doi, SO_LAN_KIEM_DAT=2, SO_LAN_TAI_PHAT=1
  await tram.xuLy({ phuongThuc: 'GET', duongDan: '/tram/doc/loi/chi-tiet?ma=D-903', phien });
  const tp = await tram.xuLy({
    phuongThuc: 'POST',
    duongDan: '/tram/ghi/loi/tai-phat',
    phien,
    than: 'MA: TP-OK-01\nMA_LOI: D-903\nMO_TA: Lai gui khuon thieu MA luc chieu',
  });
  assert.equal(tp.ma, 200);
  assert.match(tp.chu, /^KET_QUA: DA_GHI #D-903-TP2/);
  assert.match(tp.chu, /LUAT_MOI: Luon goi GET \/tram\/khuon truoc va dien MA duy nhat/);
  assert.match(tp.chu, /NGAY_KIEM_LAI: 2026-12-11/);

  const sau = await kho.get('loi', 'D-903');
  assert.equal(sau.SO_LAN_TAI_PHAT, 2);
  assert.equal(sau.SO_LAN_KIEM_DAT, 0);
  assert.equal(sau.TRANG_THAI, 'mo');
  assert.equal(sau.NGAY_KIEM_LAI, '2026-12-11');
  assert.equal(sau.LICH_SU[sau.LICH_SU.length - 1].loai, 'tai-phat');
});

caThu('10. Khuon kiem-lai: dat (+1, +7 ngay, theo-doi -> 3 lan thanh dong) va chua (khong tang tai phat)', async () => {
  const { tram, kho, tangNgay } = taoMoiTruong('2026-12-08T09:00:00+07:00');
  const phien = await dangNhap(tram, 'GIA-EM1');

  // Đọc chi-tiet D-904 (đang mo, dat=0, tai_phat=0)
  await tram.xuLy({ phuongThuc: 'GET', duongDan: '/tram/doc/loi/chi-tiet?ma=D-904', phien });

  // Ca sai: KET_QUA không hợp lệ -> TU_CHOI
  const saiKq = await tram.xuLy({
    phuongThuc: 'POST',
    duongDan: '/tram/ghi/loi/kiem-lai',
    phien,
    than: 'MA: KL-SAI\nMA_LOI: D-904\nKET_QUA: tam-on\nGHI_CHU: Thu sai',
  });
  assert.equal(saiKq.ma, 400);
  assert.match(saiKq.chu, /DONG: KET_QUA/);

  // Lần 1 dat -> dat=1, theo-doi, +7 ngày (2026-12-15)
  const k1 = await tram.xuLy({
    phuongThuc: 'POST',
    duongDan: '/tram/ghi/loi/kiem-lai',
    phien,
    than: 'MA: KL-1\nMA_LOI: D-904\nKET_QUA: dat\nGHI_CHU: Lan 1 kiem dat',
  });
  assert.equal(k1.ma, 200);
  assert.match(k1.chu, /TRANG_THAI: theo-doi/);
  assert.match(k1.chu, /NGAY_KIEM_LAI: 2026-12-15/);

  // Thử chua -> về mo, dat=0, +3 ngày (2026-12-11), KHÔNG tăng SO_LAN_TAI_PHAT (vẫn = 0)
  const kChua = await tram.xuLy({
    phuongThuc: 'POST',
    duongDan: '/tram/ghi/loi/kiem-lai',
    phien,
    than: 'MA: KL-CHUA\nMA_LOI: D-904\nKET_QUA: chua\nGHI_CHU: Con sot 1 y chua kiem',
  });
  assert.equal(kChua.ma, 200);
  assert.match(kChua.chu, /TRANG_THAI: mo/);
  assert.match(kChua.chu, /SO_LAN_KIEM_DAT: 0/);
  assert.match(kChua.chu, /SO_LAN_TAI_PHAT: 0/);
  assert.match(kChua.chu, /NGAY_KIEM_LAI: 2026-12-11/);

  // Kiểm lại 3 lần dat liên tiếp trên D-904 -> đóng lỗi (dong)
  for (let lan = 1; lan <= 3; lan += 1) {
    if (lan > 1) tangNgay(1);
    const pMoi = await dangNhap(tram, 'GIA-EM1');
    await tram.xuLy({ phuongThuc: 'GET', duongDan: '/tram/doc/loi/chi-tiet?ma=D-904', phien: pMoi });
    const kDat = await tram.xuLy({
      phuongThuc: 'POST',
      duongDan: '/tram/ghi/loi/kiem-lai',
      phien: pMoi,
      than: `MA: KL-DAT-${lan}\nMA_LOI: D-904\nKET_QUA: dat\nGHI_CHU: Dat lan ${lan}`,
    });
    assert.equal(kDat.ma, 200);
    if (lan < 3) {
      assert.match(kDat.chu, /TRANG_THAI: theo-doi/);
    } else {
      assert.match(kDat.chu, /TRANG_THAI: dong/);
    }
  }
  const sauDong = await kho.get('loi', 'D-904');
  assert.equal(sauDong.SO_LAN_KIEM_DAT, 3);
  assert.equal(sauDong.TRANG_THAI, 'dong');
});

caThu('11. canh_bao_khi_mo_viec: mo viec "Soạn bản tin sáng 08:30" hien canh bao D-901, toi da 3, bo loi dong', async () => {
  const { tram, kho } = taoMoiTruong('2026-12-08T08:00:00+07:00');
  const phien = await dangNhap(tram, 'GIA-EM1');

  // Tạo việc "Soạn bản tin sáng 08:30"
  const taoViec = await tram.xuLy({
    phuongThuc: 'POST',
    duongDan: '/tram/ghi/viec/moi',
    phien,
    than: [
      'MA: V-BTS-01',
      'TEN_VIEC: Soạn bản tin sáng 08:30',
      'AI_LAM: em1',
      'BUOC: Buoc 1: gom tin dau ngay',
      'CHO_AI: khong',
      'HAN: 2026-12-08 08:30',
      'AI_GIAO: tung',
    ].join('\n'),
  });
  assert.equal(taoViec.ma, 200);
  const maViec = /DA_GHI #(V-\d+)/.exec(taoViec.chu)[1];

  // Mở chi tiết việc -> phải có cảnh báo từ D-901 (từ khoá "bản tin sáng")
  const moViec = await tram.xuLy({
    phuongThuc: 'GET',
    duongDan: `/tram/doc/viec/chi-tiet?ma=${maViec}`,
    phien,
  });
  assert.equal(moViec.ma, 200);
  assert.match(moViec.chu, /CANH_BAO_1: LOI D-901 \(tai phat 2\): Luon doc the phong va dau ngay truoc khi soan ban tin sang/);

  // Thêm 3 lỗi mở nữa khớp "bản tin sáng" (tổng 4 lỗi mở khớp) + 1 lỗi đã dong -> chỉ lấy tối đa 3, ưu tiên tái phát nhiều
  await kho.put('loi', 'D-920', {
    MA_LOI: 'D-920',
    TOM_TAT: 'Loi tai phat 5',
    HIEN_TUONG: 'H',
    GOC: 'G',
    LUAT_MOI: 'Luat uu tien so 1',
    TU_KHOA_VIEC: 'ban tin sang',
    AI_GAP: 'em1',
    NGAY_GAP: '2026-12-01',
    NGAY_KIEM_LAI: '2026-12-08',
    SO_LAN_KIEM_DAT: 0,
    SO_LAN_TAI_PHAT: 5,
    TRANG_THAI: 'mo',
    LICH_SU: [],
  });
  await kho.put('loi', 'D-921', {
    MA_LOI: 'D-921',
    TOM_TAT: 'Loi tai phat 3',
    HIEN_TUONG: 'H',
    GOC: 'G',
    LUAT_MOI: 'Luat uu tien so 2',
    TU_KHOA_VIEC: '08:30',
    AI_GAP: 'em1',
    NGAY_GAP: '2026-12-01',
    NGAY_KIEM_LAI: '2026-12-08',
    SO_LAN_KIEM_DAT: 0,
    SO_LAN_TAI_PHAT: 3,
    TRANG_THAI: 'mo',
    LICH_SU: [],
  });
  await kho.put('loi', 'D-922', {
    MA_LOI: 'D-922',
    TOM_TAT: 'Loi tai phat 0 se bi cat vi qua 3',
    HIEN_TUONG: 'H',
    GOC: 'G',
    LUAT_MOI: 'Luat thu tu bi bo qua',
    TU_KHOA_VIEC: 'ban tin sang',
    AI_GAP: 'em1',
    NGAY_GAP: '2026-12-01',
    NGAY_KIEM_LAI: '2026-12-08',
    SO_LAN_KIEM_DAT: 0,
    SO_LAN_TAI_PHAT: 0,
    TRANG_THAI: 'mo',
    LICH_SU: [],
  });
  await kho.put('loi', 'D-923', {
    MA_LOI: 'D-923',
    TOM_TAT: 'Loi da dong tai phat 9',
    HIEN_TUONG: 'H',
    GOC: 'G',
    LUAT_MOI: 'Khong duoc hien vi da dong',
    TU_KHOA_VIEC: 'ban tin sang',
    AI_GAP: 'em1',
    NGAY_GAP: '2026-12-01',
    NGAY_KIEM_LAI: '2026-12-08',
    SO_LAN_KIEM_DAT: 3,
    SO_LAN_TAI_PHAT: 9,
    TRANG_THAI: 'dong',
    LICH_SU: [],
  });

  const dsCb = await nhanhLoi.canh_bao_khi_mo_viec({ em: 'em1', kho, bayGio: () => new Date() }, maViec);
  assert.equal(dsCb.length, 3);
  assert.equal(dsCb[0], 'LOI D-920 (tai phat 5): Luat uu tien so 1');
  assert.equal(dsCb[1], 'LOI D-921 (tai phat 3): Luat uu tien so 2');
  assert.equal(dsCb[2], 'LOI D-901 (tai phat 2): Luon doc the phong va dau ngay truoc khi soan ban tin sang');
});

caThu('12. May tu chay loi-den-han (06:50, cua so 10 phut) ghi tram_loi_tom_tat/<ngay> va docTomTatLoi', async () => {
  const { tram, kho, bayGio, datGio } = taoMoiTruong('2026-12-08T06:52:00+07:00');

  // Chạy định kỳ lúc 06:52 (nằm trong cửa sổ 06:50..07:00)
  const kq = await tram.chayDinhKy();
  assert.ok(kq.daChay.some((v) => v.ma === 'loi-den-han'));

  // Kiểm tra kho bảng tram_loi_tom_tat/2026-12-08 { den_han: 3, mo: 3 }
  // (D-901, D-902, D-904 đang mo và đều đến hạn <= 2026-12-08; D-903 & D-905 theo-doi chưa đến hạn; D-906 dong)
  const tomTat = await kho.get('tram_loi_tom_tat', '2026-12-08');
  assert.deepEqual(tomTat, { den_han: 3, mo: 3 });

  // Hàm export docTomTatLoi đọc từ bảng tram_loi_tom_tat
  const doc = await docTomTatLoi({ kho, bayGio });
  assert.equal(doc.den_han, 3);
  assert.equal(doc.mo, 3);
  assert.equal(doc.nguon, 'tram_loi_tom_tat');

  // Ngày khác chưa chạy cron -> docTomTatLoi vẫn tính trực tiếp được
  datGio('2026-12-10T06:00:00+07:00');
  const docLive = await docTomTatLoi({ kho, bayGio });
  assert.equal(docLive.nguon, 'tinh_truc_tiep');
  assert.equal(docLive.den_han, 4); // thêm D-903 (2026-12-10)
});

test.after(() => {
  console.log('\n=== BANG KET QUA KIEM THU NHANH LOI ===');
  console.log('Ten ca | Ket qua');
  console.log('--- | ---');
  for (const dong of bangKetQua) {
    console.log(`${dong.ten} | ${dong.ketQua}`);
  }
});
