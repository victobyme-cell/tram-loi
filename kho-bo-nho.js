// kho-bo-nho.js — Kho giả trong bộ nhớ (mọi hàm async) + dữ liệu giả dưới 30 mục.
// KHÔNG số điện thoại, KHÔNG địa chỉ, KHÔNG tên người thật, KHÔNG link ngoài, KHÔNG chuỗi >= 9 chữ số.

function saoChep(giaTri) {
  if (giaTri === null || giaTri === undefined) return giaTri;
  if (typeof structuredClone === 'function') {
    return structuredClone(giaTri);
  }
  return JSON.parse(JSON.stringify(giaTri));
}

export function taoKhoBoNho(duLieuBanDau = null) {
  const cacBang = new Map();

  function layBang(bang) {
    let b = cacBang.get(bang);
    if (!b) {
      b = new Map();
      cacBang.set(bang, b);
    }
    return b;
  }

  if (duLieuBanDau && typeof duLieuBanDau === 'object') {
    for (const [tenBang, mucBang] of Object.entries(duLieuBanDau)) {
      const b = layBang(tenBang);
      if (mucBang && typeof mucBang === 'object') {
        for (const [khoa, giaTri] of Object.entries(mucBang)) {
          b.set(khoa, saoChep(giaTri));
        }
      }
    }
  }

  return {
    async get(bang, khoa) {
      const b = cacBang.get(bang);
      if (!b || !b.has(khoa)) return null;
      return saoChep(b.get(khoa));
    },

    async put(bang, khoa, giatri) {
      const b = layBang(bang);
      b.set(String(khoa), saoChep(giatri));
      return true;
    },

    async list(bang, tienTo = '') {
      const b = cacBang.get(bang);
      if (!b) return [];
      const prefix = String(tienTo || '');
      const out = [];
      for (const [khoa, giaTri] of b.entries()) {
        if (!prefix || khoa.startsWith(prefix)) {
          out.push({ khoa, giaTri: saoChep(giaTri) });
        }
      }
      out.sort((a, bItem) => a.khoa.localeCompare(bItem.khoa));
      return out;
    },

    async del(bang, khoa) {
      const b = cacBang.get(bang);
      if (!b) return false;
      return b.delete(String(khoa));
    },
  };
}

export function taoDuLieuGia() {
  // Tổng cộng 10 mục dữ liệu giả (< 30 mục): 5 việc + 3 chỗ dừng + 2 dòng quyền mẫu
  return {
    viec: {
      'V-001': {
        MA_VIEC: 'V-001',
        TEN_VIEC: 'Kiem bai dang sang',
        AI_LAM: 'em1',
        BUOC: 'Buoc 2: soat loi chinh ta va gio len bai',
        CHO_AI: 'khong',
        HAN: '2026-12-08 09:30',
        KET_QUA: 'chua doc duoc (dang lam)',
        AI_GIAO: 'tung',
        GIAO_LUC: '2026-12-08 07:00',
        GIOI_HAN: 'khong chen duong dan ngoai',
        TRANG_THAI: 'dang-lam',
      },
      'V-002': {
        MA_VIEC: 'V-002',
        TEN_VIEC: 'Noi clip 03',
        AI_LAM: 'em1',
        BUOC: 'Buoc 3: cho duyet ban cat tho',
        CHO_AI: 'tung',
        HAN: '2026-12-08 11:00',
        KET_QUA: 'chua doc duoc (dang cho duyet)',
        AI_GIAO: 'tung',
        GIAO_LUC: '2026-12-08 07:15',
        GIOI_HAN: 'thoi luong duoi 45 giay',
        TRANG_THAI: 'cho',
      },
      'V-003': {
        MA_VIEC: 'V-003',
        TEN_VIEC: 'Gom ghi chu kich ban tuan',
        AI_LAM: 'em1',
        BUOC: 'Buoc 1: cho ban phan hoi khung noi dung',
        CHO_AI: 'claude',
        HAN: '2026-12-08 15:00',
        KET_QUA: 'chua doc duoc (dang cho phan hoi)',
        AI_GIAO: 'claude',
        GIAO_LUC: '2026-12-08 07:30',
        GIOI_HAN: 'toi da 5 y chinh',
        TRANG_THAI: 'cho',
      },
      'V-004': {
        MA_VIEC: 'V-004',
        TEN_VIEC: 'Ra soat tep mau catalog',
        AI_LAM: 'em2',
        BUOC: 'Buoc 1: doi chieu 4 mau nen sang',
        CHO_AI: 'khong',
        HAN: '2026-12-08 14:00',
        KET_QUA: 'chua doc duoc (dang lam)',
        AI_GIAO: 'tung',
        GIAO_LUC: '2026-12-08 08:00',
        GIOI_HAN: 'chi dung tep noi bo',
        TRANG_THAI: 'dang-lam',
      },
      'V-005': {
        MA_VIEC: 'V-005',
        TEN_VIEC: 'Don thu muc anh cuoi ngay',
        AI_LAM: 'em2',
        BUOC: 'Hoan tat phan nhom 3 thu muc',
        CHO_AI: 'khong',
        HAN: '2026-12-07 20:00',
        KET_QUA: 'Da gom xong 3 thu muc, khong thieu tep',
        AI_GIAO: 'claude',
        GIAO_LUC: '2026-12-07 17:00',
        GIOI_HAN: 'khong xoa tep goc',
        TRANG_THAI: 'xong',
      },
    },
    viec_cho_dung: {
      'V-001/20261208_0810': {
        MA_VIEC: 'V-001',
        BUOC_DANG_TOI: 'Da soat xong 2 doan mo dau',
        KET_QUA_GIUA_CHUNG: 'Giu tieu de ngan gon, dung giong trung tinh',
        VIEC_CON_LAI: 'Kiem lai doan ket va gio dang',
        CHUA_KIEM: 'Chua kiem ban xem thu tren man nho',
        GIO_DUNG: '2026-12-08 08:10',
      },
      'V-002/20261208_0840': {
        MA_VIEC: 'V-002',
        BUOC_DANG_TOI: 'Da noi xong 3 doan clip 03',
        KET_QUA_GIUA_CHUNG: 'Ban cat tho dai 38 giay, am thanh deu',
        VIEC_CON_LAI: 'Cho tung duyet de chen chu thich',
        CHUA_KIEM: 'Chua kiem le chu tren khung doc',
        GIO_DUNG: '2026-12-08 08:40',
      },
      'V-004/20261208_0850': {
        MA_VIEC: 'V-004',
        BUOC_DANG_TOI: 'Da kiem 2/4 mau nen sang',
        KET_QUA_GIUA_CHUNG: '2 mau dau dat do sang deu',
        VIEC_CON_LAI: 'Kiem not 2 mau con lai',
        CHUA_KIEM: 'Chua kiem can bang mau trang',
        GIO_DUNG: '2026-12-08 08:50',
      },
    },
    tram_quyen: {
      'em1:dau-ngay': { em: 'em1', nhanh: 'dau-ngay', doc: true, ghi: false },
      'em2:dau-ngay': { em: 'em2', nhanh: 'dau-ngay', doc: true, ghi: false },
    },
  };
}
