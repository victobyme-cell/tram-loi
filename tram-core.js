// tram-core.js — Lõi L0 "Trạm dữ liệu"
// Mô-đun ES thuần: KHÔNG thư viện ngoài, KHÔNG TypeScript, KHÔNG phụ thuộc trình duyệt hay Node.
// Toàn bộ lưu trữ đi qua đối tượng `kho` truyền vào; thời gian đi qua `bayGio()` (giờ Việt Nam UTC+7).

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
const SESSION_SLIDE_MS = 24 * HOUR_MS;
const SESSION_CEILING_MS = 36 * HOUR_MS;
const GRACE_WRITE_MS = 15 * MINUTE_MS;
const WARN_BEFORE_MS = 2 * HOUR_MS;
const LOCK_WINDOW_MS = 15 * MINUTE_MS;
const LOCK_DURATION_MS = 15 * MINUTE_MS;
const MAX_WRONG_KEY = 5;
const DEFAULT_LINE_LIMIT = 500;

const EXEMPT_DIGIT_TYPES = new Set(['ngay', 'gio', 'tien', 'ma']);
const LONG_DIGIT_REGEX = /\d(?:[\s.\-]*\d){8,}/;
const LONG_ALNUM_KEY_REGEX = /[A-Za-z0-9]{32,}/;
const FAKE_KEY_PREFIX_REGEX = /(?:^|[\s:;,.("'\[])GIA-/;

export function kiemKhoaGia(chuoi) {
  const s = typeof chuoi === 'string' ? chuoi.trim() : '';
  if (s === 'GIA-EM1') return 'em1';
  if (s === 'GIA-EM2') return 'em2';
  return null;
}

export function veEpochMs(giaTri) {
  if (giaTri instanceof Date) return giaTri.getTime();
  if (typeof giaTri === 'number' && Number.isFinite(giaTri)) return giaTri;
  if (typeof giaTri === 'string' && giaTri.trim()) {
    const t = Date.parse(giaTri);
    if (!Number.isNaN(t)) return t;
  }
  return Date.now();
}

export function layThanhPhanVN(epochMs) {
  const d = new Date(epochMs + VN_OFFSET_MS);
  const nam = d.getUTCFullYear();
  const thang = String(d.getUTCMonth() + 1).padStart(2, '0');
  const ngay = String(d.getUTCDate()).padStart(2, '0');
  const gio = String(d.getUTCHours()).padStart(2, '0');
  const phut = String(d.getUTCMinutes()).padStart(2, '0');
  const giay = String(d.getUTCSeconds()).padStart(2, '0');
  return {
    nam,
    thang,
    ngay,
    gio,
    phut,
    giay,
    chuoiNgay: `${nam}-${thang}-${ngay}`,
    chuoiGio: `${gio}:${phut}`,
    tongPhutTrongNgay: d.getUTCHours() * 60 + d.getUTCMinutes(),
    chuoiDayDu: `${nam}-${thang}-${ngay} ${gio}:${phut}:${giay} +07:00`,
  };
}

export function dinhDangGioVN(epochMs) {
  if (typeof epochMs !== 'number' || !Number.isFinite(epochMs)) {
    return 'chua doc duoc (thoi gian hong)';
  }
  return layThanhPhanVN(epochMs).chuoiDayDu;
}

export function hienThiGiaTri(giaTri, lyDo = 'trong') {
  if (giaTri === null || giaTri === undefined) {
    return `chua doc duoc (${lyDo})`;
  }
  if (typeof giaTri === 'number' && Number.isNaN(giaTri)) {
    return `chua doc duoc (${lyDo})`;
  }
  const s = String(giaTri).replace(/\r?\n/g, ' ').trim();
  if (!s) {
    return `chua doc duoc (${lyDo})`;
  }
  return s;
}

export function chuanHoaTenKhoa(ten) {
  return String(ten || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toUpperCase()
    .replace(/[^A-Z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '') || 'MUC';
}

function taoMaPhienNgauNhien(doDai = 48) {
  const bangChu = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(doDai);
  if (typeof globalThis !== 'undefined' && globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    let seed = Date.now() ^ Math.floor(Math.random() * 0xffffffff);
    for (let i = 0; i < doDai; i += 1) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      bytes[i] = (seed ^ Math.floor(Math.random() * 256)) & 0xff;
    }
  }
  let out = 'ph';
  for (let i = 0; i < doDai - 2; i += 1) {
    out += bangChu[bytes[i] % bangChu.length];
  }
  return out;
}

function bamMaPhien(maPhien) {
  const s = String(maPhien || '');
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b1;
  for (let i = 0; i < s.length; i += 1) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  }
  return `p_${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

function tachDuongDan(duongDanRaw) {
  const raw = String(duongDanRaw || '').trim();
  const qIdx = raw.indexOf('?');
  const pathPart = (qIdx >= 0 ? raw.slice(0, qIdx) : raw).replace(/\/+$/, '') || '/';
  const queryPart = qIdx >= 0 ? raw.slice(qIdx + 1) : '';
  const thamSo = {};
  if (queryPart) {
    for (const cap of queryPart.split('&')) {
      if (!cap) continue;
      const eq = cap.indexOf('=');
      const k = eq >= 0 ? cap.slice(0, eq) : cap;
      const v = eq >= 0 ? cap.slice(eq + 1) : '';
      try {
        thamSo[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' '));
      } catch {
        thamSo[k] = v;
      }
    }
  }
  return { duongDanSach: pathPart, thamSo };
}

function phanTichThanChu(thanRaw) {
  const text = typeof thanRaw === 'string' ? thanRaw : '';
  const dongRaw = text.split(/\r?\n/);
  const ketQua = [];
  for (let i = 0; i < dongRaw.length; i += 1) {
    const rawLine = dongRaw[i];
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const colonIdx = rawLine.indexOf(':');
    if (colonIdx <= 0) {
      return {
        loi: {
          dong: `DONG_${i + 1}`,
          lyDo: 'khong dung khuon TEN: gia tri',
          cachSua: 'moi dong viet dung dang TEN: gia tri (co dau hai cham)',
        },
        cacDong: [],
      };
    }
    const ten = rawLine.slice(0, colonIdx).trim();
    const giaTri = rawLine.slice(colonIdx + 1).trim();
    ketQua.push({ ten, giaTri });
  }
  return { loi: null, cacDong: ketQua };
}

function giongKhoaBiMat(giaTri) {
  const s = String(giaTri || '');
  if (s.startsWith('GIA-') || FAKE_KEY_PREFIX_REGEX.test(s)) {
    return true;
  }
  if (LONG_ALNUM_KEY_REGEX.test(s)) {
    return true;
  }
  return false;
}

function coChuoiChinSoLien(giaTri) {
  return LONG_DIGIT_REGEX.test(String(giaTri || ''));
}

function taoPhanHoi({
  ma,
  ketQua,
  em,
  hetHanPhien,
  anHan = false,
  canhBaoPhienPhut = null,
  themDong = [],
  boQuaHeaderPhien = false,
  datPhien,
}) {
  const lines = [`KET_QUA: ${ketQua}`];
  if (!boQuaHeaderPhien) {
    lines.push(`EM: ${hienThiGiaTri(em, 'khong co phien')}`);
    lines.push(`HET_HAN_PHIEN: ${hienThiGiaTri(hetHanPhien, 'khong co phien')}`);
  }
  if (anHan) {
    lines.push('AN_HAN: co');
  }
  if (typeof canhBaoPhienPhut === 'number' && Number.isFinite(canhBaoPhienPhut)) {
    lines.push(`CANH_BAO_PHIEN: con ${canhBaoPhienPhut} phut`);
  }
  for (const item of themDong) {
    if (!item) continue;
    const key = chuanHoaTenKhoa(item.ten);
    const val = item.giuNguyenTrong === true
      ? String(item.giaTri ?? '')
      : hienThiGiaTri(item.giaTri, item.lyDo || 'trong');
    lines.push(`${key}: ${val}`);
  }
  lines.push(`KET_QUA_CUOI: ${ketQua}`);
  const out = { ma, chu: lines.join('\n') };
  if (datPhien !== undefined) {
    out.datPhien = datPhien;
  }
  return out;
}

function docGioPhut(gioStr) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(gioStr || '').trim());
  if (!m) return null;
  const h = Number(m[1]);
  const p = Number(m[2]);
  if (h < 0 || h > 23 || p < 0 || p > 59) return null;
  return h * 60 + p;
}

export function taoTram({ kho, bayGio = () => new Date(), kiemKhoa = kiemKhoaGia } = {}) {
  if (!kho || typeof kho.get !== 'function' || typeof kho.put !== 'function' || typeof kho.list !== 'function' || typeof kho.del !== 'function') {
    throw new Error('Can truyen doi tuong kho co du 4 ham: get, put, list, del.');
  }

  const nhanhMap = new Map();
  let nhatKySeq = 0;

  function layNowMs(hamGio = bayGio) {
    return veEpochMs(typeof hamGio === 'function' ? hamGio() : hamGio);
  }

  async function ghiNhatKy({ atMs, em, duongDan, ketQua }) {
    nhatKySeq += 1;
    const khoaLog = `${String(atMs).padStart(15, '0')}_${String(nhatKySeq).padStart(4, '0')}`;
    await kho.put('tram_nhat_ky', khoaLog, {
      at: dinhDangGioVN(atMs),
      at_ms: atMs,
      em: em || 'an-danh',
      duong_dan: duongDan || '/',
      ket_qua: ketQua,
    });
  }

  function dangKyNhanh(khaiBao) {
    if (!khaiBao || !khaiBao.ma) {
      throw new Error('Khai bao nhanh phai co truong ma.');
    }
    const chuan = {
      ma: String(khaiBao.ma).trim(),
      ten: String(khaiBao.ten || khaiBao.ma).trim(),
      quyen_mac_dinh: khaiBao.quyen_mac_dinh || {},
      cua_doc: Array.isArray(khaiBao.cua_doc) ? khaiBao.cua_doc : [],
      khuon_ghi: Array.isArray(khaiBao.khuon_ghi) ? khaiBao.khuon_ghi : [],
      viec_dinh_ky: Array.isArray(khaiBao.viec_dinh_ky) ? khaiBao.viec_dinh_ky : [],
      canh_bao_khi_mo_viec: typeof khaiBao.canh_bao_khi_mo_viec === 'function' ? khaiBao.canh_bao_khi_mo_viec : null,
    };
    nhanhMap.set(chuan.ma, chuan);
    return chuan;
  }

  async function kiemQuyen(em, maNhanh, loai) {
    const rec = await kho.get('tram_quyen', `${em}:${maNhanh}`);
    if (rec && typeof rec === 'object' && typeof rec[loai] === 'boolean') {
      return rec[loai];
    }
    const ds = await kho.list('tram_quyen', '');
    for (const item of ds) {
      const val = item && item.giaTri ? item.giaTri : item;
      if (val && val.em === em && val.nhanh === maNhanh && typeof val[loai] === 'boolean') {
        return val[loai];
      }
    }
    if (maNhanh === 'he-thong') {
      return true;
    }
    const nhanh = nhanhMap.get(maNhanh);
    if (!nhanh) return false;
    return Boolean(nhanh.quyen_mac_dinh && nhanh.quyen_mac_dinh[em] && nhanh.quyen_mac_dinh[em][loai]);
  }

  async function thuHoiPhien(em) {
    const ds = await kho.list('tram_phien', '');
    let daXoa = 0;
    for (const item of ds) {
      const khoa = item && item.khoa !== undefined ? item.khoa : null;
      const val = item && item.giaTri ? item.giaTri : null;
      if (khoa && val && val.em === em) {
        await kho.del('tram_phien', khoa);
        daXoa += 1;
      }
    }
    return daXoa;
  }

  async function xacThucPhien(maPhien, nowMs, laGhi) {
    if (!maPhien || typeof maPhien !== 'string') {
      return { hopLe: false, em: null, hetHanStr: null };
    }
    const rec = await kho.get('tram_phien', maPhien);
    if (!rec || typeof rec !== 'object' || !rec.em) {
      return { hopLe: false, em: null, hetHanStr: null };
    }
    const hanAt = veEpochMs(rec.han_at);
    const tranAt = veEpochMs(rec.tran_at);

    if (nowMs > hanAt) {
      if (laGhi && nowMs <= hanAt + GRACE_WRITE_MS) {
        return {
          hopLe: true,
          em: rec.em,
          hanAt,
          hetHanStr: dinhDangGioVN(hanAt),
          anHan: true,
          canhBaoPhienPhut: null,
        };
      }
      return {
        hopLe: false,
        em: rec.em,
        hetHanStr: dinhDangGioVN(hanAt),
      };
    }

    // Đẩy hạn phiên: min(bây giờ + 24h, tran_at)
    const hanMoi = Math.min(nowMs + SESSION_SLIDE_MS, tranAt);
    const banCapNhat = { ...rec, han_at: hanMoi };
    await kho.put('tram_phien', maPhien, banCapNhat);

    const conLaiMs = hanMoi - nowMs;
    const canhBaoPhienPhut = conLaiMs > 0 && conLaiMs < WARN_BEFORE_MS
      ? Math.max(1, Math.ceil(conLaiMs / MINUTE_MS))
      : null;

    return {
      hopLe: true,
      em: rec.em,
      hanAt: hanMoi,
      hetHanStr: dinhDangGioVN(hanMoi),
      anHan: false,
      canhBaoPhienPhut,
    };
  }

  function timViecDinhKy(maViecDinhKy) {
    for (const nhanh of nhanhMap.values()) {
      for (const viec of nhanh.viec_dinh_ky) {
        if (viec.ma === maViecDinhKy) {
          return { nhanh, viec };
        }
      }
    }
    return null;
  }

  async function chayDinhKy(bayGioTruyenVao) {
    const hamGio = bayGioTruyenVao || bayGio;
    const nowMs = layNowMs(hamGio);
    const vn = layThanhPhanVN(nowMs);
    const daChay = [];
    const boQua = [];

    for (const nhanh of nhanhMap.values()) {
      for (const viec of nhanh.viec_dinh_ky) {
        const batDau = docGioPhut(viec.gio);
        const cuaSo = Number(viec.cua_so_phut || 10);
        if (batDau === null) {
          boQua.push({ ma: viec.ma, lyDo: 'gio khai bao khong hop le' });
          continue;
        }
        const ketThuc = batDau + cuaSo;
        const trongCuaSo = vn.tongPhutTrongNgay >= batDau && vn.tongPhutTrongNgay <= ketThuc;
        if (!trongCuaSo) {
          boQua.push({ ma: viec.ma, lyDo: 'ngoai cua so gio' });
          continue;
        }
        const khoaMoc = `${viec.ma}/${vn.chuoiNgay}`;
        const daChayHomNay = await kho.get('tram_moc_may', khoaMoc);
        if (daChayHomNay) {
          boQua.push({ ma: viec.ma, lyDo: 'da chay luot may hom nay' });
          continue;
        }
        const nguCanh = { em: 'he-thong', kho, bayGio: () => new Date(nowMs) };
        const ketQuaViec = await viec.ham(nguCanh);
        await kho.put('tram_moc_may', khoaMoc, {
          ma: viec.ma,
          ngay: vn.chuoiNgay,
          chay_luc: vn.chuoiDayDu,
          ket_qua: ketQuaViec || 'xong',
        });
        await ghiNhatKy({
          atMs: nowMs,
          em: 'he-thong',
          duongDan: `/tram/dinh-ky/${viec.ma}`,
          ketQua: 'DA_CHAY_DINH_KY',
        });
        daChay.push({ ma: viec.ma, ngay: vn.chuoiNgay, ketQua: ketQuaViec || 'xong' });
      }
    }

    return { daChay, boQua, luc: vn.chuoiDayDu };
  }

  async function tinhHenKeTiep(bayGioTruyenVao) {
    const hamGio = bayGioTruyenVao || bayGio;
    const nowMs = layNowMs(hamGio);
    const vn = layThanhPhanVN(nowMs);
    const dauNgayVNUtcMs = Date.UTC(vn.nam, Number(vn.thang) - 1, Number(vn.ngay), 0, 0, 0) - VN_OFFSET_MS;

    let ganNhat = null;

    for (const nhanh of nhanhMap.values()) {
      for (const viec of nhanh.viec_dinh_ky) {
        const batDauPhut = docGioPhut(viec.gio);
        if (batDauPhut === null) continue;
        const cuaSo = Number(viec.cua_so_phut || 10);
        const khoaMocHomNay = `${viec.ma}/${vn.chuoiNgay}`;
        const daChayHomNay = await kho.get('tram_moc_may', khoaMocHomNay);

        let targetMs;
        if (!daChayHomNay && vn.tongPhutTrongNgay <= batDauPhut + cuaSo) {
          // Chưa chạy hôm nay và chưa quá cửa sổ hôm nay
          const mocHomNayMs = dauNgayVNUtcMs + batDauPhut * MINUTE_MS;
          targetMs = Math.max(nowMs, mocHomNayMs);
        } else {
          // Hẹn sang ngày mai đúng giờ khai báo
          targetMs = dauNgayVNUtcMs + 24 * HOUR_MS + batDauPhut * MINUTE_MS;
        }

        if (!ganNhat || targetMs < ganNhat.epoch_ms) {
          ganNhat = {
            ma: viec.ma,
            gio: viec.gio,
            epoch_ms: targetMs,
            thoi_diem_vn: dinhDangGioVN(targetMs),
            con_phut: Math.max(0, Math.ceil((targetMs - nowMs) / MINUTE_MS)),
          };
        }
      }
    }
    return ganNhat;
  }

  async function xuLyDangNhap(than, nowMs) {
    const recThu = (await kho.get('tram_khoa_thu', 'cua_vao')) || { loi: [], khoa_den: null };
    if (recThu.khoa_den && nowMs < recThu.khoa_den) {
      const conPhut = Math.max(1, Math.ceil((recThu.khoa_den - nowMs) / MINUTE_MS));
      await ghiNhatKy({ atMs: nowMs, em: 'an-danh', duongDan: '/tram/vao', ketQua: 'TAM_KHOA' });
      return taoPhanHoi({
        ma: 429,
        ketQua: 'TAM_KHOA',
        boQuaHeaderPhien: true,
        themDong: [
          { ten: 'LY_DO', giaTri: 'sai khoa 5 lan trong 15 phut' },
          { ten: 'CON_LAI_PHUT', giaTri: String(conPhut) },
          { ten: 'MO_LAI_LUC', giaTri: dinhDangGioVN(recThu.khoa_den) },
        ],
      });
    }

    const phanTich = phanTichThanChu(than);
    let chuoiKhoa = '';
    if (!phanTich.loi) {
      const dongKhoa = phanTich.cacDong.find((d) => chuanHoaTenKhoa(d.ten) === 'KHOA');
      chuoiKhoa = dongKhoa ? dongKhoa.giaTri : '';
    }

    const em = chuoiKhoa ? await kiemKhoa(chuoiKhoa) : null;
    if (em !== 'em1' && em !== 'em2') {
      const loiMoi = (Array.isArray(recThu.loi) ? recThu.loi : []).filter((t) => nowMs - t <= LOCK_WINDOW_MS);
      loiMoi.push(nowMs);
      if (loiMoi.length >= MAX_WRONG_KEY) {
        const khoaDen = nowMs + LOCK_DURATION_MS;
        await kho.put('tram_khoa_thu', 'cua_vao', { loi: [], khoa_den: khoaDen });
        await ghiNhatKy({ atMs: nowMs, em: 'an-danh', duongDan: '/tram/vao', ketQua: 'TAM_KHOA' });
        return taoPhanHoi({
          ma: 429,
          ketQua: 'TAM_KHOA',
          boQuaHeaderPhien: true,
          themDong: [
            { ten: 'LY_DO', giaTri: 'sai khoa 5 lan trong 15 phut' },
            { ten: 'MO_LAI_LUC', giaTri: dinhDangGioVN(khoaDen) },
          ],
        });
      }
      await kho.put('tram_khoa_thu', 'cua_vao', { loi: loiMoi, khoa_den: null });
      await ghiNhatKy({ atMs: nowMs, em: 'an-danh', duongDan: '/tram/vao', ketQua: 'SAI_KHOA' });
      return taoPhanHoi({
        ma: 401,
        ketQua: 'SAI_KHOA',
        boQuaHeaderPhien: true,
        themDong: [
          { ten: 'LY_DO', giaTri: 'khoa khong hop le' },
          { ten: 'SO_LAN_SAI', giaTri: `${loiMoi.length}/${MAX_WRONG_KEY}` },
        ],
      });
    }

    // Đăng nhập thành công
    await kho.put('tram_khoa_thu', 'cua_vao', { loi: [], khoa_den: null });
    const maPhien = taoMaPhienNgauNhien(48);
    const vaoAt = nowMs;
    const hanAt = nowMs + SESSION_SLIDE_MS;
    const tranAt = vaoAt + SESSION_CEILING_MS;
    await kho.put('tram_phien', maPhien, { em, vao_at: vaoAt, han_at: hanAt, tran_at: tranAt });
    await ghiNhatKy({ atMs: nowMs, em, duongDan: '/tram/vao', ketQua: 'DA_VAO' });

    const hanStr = dinhDangGioVN(hanAt);
    return taoPhanHoi({
      ma: 200,
      ketQua: 'DA_VAO',
      em,
      hetHanPhien: hanStr,
      themDong: [{ ten: 'HET_HAN', giaTri: hanStr }],
      datPhien: { maPhien, em, han_at: hanStr },
    });
  }

  function taoTuChoi(xacThuc, dong, lyDo, cachSua) {
    const ketQua = `TU_CHOI — ${dong}, ${lyDo}`;
    return {
      ketQua,
      phanHoi: taoPhanHoi({
        ma: 400,
        ketQua,
        em: xacThuc.em,
        hetHanPhien: xacThuc.hetHanStr,
        anHan: xacThuc.anHan,
        canhBaoPhienPhut: xacThuc.canhBaoPhienPhut,
        themDong: [
          { ten: 'DONG', giaTri: dong },
          { ten: 'LY_DO', giaTri: lyDo },
          { ten: 'CACH_SUA', giaTri: cachSua },
        ],
      }),
    };
  }

  function kiemTraDuLieuKhuon(khuon, than, xacThuc) {
    const phanTich = phanTichThanChu(than);
    if (phanTich.loi) {
      return {
        loi: taoTuChoi(xacThuc, phanTich.loi.dong, phanTich.loi.lyDo, phanTich.loi.cachSua),
      };
    }

    const danhSachDong = [
      { ten: 'MA', bat_buoc: true, gioi_han: 120, kieu: 'chu' },
      ...(Array.isArray(khuon.dong) ? khuon.dong : []).filter((d) => chuanHoaTenKhoa(d.ten) !== 'MA'),
    ];
    const dinhNghiaMap = new Map();
    for (const d of danhSachDong) {
      dinhNghiaMap.set(chuanHoaTenKhoa(d.ten), {
        ten: chuanHoaTenKhoa(d.ten),
        bat_buoc: Boolean(d.bat_buoc),
        gioi_han: Number(d.gioi_han) > 0 ? Number(d.gioi_han) : DEFAULT_LINE_LIMIT,
        kieu: d.kieu || 'chu',
      });
    }

    const duLieu = {};
    for (const item of phanTich.cacDong) {
      const tenChuan = chuanHoaTenKhoa(item.ten);
      // a) Dòng lạ không có trong khuôn
      if (!dinhNghiaMap.has(tenChuan)) {
        return {
          loi: taoTuChoi(
            xacThuc,
            tenChuan,
            'dong la khong co trong khuon',
            `xoa dong ${tenChuan} va chi giu cac dong: ${Array.from(dinhNghiaMap.keys()).join(', ')}`
          ),
        };
      }
      if (Object.prototype.hasOwnProperty.call(duLieu, tenChuan)) {
        return {
          loi: taoTuChoi(
            xacThuc,
            tenChuan,
            'bi lap dong trung ten',
            `chi giu 1 dong ${tenChuan} duy nhat`
          ),
        };
      }
      const def = dinhNghiaMap.get(tenChuan);
      const val = item.giaTri;

      // b) Giới hạn độ dài
      if (val.length > def.gioi_han) {
        return {
          loi: taoTuChoi(
            xacThuc,
            def.ten,
            `vuot gioi han ${def.gioi_han} ky tu (hien co ${val.length})`,
            `rut ngan dong ${def.ten} con toi da ${def.gioi_han} ky tu`
          ),
        };
      }

      // d) Chặn chuỗi giống khoá (không in lại chuỗi đó!)
      if (val && giongKhoaBiMat(val)) {
        return {
          loi: taoTuChoi(
            xacThuc,
            def.ten,
            'chua chuoi giong khoa bi mat hoac ma dai >= 32 ky tu lien',
            `xoa chuoi khoa ra khoi dong ${def.ten} va viet lai bang mo ta thong thuong`
          ),
        };
      }

      // c) Chặn chuỗi có >= 9 chữ số liền nhau (kể cả chen dấu cách/chấm/gạch) trừ ngay/gio/tien/ma
      if (val && !EXEMPT_DIGIT_TYPES.has(def.kieu) && coChuoiChinSoLien(val)) {
        return {
          loi: taoTuChoi(
            xacThuc,
            def.ten,
            'chua chuoi tu 9 chu so lien nhau tro len (bi chan bao ve du lieu nhay cam)',
            `xoa day so dai trong dong ${def.ten} va ghi ma ngan hoac mo ta chu`
          ),
        };
      }

      duLieu[def.ten] = val;
    }

    // a) Đủ dòng bắt buộc (bao gồm MA)
    for (const def of dinhNghiaMap.values()) {
      if (def.bat_buoc && (!duLieu[def.ten] || !String(duLieu[def.ten]).trim())) {
        return {
          loi: taoTuChoi(
            xacThuc,
            def.ten,
            'thieu dong bat buoc',
            `them dong "${def.ten}: <gia tri>" day du`
          ),
        };
      }
    }

    return { loi: null, duLieu };
  }

  async function xuLyMucLuc(xacThuc, nowMs) {
    const muc = [];
    for (const nhanh of nhanhMap.values()) {
      const coDoc = await kiemQuyen(xacThuc.em, nhanh.ma, 'doc');
      const coGhi = await kiemQuyen(xacThuc.em, nhanh.ma, 'ghi');
      if (coDoc) {
        for (const cua of nhanh.cua_doc) {
          muc.push(`DOC GET /tram/doc/${nhanh.ma}/${cua.ten} (${nhanh.ten})`);
        }
      }
      if (coGhi) {
        for (const khuon of nhanh.khuon_ghi) {
          muc.push(`KHUON GET /tram/khuon/${nhanh.ma}/${khuon.ten} -> GHI POST /tram/ghi/${nhanh.ma}/${khuon.ten}`);
        }
      }
    }
    const coHeThongDoc = await kiemQuyen(xacThuc.em, 'he-thong', 'doc');
    const coHeThongGhi = await kiemQuyen(xacThuc.em, 'he-thong', 'ghi');
    if (coHeThongDoc) {
      muc.push('DOC GET /tram/doc/he-thong/nhat-ky (20 dong nhat ky gan nhat)');
    }
    if (coHeThongGhi) {
      muc.push('KHUON GET /tram/khuon/he-thong/chay-ngay -> GHI POST /tram/ghi/he-thong/chay-ngay');
    }
    muc.push('PHIEN POST /tram/thoat (thoat phien hien tai)');

    const themDong = muc.map((val, idx) => ({ ten: `MUC_${idx + 1}`, giaTri: val }));
    themDong.push({ ten: 'TONG', giaTri: String(muc.length) });

    await ghiNhatKy({ atMs: nowMs, em: xacThuc.em, duongDan: '/tram', ketQua: 'OK' });
    return taoPhanHoi({
      ma: 200,
      ketQua: 'OK',
      em: xacThuc.em,
      hetHanPhien: xacThuc.hetHanStr,
      canhBaoPhienPhut: xacThuc.canhBaoPhienPhut,
      themDong,
    });
  }

  async function xuLyNhatKyHeThong(xacThuc, nowMs) {
    const coQuyen = await kiemQuyen(xacThuc.em, 'he-thong', 'doc');
    if (!coQuyen) {
      await ghiNhatKy({ atMs: nowMs, em: xacThuc.em, duongDan: '/tram/doc/he-thong/nhat-ky', ketQua: 'KHONG_QUYEN' });
      return taoPhanHoi({
        ma: 403,
        ketQua: 'KHONG_QUYEN',
        em: xacThuc.em,
        hetHanPhien: xacThuc.hetHanStr,
        canhBaoPhienPhut: xacThuc.canhBaoPhienPhut,
      });
    }

    const ds = await kho.list('tram_nhat_ky', '');
    const sorted = [...ds].sort((a, b) => String(b.khoa).localeCompare(String(a.khoa))).slice(0, 20);
    const themDong = sorted.map((item, idx) => {
      const v = item.giaTri || {};
      return {
        ten: `MUC_${idx + 1}`,
        giaTri: `${hienThiGiaTri(v.at, 'khong ro gio')} | ${hienThiGiaTri(v.em, 'an-danh')} | ${hienThiGiaTri(v.duong_dan, 'khong ro duong dan')} | ${hienThiGiaTri(v.ket_qua, 'khong ro ket qua')}`,
      };
    });
    themDong.push({ ten: 'TONG', giaTri: String(sorted.length) });

    await ghiNhatKy({ atMs: nowMs, em: xacThuc.em, duongDan: '/tram/doc/he-thong/nhat-ky', ketQua: 'OK' });
    return taoPhanHoi({
      ma: 200,
      ketQua: 'OK',
      em: xacThuc.em,
      hetHanPhien: xacThuc.hetHanStr,
      canhBaoPhienPhut: xacThuc.canhBaoPhienPhut,
      themDong,
    });
  }

  async function xuLyChayNgayHeThong(xacThuc, than, nowMs) {
    const duongDan = '/tram/ghi/he-thong/chay-ngay';
    const coQuyen = await kiemQuyen(xacThuc.em, 'he-thong', 'ghi');
    if (!coQuyen) {
      await ghiNhatKy({ atMs: nowMs, em: xacThuc.em, duongDan, ketQua: 'KHONG_QUYEN' });
      return taoPhanHoi({
        ma: 403,
        ketQua: 'KHONG_QUYEN',
        em: xacThuc.em,
        hetHanPhien: xacThuc.hetHanStr,
        anHan: xacThuc.anHan,
        canhBaoPhienPhut: xacThuc.canhBaoPhienPhut,
      });
    }

    const khuonChayNgay = {
      ten: 'chay-ngay',
      dong: [{ ten: 'VIEC', bat_buoc: true, gioi_han: 80, kieu: 'chu' }],
    };
    const kiem = kiemTraDuLieuKhuon(khuonChayNgay, than, xacThuc);
    if (kiem.loi) {
      await ghiNhatKy({ atMs: nowMs, em: xacThuc.em, duongDan, ketQua: kiem.loi.ketQua });
      return kiem.loi.phanHoi;
    }

    const duLieu = kiem.duLieu;
    const khoaMa = `he-thong/chay-ngay/${duLieu.MA}`;
    const daCo = await kho.get('tram_ma_ghi', khoaMa);
    if (daCo) {
      const ketQua = `TRUNG #${daCo.id}`;
      await ghiNhatKy({ atMs: nowMs, em: xacThuc.em, duongDan, ketQua });
      return taoPhanHoi({
        ma: 200,
        ketQua,
        em: xacThuc.em,
        hetHanPhien: xacThuc.hetHanStr,
        anHan: xacThuc.anHan,
        canhBaoPhienPhut: xacThuc.canhBaoPhienPhut,
        themDong: [{ ten: 'DOC_LAI', giaTri: daCo.doc_lai }],
      });
    }

    const tim = timViecDinhKy(duLieu.VIEC);
    if (!tim) {
      const tuChoi = taoTuChoi(
        xacThuc,
        'VIEC',
        'khong tim thay viec dinh ky khai bao',
        'nhap dung ma viec dinh ky da dang ky (vd: chot-dau-ngay hoac tong-ket-cuoi-ngay)'
      );
      await ghiNhatKy({ atMs: nowMs, em: xacThuc.em, duongDan, ketQua: tuChoi.ketQua });
      return tuChoi.phanHoi;
    }

    const vn = layThanhPhanVN(nowMs);
    const nguCanh = { em: xacThuc.em, kho, bayGio: () => new Date(nowMs) };
    const kqViec = await tim.viec.ham(nguCanh);
    const idTay = `TAY-${duLieu.VIEC}-${vn.chuoiNgay}`;

    // QUAN TRỌNG: Chỉ ghi mốc tram_moc_tay, KHÔNG đụng vào tram_moc_may
    await kho.put('tram_moc_tay', `${duLieu.VIEC}/${vn.chuoiNgay}/${duLieu.MA}`, {
      ma: duLieu.VIEC,
      ngay: vn.chuoiNgay,
      em: xacThuc.em,
      chay_luc: vn.chuoiDayDu,
      ket_qua: kqViec || 'xong',
    });

    const docLai = '/tram/doc/he-thong/nhat-ky';
    await kho.put('tram_ma_ghi', khoaMa, { id: idTay, doc_lai: docLai, at: nowMs, em: xacThuc.em });
    const ketQua = `DA_GHI #${idTay}`;
    await ghiNhatKy({ atMs: nowMs, em: xacThuc.em, duongDan, ketQua });

    return taoPhanHoi({
      ma: 200,
      ketQua,
      em: xacThuc.em,
      hetHanPhien: xacThuc.hetHanStr,
      anHan: xacThuc.anHan,
      canhBaoPhienPhut: xacThuc.canhBaoPhienPhut,
      themDong: [
        { ten: 'DOC_LAI', giaTri: docLai },
        { ten: 'VIEC', giaTri: duLieu.VIEC },
        { ten: 'MOC', giaTri: 'tram_moc_tay (khong anh huong luot may)' },
      ],
    });
  }

  async function xuLy({ phuongThuc = 'GET', duongDan = '/', than = '', phien = null } = {}) {
    const method = String(phuongThuc || 'GET').trim().toUpperCase();
    const { duongDanSach, thamSo } = tachDuongDan(duongDan);
    const nowMs = layNowMs();

    // 1. Cửa vào không cần phiên cũ
    if (method === 'POST' && duongDanSach === '/tram/vao') {
      return xuLyDangNhap(than, nowMs);
    }

    // 2. Xác thực phiên cho mọi đường dẫn còn lại
    const laGhi = method === 'POST' && duongDanSach.startsWith('/tram/ghi/');
    const xacThuc = await xacThucPhien(phien, nowMs, laGhi);
    if (!xacThuc.hopLe) {
      await ghiNhatKy({ atMs: nowMs, em: xacThuc.em || 'an-danh', duongDan: duongDanSach, ketQua: 'HET_PHIEN' });
      return taoPhanHoi({
        ma: 401,
        ketQua: 'HET_PHIEN',
        em: xacThuc.em,
        hetHanPhien: xacThuc.hetHanStr,
        themDong: [{ ten: 'HUONG_DAN', giaTri: 'gui POST /tram/vao voi than KHOA: <khoa> de lay phien moi' }],
      });
    }

    // 3. Thoát phiên
    if (method === 'POST' && duongDanSach === '/tram/thoat') {
      await kho.del('tram_phien', phien);
      await ghiNhatKy({ atMs: nowMs, em: xacThuc.em, duongDan: '/tram/thoat', ketQua: 'DA_THOAT' });
      return taoPhanHoi({
        ma: 200,
        ketQua: 'DA_THOAT',
        em: xacThuc.em,
        hetHanPhien: 'da huy',
        datPhien: { maPhien: null },
      });
    }

    // 4. Mục lục /tram
    if (method === 'GET' && duongDanSach === '/tram') {
      return xuLyMucLuc(xacThuc, nowMs);
    }

    // 5. Hệ thống: nhật ký & khuôn/ghi chạy ngay
    if (method === 'GET' && duongDanSach === '/tram/doc/he-thong/nhat-ky') {
      return xuLyNhatKyHeThong(xacThuc, nowMs);
    }
    if (method === 'GET' && duongDanSach === '/tram/khuon/he-thong/chay-ngay') {
      const coQuyen = await kiemQuyen(xacThuc.em, 'he-thong', 'ghi');
      if (!coQuyen) {
        await ghiNhatKy({ atMs: nowMs, em: xacThuc.em, duongDan: duongDanSach, ketQua: 'KHONG_QUYEN' });
        return taoPhanHoi({ ma: 403, ketQua: 'KHONG_QUYEN', em: xacThuc.em, hetHanPhien: xacThuc.hetHanStr, canhBaoPhienPhut: xacThuc.canhBaoPhienPhut });
      }
      await ghiNhatKy({ atMs: nowMs, em: xacThuc.em, duongDan: duongDanSach, ketQua: 'KHUON' });
      return taoPhanHoi({
        ma: 200,
        ketQua: 'KHUON',
        em: xacThuc.em,
        hetHanPhien: xacThuc.hetHanStr,
        canhBaoPhienPhut: xacThuc.canhBaoPhienPhut,
        themDong: [
          { ten: 'GUI_DEN', giaTri: 'POST /tram/ghi/he-thong/chay-ngay' },
          { ten: 'MA', giaTri: '', giuNguyenTrong: true },
          { ten: 'VIEC', giaTri: '', giuNguyenTrong: true },
        ],
      });
    }
    if (method === 'POST' && duongDanSach === '/tram/ghi/he-thong/chay-ngay') {
      return xuLyChayNgayHeThong(xacThuc, than, nowMs);
    }

    // 6. Cửa đọc: GET /tram/doc/<nhanh>/<cua>
    const docMatch = /^\/tram\/doc\/([^/]+)\/([^/]+)$/.exec(duongDanSach);
    if (method === 'GET' && docMatch) {
      const [, maNhanh, tenCua] = docMatch;
      const nhanh = nhanhMap.get(maNhanh);
      if (!nhanh) {
        await ghiNhatKy({ atMs: nowMs, em: xacThuc.em, duongDan: duongDanSach, ketQua: 'KHONG_TIM_THAY' });
        return taoPhanHoi({
          ma: 404,
          ketQua: 'KHONG_TIM_THAY',
          em: xacThuc.em,
          hetHanPhien: xacThuc.hetHanStr,
          canhBaoPhienPhut: xacThuc.canhBaoPhienPhut,
          themDong: [{ ten: 'LY_DO', giaTri: `khong co nhanh ${maNhanh}` }],
        });
      }
      const coQuyen = await kiemQuyen(xacThuc.em, maNhanh, 'doc');
      if (!coQuyen) {
        await ghiNhatKy({ atMs: nowMs, em: xacThuc.em, duongDan: duongDanSach, ketQua: 'KHONG_QUYEN' });
        return taoPhanHoi({
          ma: 403,
          ketQua: 'KHONG_QUYEN',
          em: xacThuc.em,
          hetHanPhien: xacThuc.hetHanStr,
          canhBaoPhienPhut: xacThuc.canhBaoPhienPhut,
        });
      }
      const cua = nhanh.cua_doc.find((c) => c.ten === tenCua);
      if (!cua) {
        await ghiNhatKy({ atMs: nowMs, em: xacThuc.em, duongDan: duongDanSach, ketQua: 'KHONG_TIM_THAY' });
        return taoPhanHoi({
          ma: 404,
          ketQua: 'KHONG_TIM_THAY',
          em: xacThuc.em,
          hetHanPhien: xacThuc.hetHanStr,
          canhBaoPhienPhut: xacThuc.canhBaoPhienPhut,
          themDong: [{ ten: 'LY_DO', giaTri: `khong co cua doc ${tenCua} trong nhanh ${maNhanh}` }],
        });
      }

      const nguCanh = { em: xacThuc.em, kho, bayGio: () => new Date(nowMs), thamSo, phienId: bamMaPhien(phien) };
      const kqCua = await cua.ham(nguCanh);
      if (kqCua && kqCua.loi) {
        await ghiNhatKy({ atMs: nowMs, em: xacThuc.em, duongDan: duongDanSach, ketQua: kqCua.ketQua || 'KHONG_TIM_THAY' });
        return taoPhanHoi({
          ma: kqCua.ma || 404,
          ketQua: kqCua.ketQua || 'KHONG_TIM_THAY',
          em: xacThuc.em,
          hetHanPhien: xacThuc.hetHanStr,
          canhBaoPhienPhut: xacThuc.canhBaoPhienPhut,
          themDong: [{ ten: 'LY_DO', giaTri: kqCua.loi }],
        });
      }

      const themDong = [];
      if (kqCua && Array.isArray(kqCua.dong)) {
        for (const d of kqCua.dong) themDong.push(d);
      } else if (kqCua && Array.isArray(kqCua.muc)) {
        kqCua.muc.forEach((m, i) => themDong.push({ ten: `MUC_${i + 1}`, giaTri: m }));
        themDong.push({ ten: 'TONG', giaTri: String(kqCua.muc.length) });
      } else if (kqCua && typeof kqCua === 'object') {
        for (const [k, v] of Object.entries(kqCua)) {
          if (k === 'maViec' || k === 'ma' || k === 'ketQua') continue;
          themDong.push({ ten: k, giaTri: v });
        }
      }

      // Khi /tram/doc/viec/... mở 1 việc, gọi canh_bao_khi_mo_viec của MỌI nhánh
      const maViecMo = maNhanh === 'viec' ? (kqCua && kqCua.maViec) || thamSo.ma || null : null;
      if (maNhanh === 'viec' && maViecMo) {
        const canhBaoTatCa = [];
        for (const n of nhanhMap.values()) {
          if (n.canh_bao_khi_mo_viec) {
            const dsCb = await n.canh_bao_khi_mo_viec(nguCanh, maViecMo);
            if (Array.isArray(dsCb)) {
              for (const cb of dsCb) {
                const s = String(cb || '').trim();
                if (s) canhBaoTatCa.push(s);
              }
            }
          }
        }
        canhBaoTatCa.forEach((cb, idx) => {
          themDong.push({ ten: `CANH_BAO_${idx + 1}`, giaTri: cb });
        });
      }

      await ghiNhatKy({ atMs: nowMs, em: xacThuc.em, duongDan: duongDanSach, ketQua: 'OK' });
      return taoPhanHoi({
        ma: 200,
        ketQua: 'OK',
        em: xacThuc.em,
        hetHanPhien: xacThuc.hetHanStr,
        canhBaoPhienPhut: xacThuc.canhBaoPhienPhut,
        themDong,
      });
    }

    // 7. Lấy khuôn ghi trống: GET /tram/khuon/<nhanh>/<khuon>
    const khuonMatch = /^\/tram\/khuon\/([^/]+)\/([^/]+)$/.exec(duongDanSach);
    if (method === 'GET' && khuonMatch) {
      const [, maNhanh, tenKhuon] = khuonMatch;
      const nhanh = nhanhMap.get(maNhanh);
      const khuon = nhanh ? nhanh.khuon_ghi.find((k) => k.ten === tenKhuon) : null;
      if (!nhanh || !khuon) {
        await ghiNhatKy({ atMs: nowMs, em: xacThuc.em, duongDan: duongDanSach, ketQua: 'KHONG_TIM_THAY' });
        return taoPhanHoi({
          ma: 404,
          ketQua: 'KHONG_TIM_THAY',
          em: xacThuc.em,
          hetHanPhien: xacThuc.hetHanStr,
          canhBaoPhienPhut: xacThuc.canhBaoPhienPhut,
          themDong: [{ ten: 'LY_DO', giaTri: `khong co khuon ${maNhanh}/${tenKhuon}` }],
        });
      }
      const coQuyen = await kiemQuyen(xacThuc.em, maNhanh, 'ghi');
      if (!coQuyen) {
        await ghiNhatKy({ atMs: nowMs, em: xacThuc.em, duongDan: duongDanSach, ketQua: 'KHONG_QUYEN' });
        return taoPhanHoi({
          ma: 403,
          ketQua: 'KHONG_QUYEN',
          em: xacThuc.em,
          hetHanPhien: xacThuc.hetHanStr,
          canhBaoPhienPhut: xacThuc.canhBaoPhienPhut,
        });
      }

      const themDong = [
        { ten: 'GUI_DEN', giaTri: `POST /tram/ghi/${maNhanh}/${tenKhuon}` },
        { ten: 'MA', giaTri: '', giuNguyenTrong: true },
      ];
      for (const d of khuon.dong || []) {
        const tenChuan = chuanHoaTenKhoa(d.ten);
        if (tenChuan === 'MA') continue;
        themDong.push({ ten: tenChuan, giaTri: '', giuNguyenTrong: true });
      }

      await ghiNhatKy({ atMs: nowMs, em: xacThuc.em, duongDan: duongDanSach, ketQua: 'KHUON' });
      return taoPhanHoi({
        ma: 200,
        ketQua: 'KHUON',
        em: xacThuc.em,
        hetHanPhien: xacThuc.hetHanStr,
        canhBaoPhienPhut: xacThuc.canhBaoPhienPhut,
        themDong,
      });
    }

    // 8. Gửi dữ liệu ghi theo khuôn: POST /tram/ghi/<nhanh>/<khuon>
    const ghiMatch = /^\/tram\/ghi\/([^/]+)\/([^/]+)$/.exec(duongDanSach);
    if (method === 'POST' && ghiMatch) {
      const [, maNhanh, tenKhuon] = ghiMatch;
      const nhanh = nhanhMap.get(maNhanh);
      const khuon = nhanh ? nhanh.khuon_ghi.find((k) => k.ten === tenKhuon) : null;
      if (!nhanh || !khuon) {
        await ghiNhatKy({ atMs: nowMs, em: xacThuc.em, duongDan: duongDanSach, ketQua: 'KHONG_TIM_THAY' });
        return taoPhanHoi({
          ma: 404,
          ketQua: 'KHONG_TIM_THAY',
          em: xacThuc.em,
          hetHanPhien: xacThuc.hetHanStr,
          anHan: xacThuc.anHan,
          canhBaoPhienPhut: xacThuc.canhBaoPhienPhut,
          themDong: [{ ten: 'LY_DO', giaTri: `khong co khuon ghi ${maNhanh}/${tenKhuon}` }],
        });
      }
      const coQuyen = await kiemQuyen(xacThuc.em, maNhanh, 'ghi');
      if (!coQuyen) {
        await ghiNhatKy({ atMs: nowMs, em: xacThuc.em, duongDan: duongDanSach, ketQua: 'KHONG_QUYEN' });
        return taoPhanHoi({
          ma: 403,
          ketQua: 'KHONG_QUYEN',
          em: xacThuc.em,
          hetHanPhien: xacThuc.hetHanStr,
          anHan: xacThuc.anHan,
          canhBaoPhienPhut: xacThuc.canhBaoPhienPhut,
        });
      }

      // Kiểm khuôn trước khi gọi nhánh
      const kiem = kiemTraDuLieuKhuon(khuon, than, xacThuc);
      if (kiem.loi) {
        await ghiNhatKy({ atMs: nowMs, em: xacThuc.em, duongDan: duongDanSach, ketQua: kiem.loi.ketQua });
        return kiem.loi.phanHoi;
      }

      const duLieu = kiem.duLieu;
      const khoaMa = `${maNhanh}/${tenKhuon}/${duLieu.MA}`;
      const daCo = await kho.get('tram_ma_ghi', khoaMa);
      if (daCo) {
        const ketQua = `TRUNG #${daCo.id}`;
        await ghiNhatKy({ atMs: nowMs, em: xacThuc.em, duongDan: duongDanSach, ketQua });
        return taoPhanHoi({
          ma: 200,
          ketQua,
          em: xacThuc.em,
          hetHanPhien: xacThuc.hetHanStr,
          anHan: xacThuc.anHan,
          canhBaoPhienPhut: xacThuc.canhBaoPhienPhut,
          themDong: [{ ten: 'DOC_LAI', giaTri: daCo.doc_lai }],
        });
      }

      const nguCanh = { em: xacThuc.em, kho, bayGio: () => new Date(nowMs), thamSo, phienId: bamMaPhien(phien) };

      // Kiểm can_truoc nếu khuôn có khai báo
      if (typeof khuon.can_truoc === 'function') {
        const kqTruoc = await khuon.can_truoc(nguCanh, duLieu);
        let thieuList = [];
        let docTruoc = '';
        if (Array.isArray(kqTruoc)) {
          for (const item of kqTruoc) {
            if (typeof item === 'string' && item.trim()) {
              thieuList.push(item.trim());
            } else if (item && typeof item === 'object') {
              if (item.buoc) thieuList.push(String(item.buoc));
              if (!docTruoc && item.doc_truoc) docTruoc = String(item.doc_truoc);
            }
          }
        } else if (kqTruoc && typeof kqTruoc === 'object') {
          if (Array.isArray(kqTruoc.thieu)) thieuList = kqTruoc.thieu.filter(Boolean).map(String);
          if (kqTruoc.doc_truoc) docTruoc = String(kqTruoc.doc_truoc);
        }
        if (thieuList.length > 0) {
          await ghiNhatKy({ atMs: nowMs, em: xacThuc.em, duongDan: duongDanSach, ketQua: 'CHUA_DU_BUOC' });
          return taoPhanHoi({
            ma: 409,
            ketQua: 'CHUA_DU_BUOC',
            em: xacThuc.em,
            hetHanPhien: xacThuc.hetHanStr,
            anHan: xacThuc.anHan,
            canhBaoPhienPhut: xacThuc.canhBaoPhienPhut,
            themDong: [
              { ten: 'THIEU', giaTri: thieuList.join('; ') },
              { ten: 'DOC_TRUOC', giaTri: docTruoc || khuon.doc_truoc || `/tram/doc/${maNhanh}/danh-sach` },
            ],
          });
        }
      }

      const kqGhi = await khuon.ham(nguCanh, duLieu);
      if (kqGhi && kqGhi.tu_choi) {
        const tuChoi = taoTuChoi(
          xacThuc,
          kqGhi.tu_choi.dong || 'MA_VIEC',
          kqGhi.tu_choi.ly_do || 'du lieu khong hop le',
          kqGhi.tu_choi.cach_sua || 'kiem tra lai gia tri va gui lai'
        );
        await ghiNhatKy({ atMs: nowMs, em: xacThuc.em, duongDan: duongDanSach, ketQua: tuChoi.ketQua });
        return tuChoi.phanHoi;
      }

      const idMoi = String((kqGhi && kqGhi.id) || duLieu.MA);
      const docLai = (kqGhi && kqGhi.doc_lai) || `/tram/doc/${maNhanh}/danh-sach`;
      await kho.put('tram_ma_ghi', khoaMa, { id: idMoi, doc_lai: docLai, at: nowMs, em: xacThuc.em });

      const ketQua = `DA_GHI #${idMoi}`;
      await ghiNhatKy({ atMs: nowMs, em: xacThuc.em, duongDan: duongDanSach, ketQua });

      const themDong = [{ ten: 'DOC_LAI', giaTri: docLai }];
      if (kqGhi && Array.isArray(kqGhi.dong_them)) {
        for (const d of kqGhi.dong_them) themDong.push(d);
      }

      return taoPhanHoi({
        ma: 200,
        ketQua,
        em: xacThuc.em,
        hetHanPhien: xacThuc.hetHanStr,
        anHan: xacThuc.anHan,
        canhBaoPhienPhut: xacThuc.canhBaoPhienPhut,
        themDong,
      });
    }

    // Không khớp tuyến nào
    await ghiNhatKy({ atMs: nowMs, em: xacThuc.em, duongDan: duongDanSach, ketQua: 'KHONG_TIM_THAY' });
    return taoPhanHoi({
      ma: 404,
      ketQua: 'KHONG_TIM_THAY',
      em: xacThuc.em,
      hetHanPhien: xacThuc.hetHanStr,
      canhBaoPhienPhut: xacThuc.canhBaoPhienPhut,
      themDong: [{ ten: 'LY_DO', giaTri: `duong dan khong hop le (${method} ${duongDanSach})` }],
    });
  }

  return {
    xuLy,
    dangKyNhanh,
    thuHoiPhien,
    chayDinhKy,
    tinhHenKeTiep,
  };
}
