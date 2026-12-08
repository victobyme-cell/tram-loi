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
  // Tổng cộng 16 mục dữ liệu giả (< 30 mục): 5 việc + 3 chỗ dừng + 2 dòng quyền mẫu + 6 lỗi mẫu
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
    loi: {
      'D-901': {
        MA_LOI: 'D-901',
        TOM_TAT: 'Quen doc the phong truoc khi ghi',
        HIEN_TUONG: 'Soan bai sang bo qua ghi chu moi nhat trong the phong',
        GOC: 'Mo khuon ghi ngay ma khong doc bang dau ngay truoc',
        LUAT_MOI: 'Luon doc the phong va dau ngay truoc khi soan ban tin sang',
        TU_KHOA_VIEC: 'ban-tin, 08:30, bản tin sáng, bai dang sang',
        AI_GAP: 'em1',
        NGAY_GAP: '2026-12-01',
        NGAY_KIEM_LAI: '2026-12-07',
        SO_LAN_KIEM_DAT: 0,
        SO_LAN_TAI_PHAT: 2,
        TRANG_THAI: 'mo',
        LICH_SU: [
          { loai: 'tao', gio: '2026-12-01 08:35', em: 'em1', ghi_chu: 'Quen doc the phong truoc khi ghi' },
          { loai: 'tai-phat', gio: '2026-12-03 08:32', em: 'em1', ghi_chu: 'Lap lai trong ca sang thu tu' },
          { loai: 'tai-phat', gio: '2026-12-05 08:31', em: 'em1', ghi_chu: 'Chua mo dau ngay truoc khi gui ban nhap' },
        ],
      },
      'D-902': {
        MA_LOI: 'D-902',
        TOM_TAT: 'Ghi gio uoc luong thay vi gio thuc',
        HIEN_TUONG: 'Moc gio dung lech 15 phut so voi dong ho UTC+7',
        GOC: 'Tu nhap gio theo tri nho khi cat clip',
        LUAT_MOI: 'Lay dung gio he thong UTC+7, khong ghi gio uoc luong',
        TU_KHOA_VIEC: 'clip, cat tho, thu muc anh',
        AI_GAP: 'em2',
        NGAY_GAP: '2026-12-03',
        NGAY_KIEM_LAI: '2026-12-08',
        SO_LAN_KIEM_DAT: 0,
        SO_LAN_TAI_PHAT: 1,
        TRANG_THAI: 'mo',
        LICH_SU: [
          { loai: 'tao', gio: '2026-12-03 11:20', em: 'em2', ghi_chu: 'Ghi gio uoc luong thay vi gio thuc' },
          { loai: 'tai-phat', gio: '2026-12-05 11:05', em: 'em2', ghi_chu: 'Nhap gio lam tron khi chot ban cat tho' },
        ],
      },
      'D-903': {
        MA_LOI: 'D-903',
        TOM_TAT: 'Gui khuon ghi thieu dong MA chong trung',
        HIEN_TUONG: 'Gui ban cap nhat kich ban bi tu choi do quen dong MA',
        GOC: 'Go tay lai khuon thay vi bam lay khuon tu tram',
        LUAT_MOI: 'Luon goi GET /tram/khuon truoc va dien MA duy nhat',
        TU_KHOA_VIEC: 'kich ban, ghi chu, soat loi',
        AI_GAP: 'ca-hai',
        NGAY_GAP: '2026-11-28',
        NGAY_KIEM_LAI: '2026-12-10',
        SO_LAN_KIEM_DAT: 2,
        SO_LAN_TAI_PHAT: 1,
        TRANG_THAI: 'theo-doi',
        LICH_SU: [
          { loai: 'tao', gio: '2026-11-28 09:10', em: 'em1', ghi_chu: 'Gui khuon ghi thieu dong MA chong trung' },
          { loai: 'tai-phat', gio: '2026-11-30 14:00', em: 'em2', ghi_chu: 'Quen MA khi ghi chu kich ban' },
          { loai: 'kiem-lai', gio: '2026-12-02 10:00', em: 'em1', ghi_chu: '[dat] Ca hai deu lay khuon chuan' },
          { loai: 'kiem-lai', gio: '2026-12-05 10:00', em: 'em2', ghi_chu: '[dat] Khong con thieu dong MA' },
        ],
      },
      'D-904': {
        MA_LOI: 'D-904',
        TOM_TAT: 'Chuyen duyet khi chua kiem du gioi han so y',
        HIEN_TUONG: 'Khung noi dung gui duyet co 8 y thay vi toi da 5 y',
        GOC: 'Khong doc muc GIOI_HAN trong chi tiet viec truoc khi chot',
        LUAT_MOI: 'Doi chieu muc GIOI_HAN va dem so y truoc khi chuyen duyet',
        TU_KHOA_VIEC: 'khung noi dung, phan hoi, duyet',
        AI_GAP: 'claude',
        NGAY_GAP: '2026-12-05',
        NGAY_KIEM_LAI: '2026-12-08',
        SO_LAN_KIEM_DAT: 0,
        SO_LAN_TAI_PHAT: 0,
        TRANG_THAI: 'mo',
        LICH_SU: [
          { loai: 'tao', gio: '2026-12-05 15:40', em: 'em1', ghi_chu: 'Chuyen duyet khi chua kiem du gioi han so y' },
        ],
      },
      'D-905': {
        MA_LOI: 'D-905',
        TOM_TAT: 'Tam dung viec giua chung nhung quen ghi cho dung',
        HIEN_TUONG: 'Ca sau khong biet buoc nao chua kiem tren man nho',
        GOC: 'Chuyen sang viec khac ngay khi chua chot khuon cho-dung',
        LUAT_MOI: 'Truoc khi doi viec phai gui xong khuon viec/cho-dung',
        TU_KHOA_VIEC: 'cho dung, gio len bai, chot gio',
        AI_GAP: 'em1',
        NGAY_GAP: '2026-12-02',
        NGAY_KIEM_LAI: '2026-12-12',
        SO_LAN_KIEM_DAT: 1,
        SO_LAN_TAI_PHAT: 0,
        TRANG_THAI: 'theo-doi',
        LICH_SU: [
          { loai: 'tao', gio: '2026-12-02 16:15', em: 'em1', ghi_chu: 'Tam dung viec giua chung nhung quen ghi cho dung' },
          { loai: 'kiem-lai', gio: '2026-12-06 16:00', em: 'em1', ghi_chu: '[dat] Da ghi cho dung day du' },
        ],
      },
      'D-906': {
        MA_LOI: 'D-906',
        TOM_TAT: 'Dat ten tep nhap khong theo ma viec',
        HIEN_TUONG: 'Tep nhap lan vao thu muc chung kho tim lai',
        GOC: 'Luu nhanh khong gan tien to ma viec',
        LUAT_MOI: 'Luon dat tien to ma viec o dau ten tep nhap',
        TU_KHOA_VIEC: 'phan nhom, tep nhap, thu muc',
        AI_GAP: 'em2',
        NGAY_GAP: '2026-11-15',
        NGAY_KIEM_LAI: '2026-12-05',
        SO_LAN_KIEM_DAT: 3,
        SO_LAN_TAI_PHAT: 0,
        TRANG_THAI: 'dong',
        LICH_SU: [
          { loai: 'tao', gio: '2026-11-15 17:00', em: 'em2', ghi_chu: 'Dat ten tep nhap khong theo ma viec' },
          { loai: 'kiem-lai', gio: '2026-11-20 17:00', em: 'em2', ghi_chu: '[dat] Lan 1 dung quy tac' },
          { loai: 'kiem-lai', gio: '2026-11-27 17:00', em: 'em2', ghi_chu: '[dat] Lan 2 dung quy tac' },
          { loai: 'kiem-lai', gio: '2026-12-04 17:00', em: 'em2', ghi_chu: '[dat] Lan 3 dat chuan, dong loi' },
        ],
      },
    },
    tram_quyen: {
      'em1:dau-ngay': { em: 'em1', nhanh: 'dau-ngay', doc: true, ghi: false },
      'em2:dau-ngay': { em: 'em2', nhanh: 'dau-ngay', doc: true, ghi: false },
    },
  };
}
