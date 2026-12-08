// nhanh-dau-ngay.js — Nhánh mẫu "dau-ngay" (chỉ đọc + 2 việc định kỳ + cảnh báo khi mở việc)
// KHÔNG thư viện ngoài, KHÔNG phụ thuộc trình duyệt hay Node.

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

function chuoiNgayGioVN(bayGio) {
  const raw = typeof bayGio === 'function' ? bayGio() : bayGio;
  const ms = raw instanceof Date ? raw.getTime() : (typeof raw === 'number' ? raw : Date.parse(raw));
  const d = new Date((Number.isFinite(ms) ? ms : Date.now()) + VN_OFFSET_MS);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return { ngay: `${y}-${m}-${day}`, ngayGio: `${y}-${m}-${day} ${hh}:${mm}` };
}

function soSanhHan(a, b) {
  return String(a.HAN || '9999-99-99 99:99').localeCompare(String(b.HAN || '9999-99-99 99:99'));
}

function tomTatDanhSachViec(ds) {
  if (!ds.length) return 'khong co';
  return ds
    .map((v) => `${v.MA_VIEC} (${v.TEN_VIEC || v.BUOC || 'khong ten'} | han ${v.HAN || 'chua ro'})`)
    .join(' ; ');
}

export const nhanhDauNgay = {
  ma: 'dau-ngay',
  ten: 'Dau ngay (chi doc)',
  quyen_mac_dinh: {
    em1: { doc: true, ghi: false },
    em2: { doc: true, ghi: false },
  },
  cua_doc: [
    {
      ten: 'hom-nay',
      async ham(ngucanh) {
        const dsRaw = await ngucanh.kho.list('viec', '');
        const tatCaViec = dsRaw.map((item) => item.giaTri).filter(Boolean);
        const viecChuaXong = tatCaViec.filter((v) => v.TRANG_THAI !== 'xong').sort(soSanhHan);

        if (ngucanh.em === 'em2') {
          const viecEm2 = viecChuaXong.filter((v) => v.AI_LAM === 'em2' || v.AI_LAM === 'chung');
          return {
            dong: [
              { ten: 'SO_TAY_BAN', giaTri: 'chua doc duoc (chua noi nguon)' },
              { ten: 'THAY_DOI_CHUA_NAM', giaTri: 'chua doc duoc (chua noi nguon)' },
              { ten: 'AN_NINH_HOM_NAY', giaTri: 'chua doc duoc (chua noi nguon)' },
              { ten: 'CANH_BAO', giaTri: 'chua doc duoc (chua noi nguon)' },
              { ten: 'VIEC_DO', giaTri: tomTatDanhSachViec(viecEm2) },
            ],
          };
        }

        // Mặc định cho em1: đúng 5 dòng theo đề
        const viecEm1 = viecChuaXong.filter((v) => v.AI_LAM === 'em1' || v.AI_LAM === 'chung');
        const choTung = viecChuaXong.filter((v) => v.CHO_AI === 'tung');
        const choClaudeHoacEm2 = viecChuaXong.filter((v) => v.CHO_AI === 'claude' || v.CHO_AI === 'em2');

        return {
          dong: [
            { ten: 'VIEC_DO_THEO_HAN', giaTri: tomTatDanhSachViec(viecEm1) },
            { ten: 'CHO_TUNG', giaTri: tomTatDanhSachViec(choTung) },
            { ten: 'CHO_CLAUDE_HOAC_EM2', giaTri: tomTatDanhSachViec(choClaudeHoacEm2) },
            { ten: 'THAY_DOI_CHUA_NAM', giaTri: 'chua doc duoc (chua noi nguon)' },
            { ten: 'LICH_KE_TIEP', giaTri: 'chua doc duoc (chua noi nguon)' },
          ],
        };
      },
    },
  ],
  khuon_ghi: [],
  viec_dinh_ky: [
    {
      ma: 'chot-dau-ngay',
      gio: '06:45',
      cua_so_phut: 10,
      async ham(ngucanh) {
        const vn = chuoiNgayGioVN(ngucanh.bayGio);
        const ds = await ngucanh.kho.list('viec', '');
        const chuaXong = ds.filter((i) => i.giaTri && i.giaTri.TRANG_THAI !== 'xong').length;
        await ngucanh.kho.put('dau_ngay_chot', `sang/${vn.ngay}`, {
          ngay: vn.ngay,
          luc: vn.ngayGio,
          so_viec_chua_xong: chuaXong,
          nguoi_chay: ngucanh.em,
        });
        return `da chot dau ngay (${chuaXong} viec dang mo)`;
      },
    },
    {
      ma: 'tong-ket-cuoi-ngay',
      gio: '23:50',
      cua_so_phut: 10,
      async ham(ngucanh) {
        const vn = chuoiNgayGioVN(ngucanh.bayGio);
        const ds = await ngucanh.kho.list('viec', '');
        const daXong = ds.filter((i) => i.giaTri && i.giaTri.TRANG_THAI === 'xong').length;
        await ngucanh.kho.put('dau_ngay_chot', `toi/${vn.ngay}`, {
          ngay: vn.ngay,
          luc: vn.ngayGio,
          so_viec_xong: daXong,
          nguoi_chay: ngucanh.em,
        });
        return `da tong ket cuoi ngay (${daXong} viec da xong)`;
      },
    },
  ],
  async canh_bao_khi_mo_viec(ngucanh, maViec) {
    const viec = await ngucanh.kho.get('viec', maViec);
    if (!viec) return [];
    const canhBao = [];
    const vn = chuoiNgayGioVN(ngucanh.bayGio);
    if (viec.TRANG_THAI !== 'xong' && viec.HAN && String(viec.HAN) < vn.ngayGio) {
      canhBao.push(`Dau ngay: viec ${maViec} da qua han (${viec.HAN})`);
    }
    if (viec.TRANG_THAI !== 'xong' && (viec.CHO_AI === 'tung' || viec.CHO_AI === 'claude')) {
      canhBao.push(`Dau ngay: viec ${maViec} dang cho ${viec.CHO_AI}, khong tu y chot truoc khi duoc duyet`);
    }
    return canhBao;
  },
};

export default nhanhDauNgay;
