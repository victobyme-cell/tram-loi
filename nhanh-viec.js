// nhanh-viec.js — Nhánh mẫu "viec" (đọc + ghi: moi, cho-dung, xong)
// KHÔNG dùng kiểu "ma" ở nhánh mẫu L0. KHÔNG thư viện ngoài.

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const AI_LAM_HOP_LE = new Set(['em1', 'em2', 'chung']);
const CHO_AI_HOP_LE = new Set(['tung', 'claude', 'em1', 'em2', 'khong']);
const AI_GIAO_HOP_LE = new Set(['tung', 'claude']);

function dinhDangNgayGioNganVN(bayGio) {
  const raw = typeof bayGio === 'function' ? bayGio() : bayGio;
  const ms = raw instanceof Date ? raw.getTime() : (typeof raw === 'number' ? raw : Date.parse(raw));
  const d = new Date((Number.isFinite(ms) ? ms : Date.now()) + VN_OFFSET_MS);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  const ss = String(d.getUTCSeconds()).padStart(2, '0');
  return {
    ngayGio: `${y}-${m}-${day} ${hh}:${mm}`,
    khoaThoiGian: `${y}${m}${day}_${hh}${mm}${ss}`,
  };
}

function soSanhHan(a, b) {
  return String(a.HAN || '9999-99-99 99:99').localeCompare(String(b.HAN || '9999-99-99 99:99'));
}

async function sinhMaViecMoi(kho) {
  const ds = await kho.list('viec', 'V-');
  let maxSo = 0;
  for (const item of ds) {
    const m = /^V-(\d+)$/.exec(String(item.khoa || ''));
    if (m) {
      const so = Number(m[1]);
      if (so > maxSo) maxSo = so;
    }
  }
  return `V-${String(maxSo + 1).padStart(3, '0')}`;
}

export const nhanhViec = {
  ma: 'viec',
  ten: 'Quan ly cong viec',
  quyen_mac_dinh: {
    em1: { doc: true, ghi: true },
    em2: { doc: true, ghi: true },
  },
  cua_doc: [
    {
      ten: 'danh-sach',
      async ham(ngucanh) {
        const dsRaw = await ngucanh.kho.list('viec', '');
        const cuaEm = dsRaw
          .map((item) => item.giaTri)
          .filter((v) => v && (v.AI_LAM === ngucanh.em || v.AI_LAM === 'chung'))
          .sort(soSanhHan);

        const muc = cuaEm.map(
          (v) =>
            `${v.MA_VIEC} | ${v.TEN_VIEC || 'chua doc duoc (khong ten)'} | AI_LAM=${v.AI_LAM} | CHO_AI=${v.CHO_AI} | HAN=${v.HAN} | TRANG_THAI=${v.TRANG_THAI}`
        );
        return { muc };
      },
    },
    {
      ten: 'chi-tiet',
      async ham(ngucanh) {
        const maViec = String((ngucanh.thamSo && ngucanh.thamSo.ma) || '').trim();
        if (!maViec) {
          return {
            ma: 400,
            ketQua: 'TU_CHOI',
            loi: 'thieu tham so ?ma=<MA_VIEC> (vd: /tram/doc/viec/chi-tiet?ma=V-001)',
          };
        }
        const viec = await ngucanh.kho.get('viec', maViec);
        if (!viec) {
          return {
            ma: 404,
            ketQua: 'KHONG_TIM_THAY',
            loi: `khong tim thay viec ${maViec}`,
          };
        }
        const dsChoDung = await ngucanh.kho.list('viec_cho_dung', `${maViec}/`);
        const moiNhat = dsChoDung.length > 0 ? dsChoDung[dsChoDung.length - 1].giaTri : null;

        const dong = [
          { ten: 'MA_VIEC', giaTri: viec.MA_VIEC },
          { ten: 'TEN_VIEC', giaTri: viec.TEN_VIEC },
          { ten: 'AI_LAM', giaTri: viec.AI_LAM },
          { ten: 'BUOC', giaTri: viec.BUOC },
          { ten: 'CHO_AI', giaTri: viec.CHO_AI },
          { ten: 'HAN', giaTri: viec.HAN },
          { ten: 'KET_QUA', giaTri: viec.KET_QUA, lyDo: 'chua co ket qua' },
          { ten: 'AI_GIAO', giaTri: viec.AI_GIAO },
          { ten: 'GIAO_LUC', giaTri: viec.GIAO_LUC },
          { ten: 'GIOI_HAN', giaTri: viec.GIOI_HAN, lyDo: 'khong dat gioi han' },
          { ten: 'TRANG_THAI', giaTri: viec.TRANG_THAI },
        ];

        if (moiNhat) {
          dong.push({ ten: 'CHO_DUNG_BUOC_DANG_TOI', giaTri: moiNhat.BUOC_DANG_TOI });
          dong.push({ ten: 'CHO_DUNG_KET_QUA_GIUA_CHUNG', giaTri: moiNhat.KET_QUA_GIUA_CHUNG });
          dong.push({ ten: 'CHO_DUNG_VIEC_CON_LAI', giaTri: moiNhat.VIEC_CON_LAI });
          dong.push({ ten: 'CHO_DUNG_CHUA_KIEM', giaTri: moiNhat.CHUA_KIEM });
          dong.push({ ten: 'CHO_DUNG_GIO_DUNG', giaTri: moiNhat.GIO_DUNG });
        } else {
          dong.push({ ten: 'CHO_DUNG', giaTri: 'chua doc duoc (chua co cho dung)' });
        }

        return { maViec: viec.MA_VIEC, dong };
      },
    },
  ],
  khuon_ghi: [
    {
      ten: 'moi',
      dong: [
        { ten: 'TEN_VIEC', bat_buoc: true, gioi_han: 200, kieu: 'chu' },
        { ten: 'AI_LAM', bat_buoc: true, gioi_han: 20, kieu: 'chu' },
        { ten: 'BUOC', bat_buoc: true, gioi_han: 300, kieu: 'chu' },
        { ten: 'CHO_AI', bat_buoc: true, gioi_han: 20, kieu: 'chu' },
        { ten: 'HAN', bat_buoc: true, gioi_han: 40, kieu: 'ngay' },
        { ten: 'AI_GIAO', bat_buoc: true, gioi_han: 20, kieu: 'chu' },
        { ten: 'GIOI_HAN', bat_buoc: false, gioi_han: 300, kieu: 'chu' },
      ],
      async ham(ngucanh, duLieu) {
        if (!AI_LAM_HOP_LE.has(duLieu.AI_LAM)) {
          return {
            tu_choi: {
              dong: 'AI_LAM',
              ly_do: 'chi chap nhan em1, em2 hoac chung',
              cach_sua: 'dien AI_LAM: em1 (hoac em2, chung)',
            },
          };
        }
        if (!CHO_AI_HOP_LE.has(duLieu.CHO_AI)) {
          return {
            tu_choi: {
              dong: 'CHO_AI',
              ly_do: 'chi chap nhan tung, claude, em1, em2 hoac khong',
              cach_sua: 'dien CHO_AI: khong (hoac tung, claude, em1, em2)',
            },
          };
        }
        if (!AI_GIAO_HOP_LE.has(duLieu.AI_GIAO)) {
          return {
            tu_choi: {
              dong: 'AI_GIAO',
              ly_do: 'chi chap nhan tung hoac claude',
              cach_sua: 'dien AI_GIAO: tung (hoac claude)',
            },
          };
        }

        const maViec = await sinhMaViecMoi(ngucanh.kho);
        const vn = dinhDangNgayGioNganVN(ngucanh.bayGio);
        const banGhi = {
          MA_VIEC: maViec,
          TEN_VIEC: duLieu.TEN_VIEC,
          AI_LAM: duLieu.AI_LAM,
          BUOC: duLieu.BUOC,
          CHO_AI: duLieu.CHO_AI,
          HAN: duLieu.HAN,
          KET_QUA: 'chua doc duoc (chua xong)',
          AI_GIAO: duLieu.AI_GIAO,
          GIAO_LUC: vn.ngayGio,
          GIOI_HAN: duLieu.GIOI_HAN || 'khong dat gioi han',
          TRANG_THAI: duLieu.CHO_AI === 'khong' ? 'dang-lam' : 'cho',
        };
        await ngucanh.kho.put('viec', maViec, banGhi);
        return {
          id: maViec,
          doc_lai: `/tram/doc/viec/chi-tiet?ma=${maViec}`,
        };
      },
    },
    {
      ten: 'cho-dung',
      dong: [
        { ten: 'MA_VIEC', bat_buoc: true, gioi_han: 40, kieu: 'chu' },
        { ten: 'BUOC_DANG_TOI', bat_buoc: true, gioi_han: 300, kieu: 'chu' },
        { ten: 'KET_QUA_GIUA_CHUNG', bat_buoc: true, gioi_han: 500, kieu: 'chu' },
        { ten: 'VIEC_CON_LAI', bat_buoc: true, gioi_han: 500, kieu: 'chu' },
        { ten: 'CHUA_KIEM', bat_buoc: true, gioi_han: 300, kieu: 'chu' },
        { ten: 'GIO_DUNG', bat_buoc: true, gioi_han: 40, kieu: 'gio' },
      ],
      async ham(ngucanh, duLieu) {
        const viec = await ngucanh.kho.get('viec', duLieu.MA_VIEC);
        if (!viec) {
          return {
            tu_choi: {
              dong: 'MA_VIEC',
              ly_do: `khong tim thay viec ${duLieu.MA_VIEC}`,
              cach_sua: 'kiem tra /tram/doc/viec/danh-sach va dien dung MA_VIEC dang ton tai',
            },
          };
        }
        const vn = dinhDangNgayGioNganVN(ngucanh.bayGio);
        const khoaChoDung = `${duLieu.MA_VIEC}/${vn.khoaThoiGian}_${duLieu.MA}`;
        await ngucanh.kho.put('viec_cho_dung', khoaChoDung, {
          MA_VIEC: duLieu.MA_VIEC,
          BUOC_DANG_TOI: duLieu.BUOC_DANG_TOI,
          KET_QUA_GIUA_CHUNG: duLieu.KET_QUA_GIUA_CHUNG,
          VIEC_CON_LAI: duLieu.VIEC_CON_LAI,
          CHUA_KIEM: duLieu.CHUA_KIEM,
          GIO_DUNG: duLieu.GIO_DUNG,
        });
        await ngucanh.kho.put('viec', duLieu.MA_VIEC, {
          ...viec,
          BUOC: duLieu.BUOC_DANG_TOI,
        });
        return {
          id: `${duLieu.MA_VIEC}-CD`,
          doc_lai: `/tram/doc/viec/chi-tiet?ma=${duLieu.MA_VIEC}`,
        };
      },
    },
    {
      ten: 'xong',
      dong: [
        { ten: 'MA_VIEC', bat_buoc: true, gioi_han: 40, kieu: 'chu' },
        { ten: 'KET_QUA', bat_buoc: true, gioi_han: 500, kieu: 'chu' },
      ],
      async ham(ngucanh, duLieu) {
        const viec = await ngucanh.kho.get('viec', duLieu.MA_VIEC);
        if (!viec) {
          return {
            tu_choi: {
              dong: 'MA_VIEC',
              ly_do: `khong tim thay viec ${duLieu.MA_VIEC}`,
              cach_sua: 'dien dung MA_VIEC dang ton tai tu /tram/doc/viec/danh-sach',
            },
          };
        }
        await ngucanh.kho.put('viec', duLieu.MA_VIEC, {
          ...viec,
          TRANG_THAI: 'xong',
          CHO_AI: 'khong',
          KET_QUA: duLieu.KET_QUA,
        });
        return {
          id: duLieu.MA_VIEC,
          doc_lai: `/tram/doc/viec/chi-tiet?ma=${duLieu.MA_VIEC}`,
        };
      },
    },
  ],
  viec_dinh_ky: [],
  async canh_bao_khi_mo_viec(ngucanh, maViec) {
    const viec = await ngucanh.kho.get('viec', maViec);
    if (!viec) return [];
    const cb = [];
    const dsChoDung = await ngucanh.kho.list('viec_cho_dung', `${maViec}/`);
    const moiNhat = dsChoDung.length > 0 ? dsChoDung[dsChoDung.length - 1].giaTri : null;
    if (moiNhat && moiNhat.CHUA_KIEM && viec.TRANG_THAI !== 'xong') {
      cb.push(`Viec ${maViec} con muc chua kiem o cho dung: ${moiNhat.CHUA_KIEM}`);
    }
    if (viec.GIOI_HAN && viec.GIOI_HAN !== 'khong dat gioi han') {
      cb.push(`Gioi han viec ${maViec}: ${viec.GIOI_HAN}`);
    }
    return cb;
  },
};

export default nhanhViec;
