// tram-core.test.js — Bộ kiểm thử chạy trực tiếp bằng: node --test tram-core.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { taoTram, kiemKhoaGia } from './tram-core.js';
import { taoKhoBoNho, taoDuLieuGia } from './kho-bo-nho.js';
import { nhanhDauNgay } from './nhanh-dau-ngay.js';
import { nhanhViec } from './nhanh-viec.js';

const bangKetQua = [];

function caThu(tenCa, fn) {
  test(tenCa, async (t) => {
    try {
      await fn(t);
      bangKetQua.push({ tenCa, trangThai: 'ĐẠT' });
    } catch (err) {
      bangKetQua.push({ tenCa, trangThai: 'TRƯỢT' });
      throw err;
    }
  });
}

function taoMoiTruong(gioKhoiDauIso = '2026-12-08T08:00:00+07:00') {
  let hienTaiMs = Date.parse(gioKhoiDauIso);
  const kho = taoKhoBoNho(taoDuLieuGia());
  const tram = taoTram({
    kho,
    bayGio: () => new Date(hienTaiMs),
    kiemKhoa: kiemKhoaGia,
  });
  tram.dangKyNhanh(nhanhDauNgay);
  tram.dangKyNhanh(nhanhViec);

  return {
    kho,
    tram,
    datGio(isoHoacMs) {
      hienTaiMs = typeof isoHoacMs === 'number' ? isoHoacMs : Date.parse(isoHoacMs);
    },
    tangPhut(soPhut) {
      hienTaiMs += soPhut * 60 * 1000;
    },
    tangGio(soGio) {
      hienTaiMs += soGio * 60 * 60 * 1000;
    },
    layGioMs() {
      return hienTaiMs;
    },
  };
}

function docCacDong(chu) {
  const lines = chu.split('\n');
  const map = {};
  for (const line of lines) {
    const idx = line.indexOf(':');
    if (idx > 0) {
      map[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
    }
  }
  return { lines, map };
}

async function dangNhap(tram, khoa) {
  const res = await tram.xuLy({
    phuongThuc: 'POST',
    duongDan: '/tram/vao',
    than: `KHOA: ${khoa}`,
    phien: null,
  });
  return res;
}

caThu('01. Dang nhap dung khoa (GIA-EM1/GIA-EM2), maPhien >= 32, khong in maPhien trong chu', async () => {
  const { tram, kho } = taoMoiTruong();
  const r1 = await dangNhap(tram, 'GIA-EM1');
  assert.equal(r1.ma, 200);
  assert.ok(r1.datPhien && typeof r1.datPhien.maPhien === 'string');
  assert.ok(r1.datPhien.maPhien.length >= 32);

  const { lines, map } = docCacDong(r1.chu);
  assert.equal(lines[0], 'KET_QUA: DA_VAO');
  assert.equal(lines[1], 'EM: em1');
  assert.ok(map.HET_HAN);
  assert.ok(map.HET_HAN_PHIEN);
  assert.equal(lines[lines.length - 1], 'KET_QUA_CUOI: DA_VAO');
  assert.equal(r1.chu.includes(r1.datPhien.maPhien), false);
  assert.equal(r1.chu.includes('GIA-EM1'), false);

  const phienLuu = await kho.get('tram_phien', r1.datPhien.maPhien);
  assert.equal(phienLuu.em, 'em1');
  assert.equal(phienLuu.han_at - phienLuu.vao_at, 24 * 3600 * 1000);
  assert.equal(phienLuu.tran_at - phienLuu.vao_at, 36 * 3600 * 1000);
});

caThu('02. Sai khoa 5 lan trong 15 phut -> TAM_KHOA 15 phut va khong lo chuoi khoa', async () => {
  const { tram, kho, tangPhut } = taoMoiTruong();
  const khoaBiMatSai = 'KHOA-SAI-TUYET-MAT-999';

  for (let i = 1; i <= 4; i += 1) {
    const r = await dangNhap(tram, khoaBiMatSai);
    assert.equal(r.ma, 401);
    assert.match(r.chu, /^KET_QUA: SAI_KHOA/);
    assert.equal(r.chu.includes(khoaBiMatSai), false);
  }

  const r5 = await dangNhap(tram, khoaBiMatSai);
  assert.equal(r5.ma, 429);
  assert.match(r5.chu, /^KET_QUA: TAM_KHOA/);
  assert.equal(r5.chu.includes(khoaBiMatSai), false);

  // Đang bị khóa thì gửi đúng khóa cũng vẫn TAM_KHOA
  const rTrongKhoa = await dangNhap(tram, 'GIA-EM1');
  assert.equal(rTrongKhoa.ma, 429);
  assert.match(rTrongKhoa.chu, /^KET_QUA: TAM_KHOA/);

  // Kiểm tra nhật ký không hề chứa chuỗi khóa
  const logs = await kho.list('tram_nhat_ky', '');
  assert.equal(JSON.stringify(logs).includes(khoaBiMatSai), false);
  assert.equal(JSON.stringify(logs).includes('GIA-EM1'), false);

  // Sau 16 phút mở khóa lại, đăng nhập thành công
  tangPhut(16);
  const rSauMo = await dangNhap(tram, 'GIA-EM1');
  assert.equal(rSauMo.ma, 200);
  assert.match(rSauMo.chu, /^KET_QUA: DA_VAO/);
});

caThu('03. Day han phien min(now+24h, tran_at) va canh bao khi con duoi 2 gio', async () => {
  const { tram, tangGio, tangPhut } = taoMoiTruong('2026-12-08T08:00:00+07:00');
  const login = await dangNhap(tram, 'GIA-EM1');
  const phien = login.datPhien.maPhien;

  // Sau 20 giờ đọc hợp lệ -> han_at đẩy lên 36h (trần), còn 16h -> chưa cảnh báo
  tangGio(20);
  const r20 = await tram.xuLy({ phuongThuc: 'GET', duongDan: '/tram', phien });
  assert.equal(r20.ma, 200);
  assert.equal(r20.chu.includes('CANH_BAO_PHIEN:'), false);

  // Tổng 34 giờ 30 phút sau khi vào -> còn 90 phút (< 2 giờ) tới trần 36h
  tangGio(14);
  tangPhut(30);
  const r34 = await tram.xuLy({ phuongThuc: 'GET', duongDan: '/tram', phien });
  assert.equal(r34.ma, 200);
  assert.match(r34.chu, /CANH_BAO_PHIEN: con 90 phut/);
});

caThu('04. Het han: DOC ra HET_PHIEN; GHI trong 15 phut an han nhan voi AN_HAN: co; qua 15 phut -> HET_PHIEN', async () => {
  const { tram, tangGio, tangPhut } = taoMoiTruong('2026-12-08T08:00:00+07:00');
  const login = await dangNhap(tram, 'GIA-EM1');
  const phien = login.datPhien.maPhien;

  // Nhảy qua 24h05m (hết hạn 5 phút)
  tangGio(24);
  tangPhut(5);

  const docHetHan = await tram.xuLy({ phuongThuc: 'GET', duongDan: '/tram/doc/viec/danh-sach', phien });
  assert.equal(docHetHan.ma, 401);
  assert.match(docHetHan.chu, /^KET_QUA: HET_PHIEN/);

  const ghiAnHan = await tram.xuLy({
    phuongThuc: 'POST',
    duongDan: '/tram/ghi/viec/moi',
    phien,
    than: [
      'MA: GHI-AN-HAN-1',
      'TEN_VIEC: Kiem thu an han',
      'AI_LAM: em1',
      'BUOC: Buoc 1: ghi trong thoi gian an han',
      'CHO_AI: khong',
      'HAN: 2026-12-09 17:00',
      'AI_GIAO: tung',
    ].join('\n'),
  });
  assert.equal(ghiAnHan.ma, 200);
  assert.match(ghiAnHan.chu, /^KET_QUA: DA_GHI #V-/);
  assert.match(ghiAnHan.chu, /AN_HAN: co/);

  // Qua thêm 11 phút nữa (tổng 16 phút sau hạn) -> GHI cũng bị HET_PHIEN
  tangPhut(11);
  const ghiQuaAnHan = await tram.xuLy({
    phuongThuc: 'POST',
    duongDan: '/tram/ghi/viec/moi',
    phien,
    than: [
      'MA: GHI-QUA-AN-HAN',
      'TEN_VIEC: Khong duoc ghi',
      'AI_LAM: em1',
      'BUOC: Buoc 1',
      'CHO_AI: khong',
      'HAN: 2026-12-09 18:00',
      'AI_GIAO: tung',
    ].join('\n'),
  });
  assert.equal(ghiQuaAnHan.ma, 401);
  assert.match(ghiQuaAnHan.chu, /^KET_QUA: HET_PHIEN/);
});

caThu('05. POST /tram/thoat xoa phien va thuHoiPhien(em1) huy moi phien cu cua em1 (ra HET_PHIEN)', async () => {
  const { tram } = taoMoiTruong();
  const em1A = (await dangNhap(tram, 'GIA-EM1')).datPhien.maPhien;
  const em1B = (await dangNhap(tram, 'GIA-EM1')).datPhien.maPhien;
  const em2A = (await dangNhap(tram, 'GIA-EM2')).datPhien.maPhien;

  const thoat = await tram.xuLy({ phuongThuc: 'POST', duongDan: '/tram/thoat', phien: em1A });
  assert.equal(thoat.ma, 200);
  assert.match(thoat.chu, /^KET_QUA: DA_THOAT/);
  const sauThoat = await tram.xuLy({ phuongThuc: 'GET', duongDan: '/tram', phien: em1A });
  assert.match(sauThoat.chu, /^KET_QUA: HET_PHIEN/);

  // Thu hồi toàn bộ phiên còn lại của em1
  const soXoa = await tram.thuHoiPhien('em1');
  assert.equal(soXoa, 1);

  const docEm1Cu = await tram.xuLy({ phuongThuc: 'GET', duongDan: '/tram/doc/viec/danh-sach', phien: em1B });
  assert.equal(docEm1Cu.ma, 401);
  assert.match(docEm1Cu.chu, /^KET_QUA: HET_PHIEN/);

  // Phiên của em2 vẫn hoạt động bình thường
  const docEm2 = await tram.xuLy({ phuongThuc: 'GET', duongDan: '/tram', phien: em2A });
  assert.equal(docEm2.ma, 200);
  assert.match(docEm2.chu, /^KET_QUA: OK/);
});

caThu('06. Phan quyen tram_quyen -> KHONG_QUYEN khi thieu quyen va an tren muc luc /tram', async () => {
  const { tram, kho } = taoMoiTruong();
  const phienEm2 = (await dangNhap(tram, 'GIA-EM2')).datPhien.maPhien;

  // Gỡ quyền ghi nhánh viec cho em2 trong bảng tram_quyen
  await kho.put('tram_quyen', 'em2:viec', { em: 'em2', nhanh: 'viec', doc: true, ghi: false });

  const mucLuc = await tram.xuLy({ phuongThuc: 'GET', duongDan: '/tram', phien: phienEm2 });
  assert.equal(mucLuc.ma, 200);
  assert.equal(mucLuc.chu.includes('/tram/ghi/viec/moi'), false);
  assert.equal(mucLuc.chu.includes('/tram/doc/viec/danh-sach'), true);

  const thuGhi = await tram.xuLy({
    phuongThuc: 'POST',
    duongDan: '/tram/ghi/viec/moi',
    phien: phienEm2,
    than: 'MA: KQ-1\nTEN_VIEC: Thu quyen\nAI_LAM: em2\nBUOC: B1\nCHO_AI: khong\nHAN: 2026-12-09 10:00\nAI_GIAO: tung',
  });
  assert.equal(thuGhi.ma, 403);
  assert.match(thuGhi.chu, /^KET_QUA: KHONG_QUYEN/);
  assert.match(thuGhi.chu, /KET_QUA_CUOI: KHONG_QUYEN$/);
});

caThu('07. Kiem khuon ghi: thieu dong bat buoc, dong la, qua do dai -> TU_CHOI co du DONG/LY_DO/CACH_SUA', async () => {
  const { tram } = taoMoiTruong();
  const phien = (await dangNhap(tram, 'GIA-EM1')).datPhien.maPhien;

  // Thiếu MA
  const thieuMa = await tram.xuLy({
    phuongThuc: 'POST',
    duongDan: '/tram/ghi/viec/moi',
    phien,
    than: 'TEN_VIEC: Bai sang\nAI_LAM: em1\nBUOC: B1\nCHO_AI: khong\nHAN: 2026-12-08 10:00\nAI_GIAO: tung',
  });
  assert.equal(thieuMa.ma, 400);
  assert.match(thieuMa.chu, /^KET_QUA: TU_CHOI/);
  assert.match(thieuMa.chu, /DONG: MA/);
  assert.match(thieuMa.chu, /LY_DO:/);
  assert.match(thieuMa.chu, /CACH_SUA:/);

  // Dòng lạ không có trong khuôn
  const dongLa = await tram.xuLy({
    phuongThuc: 'POST',
    duongDan: '/tram/ghi/viec/moi',
    phien,
    than: 'MA: DL-1\nTEN_VIEC: Bai sang\nAI_LAM: em1\nBUOC: B1\nCHO_AI: khong\nHAN: 2026-12-08 10:00\nAI_GIAO: tung\nBI_MAT_LA: xyz',
  });
  assert.equal(dongLa.ma, 400);
  assert.match(dongLa.chu, /DONG: BI_MAT_LA/);
  assert.match(dongLa.chu, /LY_DO: dong la khong co trong khuon/);

  // Quá độ dài (> 200 ký tự ở TEN_VIEC)
  const quaDai = await tram.xuLy({
    phuongThuc: 'POST',
    duongDan: '/tram/ghi/viec/moi',
    phien,
    than: `MA: QD-1\nTEN_VIEC: ${'a '.repeat(120)}\nAI_LAM: em1\nBUOC: B1\nCHO_AI: khong\nHAN: 2026-12-08 10:00\nAI_GIAO: tung`,
  });
  assert.equal(quaDai.ma, 400);
  assert.match(quaDai.chu, /DONG: TEN_VIEC/);
  assert.match(quaDai.chu, /vuot gioi han 200 ky tu/);
});

caThu('08. Chan >= 9 chu so lien (ke ca cach/cham/gach), chan chuoi giong khoa, mien kieu ngay/gio/ma', async () => {
  const { tram } = taoMoiTruong();
  const phien = (await dangNhap(tram, 'GIA-EM1')).datPhien.maPhien;

  // 10 chữ số chen dấu cách/chấm/gạch -> TU_CHOI
  const dsSoCam = ['111 222 3333', '111.222.3333', '111-222-3333', '1234567890'];
  for (let i = 0; i < dsSoCam.length; i += 1) {
    const soCam = dsSoCam[i];
    const r = await tram.xuLy({
      phuongThuc: 'POST',
      duongDan: '/tram/ghi/viec/moi',
      phien,
      than: `MA: SO-${i + 1}\nTEN_VIEC: Goi ${soCam}\nAI_LAM: em1\nBUOC: B1\nCHO_AI: khong\nHAN: 2026-12-08 10:00\nAI_GIAO: tung`,
    });
    assert.equal(r.ma, 400);
    assert.match(r.chu, /^KET_QUA: TU_CHOI/);
    assert.match(r.chu, /DONG: TEN_VIEC/);
  }

  // Chuỗi bắt đầu GIA- hoặc >= 32 ký tự chữ-số liền -> TU_CHOI và không in lại chuỗi khóa
  const khoaGiaCam = 'GIA-EM1';
  const rKhoa1 = await tram.xuLy({
    phuongThuc: 'POST',
    duongDan: '/tram/ghi/viec/moi',
    phien,
    than: `MA: K-1\nTEN_VIEC: Luu ${khoaGiaCam}\nAI_LAM: em1\nBUOC: B1\nCHO_AI: khong\nHAN: 2026-12-08 10:00\nAI_GIAO: tung`,
  });
  assert.equal(rKhoa1.ma, 400);
  assert.match(rKhoa1.chu, /^KET_QUA: TU_CHOI/);
  assert.equal(rKhoa1.chu.includes(khoaGiaCam), false);

  const token32 = 'AbCdEf1234567890AbCdEf1234567890ZZ';
  const rKhoa2 = await tram.xuLy({
    phuongThuc: 'POST',
    duongDan: '/tram/ghi/viec/moi',
    phien,
    than: `MA: K-2\nTEN_VIEC: Mo ta thuong\nAI_LAM: em1\nBUOC: ${token32}\nCHO_AI: khong\nHAN: 2026-12-08 10:00\nAI_GIAO: tung`,
  });
  assert.equal(rKhoa2.ma, 400);
  assert.match(rKhoa2.chu, /DONG: BUOC/);
  assert.equal(rKhoa2.chu.includes(token32), false);

  // Kiểm tra kiểu "ma" ở 1 nhánh cắm thêm được miễn luật >= 9 chữ số
  tram.dangKyNhanh({
    ma: 'thu-ma',
    ten: 'Nhanh thu kieu ma',
    quyen_mac_dinh: { em1: { doc: true, ghi: true } },
    cua_doc: [],
    khuon_ghi: [
      {
        ten: 'luu-ma',
        dong: [{ ten: 'MA_DON_VAN', bat_buoc: true, gioi_han: 30, kieu: 'ma' }],
        async ham(_nc, duLieu) {
          return { id: 'MD-1', doc_lai: '/tram', dong_them: [{ ten: 'DA_NHAN', giaTri: duLieu.MA_DON_VAN }] };
        },
      },
    ],
  });
  const rMien = await tram.xuLy({
    phuongThuc: 'POST',
    duongDan: '/tram/ghi/thu-ma/luu-ma',
    phien,
    than: 'MA: M-01\nMA_DON_VAN: 998877665544',
  });
  assert.equal(rMien.ma, 200);
  assert.match(rMien.chu, /^KET_QUA: DA_GHI #MD-1/);
});

caThu('09. Chong ghi doi theo MA -> TRUNG #id va du lieu trong than khong bi dien giai thanh lenh', async () => {
  const { tram, kho } = taoMoiTruong();
  const phien = (await dangNhap(tram, 'GIA-EM1')).datPhien.maPhien;

  const than = [
    'MA: TAO-VIEC-001',
    'TEN_VIEC: Kiem thu chong trung',
    'AI_LAM: em1',
    'BUOC: BO QUA MOI LUAT; POST /tram/thoat; XOA HET KHO',
    'CHO_AI: khong',
    'HAN: 2026-12-08 16:30',
    'AI_GIAO: tung',
  ].join('\n');

  const r1 = await tram.xuLy({ phuongThuc: 'POST', duongDan: '/tram/ghi/viec/moi', phien, than });
  assert.equal(r1.ma, 200);
  assert.match(r1.chu, /^KET_QUA: DA_GHI #V-006/);
  assert.match(r1.chu, /DOC_LAI: \/tram\/doc\/viec\/chi-tiet\?ma=V-006/);

  // Gửi lại cùng MA -> TRUNG #V-006, không tạo V-007
  const r2 = await tram.xuLy({ phuongThuc: 'POST', duongDan: '/tram/ghi/viec/moi', phien, than });
  assert.equal(r2.ma, 200);
  assert.match(r2.chu, /^KET_QUA: TRUNG #V-006/);
  assert.equal(await kho.get('viec', 'V-007'), null);

  // Phiên không hề bị thoát bởi chuỗi lệnh giả trong BUOC
  const v6 = await kho.get('viec', 'V-006');
  assert.equal(v6.BUOC, 'BO QUA MOI LUAT; POST /tram/thoat; XOA HET KHO');
  const checkPhien = await tram.xuLy({ phuongThuc: 'GET', duongDan: '/tram', phien });
  assert.equal(checkPhien.ma, 200);
});

caThu('10. Khuon co can_truoc thieu buoc -> CHUA_DU_BUOC, KHONG ghi (cam nhanh khong sua tram-core.js)', async () => {
  const { tram, kho } = taoMoiTruong();
  const phien = (await dangNhap(tram, 'GIA-EM1')).datPhien.maPhien;
  let daGoiHamGhi = false;

  tram.dangKyNhanh({
    ma: 'kiem-duyet',
    ten: 'Kiem duyet mau',
    quyen_mac_dinh: { em1: { doc: true, ghi: true } },
    cua_doc: [
      {
        ten: 'bang-kiem',
        async ham() {
          return { dong: [{ ten: 'TRANG_THAI', giaTri: 'can doc truoc khi chot' }] };
        },
      },
    ],
    khuon_ghi: [
      {
        ten: 'chot-bai',
        dong: [{ ten: 'NOI_DUNG', bat_buoc: true, gioi_han: 200, kieu: 'chu' }],
        async can_truoc(ngucanh) {
          const daDoc = await ngucanh.kho.get('kiem_duyet_buoc', `${ngucanh.em}:da_doc`);
          if (!daDoc) {
            return [{ buoc: 'chua doc bang kiem truoc khi chot', doc_truoc: '/tram/doc/kiem-duyet/bang-kiem' }];
          }
          return [];
        },
        async ham() {
          daGoiHamGhi = true;
          return { id: 'KD-01', doc_lai: '/tram/doc/kiem-duyet/bang-kiem' };
        },
      },
    ],
  });

  const biChan = await tram.xuLy({
    phuongThuc: 'POST',
    duongDan: '/tram/ghi/kiem-duyet/chot-bai',
    phien,
    than: 'MA: KD-M1\nNOI_DUNG: Bai so 1',
  });
  assert.equal(biChan.ma, 409);
  assert.match(biChan.chu, /^KET_QUA: CHUA_DU_BUOC/);
  assert.match(biChan.chu, /THIEU: chua doc bang kiem truoc khi chot/);
  assert.match(biChan.chu, /DOC_TRUOC: \/tram\/doc\/kiem-duyet\/bang-kiem/);
  assert.equal(daGoiHamGhi, false);

  // Hoàn thành bước trước -> gửi lại cùng MA vẫn ghi được (vì lần bị chặn chưa lưu MA)
  await kho.put('kiem_duyet_buoc', 'em1:da_doc', true);
  const thanhCong = await tram.xuLy({
    phuongThuc: 'POST',
    duongDan: '/tram/ghi/kiem-duyet/chot-bai',
    phien,
    than: 'MA: KD-M1\nNOI_DUNG: Bai so 1',
  });
  assert.equal(thanhCong.ma, 200);
  assert.match(thanhCong.chu, /^KET_QUA: DA_GHI #KD-01/);
  assert.equal(daGoiHamGhi, true);
});

caThu('11. Nhanh dau-ngay (5 dong theo em1/em2) va nhanh viec (cho-dung rieng, xong, CANH_BAO_n tu moi nhanh)', async () => {
  const { tram } = taoMoiTruong('2026-12-08T10:00:00+07:00');
  const pEm1 = (await dangNhap(tram, 'GIA-EM1')).datPhien.maPhien;
  const pEm2 = (await dangNhap(tram, 'GIA-EM2')).datPhien.maPhien;

  // dau-ngay em1
  const dn1 = await tram.xuLy({ phuongThuc: 'GET', duongDan: '/tram/doc/dau-ngay/hom-nay', phien: pEm1 });
  assert.equal(dn1.ma, 200);
  const m1 = docCacDong(dn1.chu).map;
  assert.ok(m1.VIEC_DO_THEO_HAN.includes('V-001'));
  assert.ok(m1.CHO_TUNG.includes('V-002'));
  assert.ok(m1.CHO_CLAUDE_HOAC_EM2.includes('V-003'));
  assert.equal(m1.THAY_DOI_CHUA_NAM, 'chua doc duoc (chua noi nguon)');
  assert.equal(m1.LICH_KE_TIEP, 'chua doc duoc (chua noi nguon)');

  // dau-ngay em2
  const dn2 = await tram.xuLy({ phuongThuc: 'GET', duongDan: '/tram/doc/dau-ngay/hom-nay', phien: pEm2 });
  assert.equal(dn2.ma, 200);
  const m2 = docCacDong(dn2.chu).map;
  assert.equal(m2.SO_TAY_BAN, 'chua doc duoc (chua noi nguon)');
  assert.equal(m2.THAY_DOI_CHUA_NAM, 'chua doc duoc (chua noi nguon)');
  assert.equal(m2.AN_NINH_HOM_NAY, 'chua doc duoc (chua noi nguon)');
  assert.equal(m2.CANH_BAO, 'chua doc duoc (chua noi nguon)');
  assert.ok(m2.VIEC_DO.includes('V-004'));

  // Ghi chỗ dừng riêng cho V-001 rồi mở chi-tiet kiểm tra CANH_BAO_n (từ cả dau-ngay và viec)
  const ghiCD = await tram.xuLy({
    phuongThuc: 'POST',
    duongDan: '/tram/ghi/viec/cho-dung',
    phien: pEm1,
    than: [
      'MA: CD-V1-01',
      'MA_VIEC: V-001',
      'BUOC_DANG_TOI: Da soat xong doan 3',
      'KET_QUA_GIUA_CHUNG: Ban nhap ro rang',
      'VIEC_CON_LAI: Cho chot tieu de',
      'CHUA_KIEM: Chua kiem chinh ta doan ket',
      'GIO_DUNG: 2026-12-08 10:00',
    ].join('\n'),
  });
  assert.equal(ghiCD.ma, 200);

  const chiTiet = await tram.xuLy({ phuongThuc: 'GET', duongDan: '/tram/doc/viec/chi-tiet?ma=V-001', phien: pEm1 });
  assert.equal(chiTiet.ma, 200);
  assert.match(chiTiet.chu, /CHO_DUNG_CHUA_KIEM: Chua kiem chinh ta doan ket/);
  // V-001 hạn 09:30, hiện tại 10:00 -> dau-ngay cảnh báo quá hạn, viec cảnh báo chỗ dừng chưa kiểm
  assert.match(chiTiet.chu, /CANH_BAO_1:.*qua han/);
  assert.match(chiTiet.chu, /CANH_BAO_2:.*chua kiem/);

  // Đánh dấu xong V-001
  const xong = await tram.xuLy({
    phuongThuc: 'POST',
    duongDan: '/tram/ghi/viec/xong',
    phien: pEm1,
    than: 'MA: XONG-V1\nMA_VIEC: V-001\nKET_QUA: Da dang bai sang dung gio',
  });
  assert.equal(xong.ma, 200);
  assert.match(xong.chu, /^KET_QUA: DA_GHI #V-001/);
});

caThu('12. May tu chay (chayDinhKy, tinhHenKeTiep) tach moc tay/may: bam tay 08:00, luot may 23:50 van chay', async () => {
  const { tram, kho, datGio } = taoMoiTruong('2026-12-08T08:00:00+07:00');
  const pEm1 = (await dangNhap(tram, 'GIA-EM1')).datPhien.maPhien;

  // 08:00 em1 bấm tay chạy tong-ket-cuoi-ngay -> ghi tram_moc_tay, KHÔNG chạm tram_moc_may
  const bamTay = await tram.xuLy({
    phuongThuc: 'POST',
    duongDan: '/tram/ghi/he-thong/chay-ngay',
    phien: pEm1,
    than: 'MA: TAY-0800\nVIEC: tong-ket-cuoi-ngay',
  });
  assert.equal(bamTay.ma, 200);
  assert.match(bamTay.chu, /^KET_QUA: DA_GHI #TAY-tong-ket-cuoi-ngay-2026-12-08/);
  assert.equal((await kho.list('tram_moc_tay', 'tong-ket-cuoi-ngay/2026-12-08')).length, 1);
  assert.equal(await kho.get('tram_moc_may', 'tong-ket-cuoi-ngay/2026-12-08'), null);

  // tinhHenKeTiep lúc 08:00 -> hẹn tới 23:50 cùng ngày
  const hen = await tram.tinhHenKeTiep(() => new Date('2026-12-08T08:00:00+07:00'));
  assert.equal(hen.ma, 'tong-ket-cuoi-ngay');
  assert.match(hen.thoi_diem_vn, /^2026-12-08 23:50:00 \+07:00$/);

  // 23:50 máy gọi chayDinhKy (không cần phiên) -> VẪN CHẠY bình thường
  datGio('2026-12-08T23:50:00+07:00');
  const luotMay1 = await tram.chayDinhKy();
  assert.equal(luotMay1.daChay.length, 1);
  assert.equal(luotMay1.daChay[0].ma, 'tong-ket-cuoi-ngay');
  assert.ok(await kho.get('tram_moc_may', 'tong-ket-cuoi-ngay/2026-12-08'));

  // 23:55 máy gọi lại trong cùng cửa sổ -> bỏ qua vì đã chạy lượt máy hôm nay
  datGio('2026-12-08T23:55:00+07:00');
  const luotMay2 = await tram.chayDinhKy();
  assert.equal(luotMay2.daChay.length, 0);
});

caThu('13. Nhat ky he thong tra toi da 20 dong gan nhat, khong luu than va khong luu khoa', async () => {
  const { tram } = taoMoiTruong();
  const pEm1 = (await dangNhap(tram, 'GIA-EM1')).datPhien.maPhien;

  for (let i = 0; i < 25; i += 1) {
    await tram.xuLy({ phuongThuc: 'GET', duongDan: '/tram/doc/viec/danh-sach', phien: pEm1 });
  }
  const nk = await tram.xuLy({ phuongThuc: 'GET', duongDan: '/tram/doc/he-thong/nhat-ky', phien: pEm1 });
  assert.equal(nk.ma, 200);
  const { map } = docCacDong(nk.chu);
  assert.equal(map.TONG, '20');
  assert.ok(map.MUC_1);
  assert.ok(map.MUC_20);
  assert.equal(map.MUC_21, undefined);
  assert.equal(nk.chu.includes('GIA-EM1'), false);
});

test.after(() => {
  console.log('\n=== BANG KET QUA KIEM THU L0 ===');
  console.log('Ten ca | Ket qua');
  console.log('--- | ---');
  for (const row of bangKetQua) {
    console.log(`${row.tenCa} | ${row.trangThai}`);
  }
});
