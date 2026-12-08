// nhanh-loi.js — Nhánh "loi" (sổ lỗi chống lặp: hiện tượng -> gốc -> luật mới -> kiểm lại -> tái phát)
// Mô-đun ES thuần: KHÔNG thư viện ngoài, KHÔNG phụ thuộc trình duyệt hay Node, KHÔNG gọi mạng.
// KHÔNG có khuôn xoá: lỗi không bao giờ bị xoá, chỉ chuyển TRANG_THAI (mo | theo-doi | dong).

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const AI_GAP_HOP_LE = new Set(['em1', 'em2', 'claude', 'ca-hai']);
const KET_QUA_KIEM_HOP_LE = new Set(['dat', 'chua']);
const MA_LOI_REGEX = /^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/;
const NGAY_ISO_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

export function boDauThuong(chuoi) {
  return String(chuoi || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function chuanHoaMaLoi(maRaw) {
  return String(maRaw || '').trim().toUpperCase();
}

function layNgayGioVN(bayGio) {
  const raw = typeof bayGio === 'function' ? bayGio() : bayGio;
  const ms = raw instanceof Date ? raw.getTime() : (typeof raw === 'number' ? raw : Date.parse(raw));
  const safeMs = Number.isFinite(ms) ? ms : Date.now();
  const d = new Date(safeMs + VN_OFFSET_MS);
  const nam = d.getUTCFullYear();
  const thang = String(d.getUTCMonth() + 1).padStart(2, '0');
  const ngay = String(d.getUTCDate()).padStart(2, '0');
  const gio = String(d.getUTCHours()).padStart(2, '0');
  const phut = String(d.getUTCMinutes()).padStart(2, '0');
  return {
    ngay: `${nam}-${thang}-${ngay}`,
    ngayGio: `${nam}-${thang}-${ngay} ${gio}:${phut}`,
  };
}

function kiemTraNgayISO(chuoiNgay) {
  const m = NGAY_ISO_REGEX.exec(String(chuoiNgay || '').trim());
  if (!m) return false;
  const nam = Number(m[1]);
  const thang = Number(m[2]);
  const ngay = Number(m[3]);
  const d = new Date(Date.UTC(nam, thang - 1, ngay));
  return d.getUTCFullYear() === nam && d.getUTCMonth() + 1 === thang && d.getUTCDate() === ngay;
}

export function congNgayISO(chuoiNgay, soNgay) {
  const m = NGAY_ISO_REGEX.exec(String(chuoiNgay || '').trim());
  if (!m) return chuoiNgay;
  const baseMs = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const d = new Date(baseMs + Number(soNgay || 0) * DAY_MS);
  const nam = d.getUTCFullYear();
  const thang = String(d.getUTCMonth() + 1).padStart(2, '0');
  const ngay = String(d.getUTCDate()).padStart(2, '0');
  return `${nam}-${thang}-${ngay}`;
}

function catNgan(chuoi, toiDa = 200) {
  const s = String(chuoi || '').replace(/\r?\n/g, ' ').trim();
  return s.length <= toiDa ? s : s.slice(0, toiDa);
}

function xepThuTuLoi(a, b) {
  const tpDiff = Number(b.SO_LAN_TAI_PHAT || 0) - Number(a.SO_LAN_TAI_PHAT || 0);
  if (tpDiff !== 0) return tpDiff;
  const ngayA = String(a.NGAY_KIEM_LAI || '9999-99-99');
  const ngayB = String(b.NGAY_KIEM_LAI || '9999-99-99');
  const ngayDiff = ngayA.localeCompare(ngayB);
  if (ngayDiff !== 0) return ngayDiff;
  return String(a.MA_LOI || '').localeCompare(String(b.MA_LOI || ''));
}

function dinhDangDongMuc(loi) {
  const tp = Number(loi.SO_LAN_TAI_PHAT || 0);
  const kl = loi.NGAY_KIEM_LAI || 'chua dat';
  const tt = loi.TOM_TAT || 'chua doc duoc (khong tom tat)';
  return `${loi.MA_LOI} · ${loi.TRANG_THAI} · TAI_PHAT=${tp} · KIEM_LAI=${kl} · ${tt}`;
}

function tachTuKhoa(tuKhoaRaw) {
  return String(tuKhoaRaw || '')
    .split(/[,;]+/)
    .map((k) => boDauThuong(k))
    .filter(Boolean);
}

function taoKhoaDaDoc(ngucanh, maLoi) {
  const phienKey = ngucanh && ngucanh.phienId ? ngucanh.phienId : `em_${(ngucanh && ngucanh.em) || 'an-danh'}`;
  return `${phienKey}/${chuanHoaMaLoi(maLoi)}`;
}

async function kiemTraDaDocChiTiet(ngucanh, duLieu) {
  const maLoi = chuanHoaMaLoi(duLieu && duLieu.MA_LOI);
  const duongDanDoc = `/tram/doc/loi/chi-tiet?ma=${maLoi}`;
  if (!maLoi) {
    return {
      thieu: ['chua xac dinh MA_LOI de doc chi tiet'],
      doc_truoc: '/tram/doc/loi/danh-sach',
    };
  }
  const daDoc = await ngucanh.kho.get('loi_da_doc', taoKhoaDaDoc(ngucanh, maLoi));
  if (!daDoc) {
    return {
      thieu: [`chua doc chi tiet loi ${maLoi} trong phien hien tai`],
      doc_truoc: duongDanDoc,
    };
  }
  return [];
}

async function demTomTatLoi(kho, ngayHomNay) {
  const dsRaw = await kho.list('loi', '');
  const ds = dsRaw.map((i) => i.giaTri).filter(Boolean);
  let denHan = 0;
  let mo = 0;
  let theoDoi = 0;
  for (const loi of ds) {
    if (loi.TRANG_THAI === 'dong') continue;
    if (loi.TRANG_THAI === 'mo') mo += 1;
    if (loi.TRANG_THAI === 'theo-doi') theoDoi += 1;
    if (loi.NGAY_KIEM_LAI && String(loi.NGAY_KIEM_LAI) <= ngayHomNay) {
      denHan += 1;
    }
  }
  return { den_han: denHan, mo, theo_doi: theoDoi };
}

// Hàm export sẵn để nhánh dau-ngay (hoặc tầng gọi sau) nối dòng LOI_DEN_HAN mà không phải sửa dau-ngay ngay bây giờ.
export async function docTomTatLoi(ngucanh) {
  const vn = layNgayGioVN(ngucanh && ngucanh.bayGio);
  const daLuu = await ngucanh.kho.get('tram_loi_tom_tat', vn.ngay);
  if (daLuu && typeof daLuu === 'object') {
    return {
      ngay: vn.ngay,
      den_han: Number(daLuu.den_han || 0),
      mo: Number(daLuu.mo || 0),
      nguon: 'tram_loi_tom_tat',
      chuoi: `den_han=${Number(daLuu.den_han || 0)}, mo=${Number(daLuu.mo || 0)}`,
    };
  }
  const dem = await demTomTatLoi(ngucanh.kho, vn.ngay);
  return {
    ngay: vn.ngay,
    den_han: dem.den_han,
    mo: dem.mo,
    nguon: 'tinh_truc_tiep',
    chuoi: `den_han=${dem.den_han}, mo=${dem.mo}`,
  };
}

export const nhanhLoi = {
  ma: 'loi',
  ten: 'So loi chong lap',
  quyen_mac_dinh: {
    em1: { doc: true, ghi: true },
    em2: { doc: true, ghi: true },
  },
  cua_doc: [
    {
      ten: 'danh-sach',
      async ham(ngucanh) {
        const dsRaw = await ngucanh.kho.list('loi', '');
        const dangTheo = dsRaw
          .map((item) => item.giaTri)
          .filter((l) => l && (l.TRANG_THAI === 'mo' || l.TRANG_THAI === 'theo-doi'))
          .sort(xepThuTuLoi);

        return {
          muc: dangTheo.map(dinhDangDongMuc),
        };
      },
    },
    {
      ten: 'den-han',
      async ham(ngucanh) {
        const vn = layNgayGioVN(ngucanh.bayGio);
        const dsRaw = await ngucanh.kho.list('loi', '');
        const denHan = dsRaw
          .map((item) => item.giaTri)
          .filter(
            (l) =>
              l &&
              l.TRANG_THAI !== 'dong' &&
              l.NGAY_KIEM_LAI &&
              String(l.NGAY_KIEM_LAI) <= vn.ngay
          )
          .sort(xepThuTuLoi);

        return {
          muc: denHan.map(dinhDangDongMuc),
        };
      },
    },
    {
      ten: 'chi-tiet',
      async ham(ngucanh) {
        const maLoi = chuanHoaMaLoi(ngucanh.thamSo && ngucanh.thamSo.ma);
        if (!maLoi) {
          return {
            ma: 400,
            ketQua: 'TU_CHOI',
            loi: 'thieu tham so ?ma=<MA_LOI> (vd: /tram/doc/loi/chi-tiet?ma=D-901)',
          };
        }
        const loi = await ngucanh.kho.get('loi', maLoi);
        if (!loi) {
          return {
            ma: 404,
            ketQua: 'KHONG_TIM_THAY',
            loi: `khong tim thay loi ${maLoi}`,
          };
        }

        const vn = layNgayGioVN(ngucanh.bayGio);
        await ngucanh.kho.put('loi_da_doc', taoKhoaDaDoc(ngucanh, maLoi), {
          ma_loi: maLoi,
          em: ngucanh.em,
          doc_luc: vn.ngayGio,
        });

        const dong = [
          { ten: 'MA_LOI', giaTri: loi.MA_LOI },
          { ten: 'TOM_TAT', giaTri: loi.TOM_TAT },
          { ten: 'HIEN_TUONG', giaTri: loi.HIEN_TUONG },
          { ten: 'GOC', giaTri: loi.GOC },
          { ten: 'LUAT_MOI', giaTri: loi.LUAT_MOI },
          { ten: 'TU_KHOA_VIEC', giaTri: loi.TU_KHOA_VIEC },
          { ten: 'AI_GAP', giaTri: loi.AI_GAP },
          { ten: 'NGAY_GAP', giaTri: loi.NGAY_GAP },
          { ten: 'NGAY_KIEM_LAI', giaTri: loi.NGAY_KIEM_LAI },
          { ten: 'SO_LAN_KIEM_DAT', giaTri: String(Number(loi.SO_LAN_KIEM_DAT || 0)) },
          { ten: 'SO_LAN_TAI_PHAT', giaTri: String(Number(loi.SO_LAN_TAI_PHAT || 0)) },
          { ten: 'TRANG_THAI', giaTri: loi.TRANG_THAI },
        ];

        const lichSu = Array.isArray(loi.LICH_SU) ? loi.LICH_SU : [];
        const ganNhat = lichSu.slice(-5).reverse();
        if (ganNhat.length === 0) {
          dong.push({ ten: 'LICH_SU', giaTri: 'chua doc duoc (chua co lich su)' });
        } else {
          ganNhat.forEach((sk, idx) => {
            dong.push({
              ten: `LICH_SU_${idx + 1}`,
              giaTri: `${sk.gio || 'chua ro gio'} · ${sk.loai || 'su-kien'} · ${sk.em || 'khong ro'} · ${sk.ghi_chu || 'khong ghi chu'}`,
            });
          });
        }
        dong.push({ ten: 'TONG_LICH_SU', giaTri: String(lichSu.length) });

        return { dong };
      },
    },
    {
      ten: 'tim',
      async ham(ngucanh) {
        const tuRaw = String((ngucanh.thamSo && ngucanh.thamSo.tu) || '').trim();
        const tuChuan = boDauThuong(tuRaw);
        if (!tuChuan) {
          return {
            ma: 400,
            ketQua: 'TU_CHOI',
            loi: 'thieu tham so ?tu=<tu khoa> (vd: /tram/doc/loi/tim?tu=ban tin sang)',
          };
        }

        const dsRaw = await ngucanh.kho.list('loi', '');
        const khop = dsRaw
          .map((item) => item.giaTri)
          .filter((loi) => {
            if (!loi) return false;
            const gop = boDauThuong(
              [loi.TOM_TAT, loi.HIEN_TUONG, loi.GOC, loi.LUAT_MOI, loi.TU_KHOA_VIEC].join(' ')
            );
            return gop.includes(tuChuan);
          })
          .sort(xepThuTuLoi);

        return {
          muc: khop.map(dinhDangDongMuc),
        };
      },
    },
  ],
  khuon_ghi: [
    {
      ten: 'moi',
      dong: [
        { ten: 'MA_LOI', bat_buoc: true, gioi_han: 40, kieu: 'chu' },
        { ten: 'TOM_TAT', bat_buoc: true, gioi_han: 120, kieu: 'chu' },
        { ten: 'HIEN_TUONG', bat_buoc: true, gioi_han: 500, kieu: 'chu' },
        { ten: 'GOC', bat_buoc: true, gioi_han: 500, kieu: 'chu' },
        { ten: 'LUAT_MOI', bat_buoc: true, gioi_han: 300, kieu: 'chu' },
        { ten: 'TU_KHOA_VIEC', bat_buoc: true, gioi_han: 300, kieu: 'chu' },
        { ten: 'AI_GAP', bat_buoc: true, gioi_han: 20, kieu: 'chu' },
        { ten: 'NGAY_KIEM_LAI', bat_buoc: false, gioi_han: 20, kieu: 'ngay' },
      ],
      async ham(ngucanh, duLieu) {
        const maLoi = chuanHoaMaLoi(duLieu.MA_LOI);
        if (!MA_LOI_REGEX.test(maLoi)) {
          return {
            tu_choi: {
              dong: 'MA_LOI',
              ly_do: 'ma loi chi gom chu, so, dau gach ngang/gach duoi (vd: D-150 hoac E1-07)',
              cach_sua: 'dien MA_LOI hop le khong chua khoang trang (vd: D-907)',
            },
          };
        }

        const daCo = await ngucanh.kho.get('loi', maLoi);
        if (daCo) {
          return {
            tu_choi: {
              dong: 'MA_LOI',
              ly_do: 'đã có',
              cach_sua: 'dùng khuôn tai-phat',
            },
          };
        }

        const aiGap = String(duLieu.AI_GAP || '').trim().toLowerCase();
        if (!AI_GAP_HOP_LE.has(aiGap)) {
          return {
            tu_choi: {
              dong: 'AI_GAP',
              ly_do: 'chi chap nhan em1, em2, claude hoac ca-hai',
              cach_sua: 'dien AI_GAP: em1 (hoac em2, claude, ca-hai)',
            },
          };
        }

        const vn = layNgayGioVN(ngucanh.bayGio);
        let ngayKiemLai = congNgayISO(vn.ngay, 3);
        if (duLieu.NGAY_KIEM_LAI && String(duLieu.NGAY_KIEM_LAI).trim()) {
          const rawNgay = String(duLieu.NGAY_KIEM_LAI).trim();
          if (!kiemTraNgayISO(rawNgay)) {
            return {
              tu_choi: {
                dong: 'NGAY_KIEM_LAI',
                ly_do: 'khong dung dinh dang ngay YYYY-MM-DD',
                cach_sua: 'dien dang YYYY-MM-DD (vd: 2026-12-15) hoac de trong de mac dinh +3 ngay',
              },
            };
          }
          ngayKiemLai = rawNgay;
        }

        const banGhi = {
          MA_LOI: maLoi,
          TOM_TAT: duLieu.TOM_TAT,
          HIEN_TUONG: duLieu.HIEN_TUONG,
          GOC: duLieu.GOC,
          LUAT_MOI: duLieu.LUAT_MOI,
          TU_KHOA_VIEC: duLieu.TU_KHOA_VIEC,
          AI_GAP: aiGap,
          NGAY_GAP: vn.ngay,
          NGAY_KIEM_LAI: ngayKiemLai,
          SO_LAN_KIEM_DAT: 0,
          SO_LAN_TAI_PHAT: 0,
          TRANG_THAI: 'mo',
          LICH_SU: [
            {
              loai: 'tao',
              gio: vn.ngayGio,
              em: ngucanh.em,
              ghi_chu: catNgan(duLieu.TOM_TAT, 200),
            },
          ],
        };

        await ngucanh.kho.put('loi', maLoi, banGhi);
        return {
          id: maLoi,
          doc_lai: `/tram/doc/loi/chi-tiet?ma=${maLoi}`,
          dong_them: [
            { ten: 'NGAY_KIEM_LAI', giaTri: ngayKiemLai },
            { ten: 'TRANG_THAI', giaTri: 'mo' },
          ],
        };
      },
    },
    {
      ten: 'tai-phat',
      dong: [
        { ten: 'MA_LOI', bat_buoc: true, gioi_han: 40, kieu: 'chu' },
        { ten: 'MO_TA', bat_buoc: true, gioi_han: 200, kieu: 'chu' },
      ],
      can_truoc: kiemTraDaDocChiTiet,
      async ham(ngucanh, duLieu) {
        const maLoi = chuanHoaMaLoi(duLieu.MA_LOI);
        const loi = await ngucanh.kho.get('loi', maLoi);
        if (!loi) {
          return {
            tu_choi: {
              dong: 'MA_LOI',
              ly_do: `khong tim thay loi ${maLoi}`,
              cach_sua: 'kiem tra /tram/doc/loi/danh-sach va dien dung MA_LOI dang ton tai',
            },
          };
        }

        const vn = layNgayGioVN(ngucanh.bayGio);
        const ngayKiemLaiMoi = congNgayISO(vn.ngay, 3);
        const soLanTaiPhatMoi = Number(loi.SO_LAN_TAI_PHAT || 0) + 1;
        const lichSuMoi = [
          ...(Array.isArray(loi.LICH_SU) ? loi.LICH_SU : []),
          {
            loai: 'tai-phat',
            gio: vn.ngayGio,
            em: ngucanh.em,
            ghi_chu: catNgan(duLieu.MO_TA, 200),
          },
        ];

        const banCapNhat = {
          ...loi,
          SO_LAN_TAI_PHAT: soLanTaiPhatMoi,
          SO_LAN_KIEM_DAT: 0,
          TRANG_THAI: 'mo',
          NGAY_KIEM_LAI: ngayKiemLaiMoi,
          LICH_SU: lichSuMoi,
        };
        await ngucanh.kho.put('loi', maLoi, banCapNhat);

        return {
          id: `${maLoi}-TP${soLanTaiPhatMoi}`,
          doc_lai: `/tram/doc/loi/chi-tiet?ma=${maLoi}`,
          dong_them: [
            { ten: 'LUAT_MOI', giaTri: banCapNhat.LUAT_MOI },
            { ten: 'SO_LAN_TAI_PHAT', giaTri: String(soLanTaiPhatMoi) },
            { ten: 'NGAY_KIEM_LAI', giaTri: ngayKiemLaiMoi },
            { ten: 'TRANG_THAI', giaTri: 'mo' },
          ],
        };
      },
    },
    {
      ten: 'kiem-lai',
      dong: [
        { ten: 'MA_LOI', bat_buoc: true, gioi_han: 40, kieu: 'chu' },
        { ten: 'KET_QUA', bat_buoc: true, gioi_han: 20, kieu: 'chu' },
        { ten: 'GHI_CHU', bat_buoc: true, gioi_han: 200, kieu: 'chu' },
      ],
      can_truoc: kiemTraDaDocChiTiet,
      async ham(ngucanh, duLieu) {
        const maLoi = chuanHoaMaLoi(duLieu.MA_LOI);
        const loi = await ngucanh.kho.get('loi', maLoi);
        if (!loi) {
          return {
            tu_choi: {
              dong: 'MA_LOI',
              ly_do: `khong tim thay loi ${maLoi}`,
              cach_sua: 'kiem tra /tram/doc/loi/danh-sach va dien dung MA_LOI dang ton tai',
            },
          };
        }

        const ketQuaKiem = String(duLieu.KET_QUA || '').trim().toLowerCase();
        if (!KET_QUA_KIEM_HOP_LE.has(ketQuaKiem)) {
          return {
            tu_choi: {
              dong: 'KET_QUA',
              ly_do: 'chi chap nhan dat hoac chua',
              cach_sua: 'dien KET_QUA: dat hoac KET_QUA: chua',
            },
          };
        }

        const vn = layNgayGioVN(ngucanh.bayGio);
        let soLanKiemDatMoi = Number(loi.SO_LAN_KIEM_DAT || 0);
        let trangThaiMoi = loi.TRANG_THAI || 'mo';
        let ngayKiemLaiMoi = loi.NGAY_KIEM_LAI || vn.ngay;

        if (ketQuaKiem === 'dat') {
          soLanKiemDatMoi += 1;
          ngayKiemLaiMoi = congNgayISO(vn.ngay, 7);
          trangThaiMoi = soLanKiemDatMoi >= 3 ? 'dong' : 'theo-doi';
        } else {
          // chua -> giống tai-phat nhưng KHÔNG tăng SO_LAN_TAI_PHAT
          soLanKiemDatMoi = 0;
          trangThaiMoi = 'mo';
          ngayKiemLaiMoi = congNgayISO(vn.ngay, 3);
        }

        const lichSuMoi = [
          ...(Array.isArray(loi.LICH_SU) ? loi.LICH_SU : []),
          {
            loai: 'kiem-lai',
            gio: vn.ngayGio,
            em: ngucanh.em,
            ghi_chu: catNgan(`[${ketQuaKiem}] ${duLieu.GHI_CHU}`, 200),
          },
        ];

        const banCapNhat = {
          ...loi,
          SO_LAN_KIEM_DAT: soLanKiemDatMoi,
          TRANG_THAI: trangThaiMoi,
          NGAY_KIEM_LAI: ngayKiemLaiMoi,
          LICH_SU: lichSuMoi,
        };
        await ngucanh.kho.put('loi', maLoi, banCapNhat);

        const dongThem = [
          { ten: 'TRANG_THAI', giaTri: trangThaiMoi },
          { ten: 'SO_LAN_KIEM_DAT', giaTri: String(soLanKiemDatMoi) },
          { ten: 'SO_LAN_TAI_PHAT', giaTri: String(Number(banCapNhat.SO_LAN_TAI_PHAT || 0)) },
          { ten: 'NGAY_KIEM_LAI', giaTri: ngayKiemLaiMoi },
        ];
        if (ketQuaKiem === 'chua') {
          dongThem.push({ ten: 'LUAT_MOI', giaTri: banCapNhat.LUAT_MOI });
        }

        return {
          id: `${maLoi}-KL${lichSuMoi.length}`,
          doc_lai: `/tram/doc/loi/chi-tiet?ma=${maLoi}`,
          dong_them: dongThem,
        };
      },
    },
  ],
  viec_dinh_ky: [
    {
      ma: 'loi-den-han',
      gio: '06:50',
      cua_so_phut: 10,
      async ham(ngucanh) {
        const vn = layNgayGioVN(ngucanh.bayGio);
        const dem = await demTomTatLoi(ngucanh.kho, vn.ngay);
        await ngucanh.kho.put('tram_loi_tom_tat', vn.ngay, {
          den_han: dem.den_han,
          mo: dem.mo,
        });
        return `den_han=${dem.den_han}, mo=${dem.mo}`;
      },
    },
  ],
  async canh_bao_khi_mo_viec(ngucanh, maViec) {
    const viec = await ngucanh.kho.get('viec', maViec);
    if (!viec) return [];
    const noiDungViec = boDauThuong(`${viec.TEN_VIEC || ''} ${viec.BUOC || ''}`);
    if (!noiDungViec) return [];

    const dsRaw = await ngucanh.kho.list('loi', '');
    const khop = [];
    for (const item of dsRaw) {
      const loi = item && item.giaTri;
      if (!loi || loi.TRANG_THAI === 'dong') continue;
      const dsTuKhoa = tachTuKhoa(loi.TU_KHOA_VIEC);
      if (dsTuKhoa.some((kw) => noiDungViec.includes(kw))) {
        khop.push(loi);
      }
    }

    khop.sort(xepThuTuLoi);
    return khop
      .slice(0, 3)
      .map((loi) => `LOI ${loi.MA_LOI} (tai phat ${Number(loi.SO_LAN_TAI_PHAT || 0)}): ${loi.LUAT_MOI}`);
  },
};

export default nhanhLoi;
