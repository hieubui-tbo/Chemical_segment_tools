/* ═══════════════════════════════════════════════════════════════
   BƯỚC 3 KIỂM TRA CHẤT LƯỢNG · BƯỚC 6 BỔ SUNG SỐ LIỆU · BƯỚC 8 ĐỐI CHIẾU GIÁ TRỊ
   ═══════════════════════════════════════════════════════════════ */
import { parseNumberDetailed, parseDate, detectDateOrder, positiveOrNull } from "../numbers.js";
import { normText } from "../text.js";
import { lookupUnit } from "../dict/units.js";
import { resolveCountry, COUNTRY_STATUS } from "../dict/countries.js";
import { compilePlaceholders, placeholderReason } from "../names.js";
import { SCHEMA_FIELDS, TOL_HOW } from "../constants.js";
import { isQ0 } from "./identify.js";

const NUM_FIELDS = ["unitPrice", "totalValue", "quantity"];
const TEXT_FIELDS = ["productDesc", "supplier", "purchaser", "countryOrigin", "purchCountry", "unit"];
const FIELD_LABEL = Object.fromEntries(SCHEMA_FIELDS.map((f) => [f.key, f.label]));

const val = (y, f, i) => (y.map[f] >= 0 ? y.rows[i][y.map[f]] : null);

/* ═════════ BƯỚC 3 — KIỂM TRA CHẤT LƯỢNG ═════════ */
export function runQuality(engine, progress) {
  const ph = compilePlaceholders(engine.settings.customPlaceholders);
  const out = { years: {} };
  const unitAll = new Map();
  const countryUnmapped = new Map();
  engine.years.forEach((y, yi) => {
    const num = {}, text = {};
    NUM_FIELDS.forEach((f) => (num[f] = { valid: 0, zero: 0, negative: 0, text: 0, invalid: 0, blank: 0, fromText: 0 }));
    TEXT_FIELDS.forEach((f) => (text[f] = { filled: 0, blank: 0, placeholder: 0 }));
    const dup = new Array(y.n).fill("");
    const dateCol = y.map.date >= 0 ? new Array(y.n).fill(null) : null;
    const dateOrder = dateCol ? detectDateOrder(y.rows.map((r) => r[y.map.date])) : "dmy";
    let dupCount = 0, coreOK = 0, dateOK = 0, dateBad = 0, dateYearMismatch = 0;
    let dMin = Infinity, dMax = -Infinity;
    const months = new Set();
    const seen = new Map();
    const uniqSupp = new Set(), uniqPurch = new Set();

    for (let i = 0; i < y.n; i++) {
      const vals = {};
      for (const f of NUM_FIELDS) {
        const raw = val(y, f, i);
        const r = parseNumberDetailed(raw);
        const s = num[f];
        if (r.kind === "blank") s.blank++;
        else if (r.kind === "text") s.text++;
        else if (r.kind === "invalid") s.invalid++;
        else {
          if (typeof raw === "string") s.fromText++;
          if (r.value > 0) s.valid++; else if (r.value === 0) s.zero++; else s.negative++;
        }
        vals[f] = r.value;
      }
      for (const f of TEXT_FIELDS) {
        const raw = val(y, f, i);
        const s = text[f];
        const str = raw === null || raw === undefined ? "" : String(raw).trim();
        if (!str) s.blank++;
        else if ((f === "supplier" || f === "purchaser") && placeholderReason(str, ph)) s.placeholder++;
        else if (f !== "supplier" && f !== "purchaser" && ["NONE", "N A", "NA", "OTHER", "OTHERS", "UNKNOWN", "NIL"].includes(normText(str))) s.placeholder++;
        else s.filled++;
      }
      const unitRaw = val(y, "unit", i);
      const u = lookupUnit(unitRaw);
      const uk = u.unit || "(trống)";
      const ue = unitAll.get(uk) || { unit: uk, count: 0, examples: new Set(), kind: u.kind, factor: u.factor, label: u.label };
      ue.count++; if (ue.examples.size < 4 && unitRaw !== null) ue.examples.add(String(unitRaw));
      unitAll.set(uk, ue);

      for (const f of ["countryOrigin", "purchCountry"]) {
        const raw = val(y, f, i);
        const c = resolveCountry(raw);
        if (c.status === COUNTRY_STATUS.UNKNOWN) {
          const k = String(raw).trim();
          const e = countryUnmapped.get(k) || { value: k, field: FIELD_LABEL[f], count: 0 };
          e.count++; countryUnmapped.set(k, e);
        }
      }
      const s1 = val(y, "supplier", i), p1 = val(y, "purchaser", i);
      if (s1) uniqSupp.add(normText(s1)); if (p1) uniqPurch.add(normText(p1));

      // dòng đủ dữ liệu cốt lõi
      const hasValue = vals.totalValue > 0 || (vals.unitPrice > 0 && vals.quantity > 0);
      if (p1 && val(y, "productDesc", i) && hasValue && vals.quantity > 0 && unitRaw) coreOK++;

      // trùng lặp hoàn toàn trên các trường đã ánh xạ
      const key = SCHEMA_FIELDS.map((f) => { const v = val(y, f.key, i); return v instanceof Date ? v.getTime() : (v ?? ""); }).join("\u0001");
      if (seen.has(key)) { dup[i] = "Trùng lặp"; dupCount++; } else seen.set(key, i);

      if (dateCol) {
        const raw = val(y, "date", i);
        const d = parseDate(raw, dateOrder);
        if (d) {
          dateCol[i] = d; dateOK++;
          if (String(d.getUTCFullYear()) !== y.year) dateYearMismatch++;
          else { const t = d.getTime(); if (t < dMin) dMin = t; if (t > dMax) dMax = t; months.add(d.getUTCMonth() + 1); }
        }
        else if (raw !== null && raw !== "") dateBad++;
      }
      if ((i & 8191) === 0) progress((yi + i / y.n) / engine.years.length, `Năm ${y.year}: ${i.toLocaleString("vi-VN")}/${y.n.toLocaleString("vi-VN")} dòng`);
    }
    y.cols.Duplicate_Flag = dup;
    if (dateCol) y.cols.Date_Clean = dateCol;
    y.coverage = coverageOf(y.year, dMin, dMax, months);
    out.years[y.year] = {
      rows: y.n, num, text, duplicates: dupCount, coreComplete: coreOK, coreCompletePct: y.n ? coreOK / y.n : 0,
      uniqueSuppliersRaw: uniqSupp.size, uniquePurchasersRaw: uniqPurch.size,
      date: dateCol ? { parsed: dateOK, unparsed: dateBad, yearMismatch: dateYearMismatch, order: dateOrder } : null,
      coverage: y.coverage,
    };
  });
  out.units = [...unitAll.values()].sort((a, b) => b.count - a.count).map((u) => ({ ...u, examples: [...u.examples].join(", ") }));
  out.countriesUnmapped = [...countryUnmapped.values()].sort((a, b) => b.count - a.count).slice(0, 200);
  out.fieldLabels = FIELD_LABEL;
  return out;
}

/** Quét cột Ngày của một năm để biết kỳ dữ liệu (dùng ngay khi xác nhận ánh xạ cột). */
export function scanCoverage(y) {
  if (!(y.map?.date >= 0)) return null;
  const col = y.map.date;
  const order = detectDateOrder(y.rows.map((r) => r[col]));
  let dMin = Infinity, dMax = -Infinity;
  const months = new Set();
  for (let i = 0; i < y.n; i++) {
    const d = parseDate(y.rows[i][col], order);
    if (!d || String(d.getUTCFullYear()) !== y.year) continue;
    const t = d.getTime(); if (t < dMin) dMin = t; if (t > dMax) dMax = t; months.add(d.getUTCMonth() + 1);
  }
  return coverageOf(y.year, dMin, dMax, months);
}

/** Kỳ dữ liệu của một năm (từ cột Ngày): tháng đầu–cuối, năm chưa trọn 12 tháng. */
export function coverageOf(year, dMin, dMax, months) {
  if (!Number.isFinite(dMin) || !months.size) return null;
  const from = new Date(dMin), to = new Date(dMax);
  const m1 = from.getUTCMonth() + 1, m2 = to.getUTCMonth() + 1;
  const partial = m1 > 1 || m2 < 12;
  const iso = (d) => d.toISOString().slice(0, 10);
  return { from: iso(from), to: iso(to), firstMonth: m1, lastMonth: m2, monthsWithData: months.size, partial, label: partial ? `T${m1}–T${m2}/${year}` : "" };
}

/* ═════════ BƯỚC 6 — BỔ SUNG SỐ LIỆU THIẾU ═════════
   Nếu thiếu ĐÚNG MỘT trong ba trường (Đơn giá, Trị giá, Lượng) và hai trường còn lại hợp lệ (> 0):
     Đơn giá = Trị giá / Lượng · Trị giá = Đơn giá × Lượng · Lượng = Trị giá / Đơn giá
   Giá trị ≤ 0, chữ, ô trống đều coi là "thiếu". Dữ liệu gốc giữ nguyên; kết quả ở cột *_Clean. */
export const BF_FIELD = { unitPrice: "Đơn giá", totalValue: "Trị giá", quantity: "Lượng" };

export function runBackfill(engine, progress) {
  const out = { years: {}, samples: [] };
  engine.years.forEach((y, yi) => {
    const UP = new Float64Array(y.n), TV = new Float64Array(y.n), Q = new Float64Array(y.n);
    const BF = new Array(y.n).fill("");
    const cnt = { unitPrice: 0, totalValue: 0, quantity: 0, notPossible: 0, complete: 0 };
    for (let i = 0; i < y.n; i++) {
      const up = positiveOrNull(parseNumberDetailed(val(y, "unitPrice", i)).value);
      const tv = positiveOrNull(parseNumberDetailed(val(y, "totalValue", i)).value);
      const q = positiveOrNull(parseNumberDetailed(val(y, "quantity", i)).value);
      let u = up, t = tv, qq = q;
      const missing = (up === null) + (tv === null) + (q === null);
      if (missing === 0) cnt.complete++;
      else if (missing === 1) {
        if (up === null) { u = tv / q; BF[i] = BF_FIELD.unitPrice; cnt.unitPrice++; }
        else if (tv === null) { t = up * q; BF[i] = BF_FIELD.totalValue; cnt.totalValue++; }
        else { qq = tv / up; BF[i] = BF_FIELD.quantity; cnt.quantity++; }
        if (out.samples.length < 60) {
          out.samples.push({
            year: y.year, row: y.rowNum[i], field: BF[i],
            unitPrice: val(y, "unitPrice", i), totalValue: val(y, "totalValue", i), quantity: val(y, "quantity", i),
            newValue: BF[i] === BF_FIELD.unitPrice ? u : BF[i] === BF_FIELD.totalValue ? t : qq,
          });
        }
      } else cnt.notPossible++;
      UP[i] = u ?? NaN; TV[i] = t ?? NaN; Q[i] = qq ?? NaN;
      if ((i & 16383) === 0) progress((yi + i / y.n) / engine.years.length, `Năm ${y.year}`);
    }
    y.cols.UnitPrice_Clean = UP; y.cols.TotalValue_Clean = TV; y.cols.Quantity_Clean = Q; y.cols.Backfill_Field = BF;
    out.years[y.year] = { rows: y.n, ...cnt, backfilled: cnt.unitPrice + cnt.totalValue + cnt.quantity };
  });
  return out;
}

/* ═════════ BƯỚC 8 — ĐỐI CHIẾU GIÁ TRỊ (sau khi đã làm sạch tên, số liệu, đơn vị) ═════════
   Độ lệch = |Đơn giá × Lượng − Trị giá| / Trị giá, tính trên giá trị gốc (chưa đổi đơn vị).
   Ngưỡng lệch KHÔNG cố định: mặc định tính TỰ ĐỘNG cho từng năm từ chính phân bố độ lệch của năm đó
   (autoTolerance), hoặc người dùng đặt một ngưỡng cố định. Lệch > ngưỡng ⇒ "Lệch vượt ngưỡng" — bước 9 loại theo Q3.
   Tập dòng ước lượng ngưỡng: đủ ba giá trị gốc, không phải dòng bổ sung, KHÔNG bị Q0 (bước 4) — dòng không thuộc
   sản phẩm nghiên cứu không làm lệch ngưỡng. Cột Đối chiếu giá trị vẫn tính cho mọi dòng (sheet Full đầy đủ).
   Dòng vừa được bổ sung ở bước 6 khớp theo cấu trúc nên không kiểm được ⇒ ghi rõ "Đã bổ sung".
   Kèm Đơn giá gốc quy về USD/tấn (Đơn giá ÷ hệ số quy đổi) để so trực tiếp với Đơn giá (USD/tấn) = Trị giá / Lượng (tấn). */
export const VC = { OK: "Hợp lệ", BAD: "Lệch vượt ngưỡng", MISSING: "Thiếu dữ liệu", BACKFILLED: "Đã bổ sung (không kiểm được)" };

/**
 * Tham số của cách tính ngưỡng tự động (không phải ngưỡng — chỉ là cách đọc phân bố):
 *   K     hệ số rào IQR (như bước 14)            GAP   bước nhảy tối thiểu giữa hai dòng liền nhau để coi là "khoảng trống"
 *   FLOOR lệch dưới mức này luôn coi là làm tròn  CAP   lệch từ mức này trở lên (Đơn giá × Lượng ≥ 1,5 lần hoặc ≤ ½ Trị giá) không bao giờ là "thông thường"
 *   MIN_N số dòng có lệch tối thiểu để tự tính    STEP  ngưỡng đặt ngay trên cụm lệch thông thường: tối đa 1,5 × dòng cuối cụm
 */
export const AUTO_TOL = { K: 1.5, GAP: 1.15, FLOOR: 0.01, CAP: 0.5, MIN_N: 20, STEP: 1.5 };
export { TOL_HOW };
/** Biên các nhóm của biểu đồ phân bố độ lệch (tỷ lệ). Nhóm đầu là "khớp tuyệt đối" (= 0). */
export const DEV_BINS = [0.001, 0.005, 0.01, 0.02, 0.03, 0.05, 0.1, 0.2, 0.3, 0.5, 1, 10, Infinity];

const quart = (sorted, p) => { const h = (sorted.length - 1) * p, lo = Math.floor(h); return lo + 1 < sorted.length ? sorted[lo] + (h - lo) * (sorted[lo + 1] - sorted[lo]) : sorted[lo]; };

/**
 * Ngưỡng lệch tự động từ phân bố độ lệch của một tập dòng (thường là một năm):
 *  1. Dòng lệch từ CAP trở lên (sai tiền tệ, sai đơn vị…) chắc chắn là lỗi ⇒ không dùng để đo "mức lệch thông thường".
 *  2. Mức lệch thông thường = các dòng có lệch (> 0, < CAP): Q1, trung vị, Q3 (như Excel QUARTILE.INC).
 *     Ngưỡng sơ bộ = Q3 + K × IQR (rào IQR) — bộ dữ liệu lệch nhiều thì ngưỡng tự cao lên, lệch ít thì thấp xuống.
 *  3. Không cắt ngang một cụm dòng: từ ngưỡng sơ bộ đi lên tới khoảng trống tự nhiên đầu tiên (hai dòng liền nhau
 *     cách nhau ≥ GAP lần, hoặc tới CAP) và đặt ngưỡng ngay trên cụm (giữa khoảng trống, tối đa STEP × dòng cuối cụm).
 *  4. Giữ trong [FLOOR ; CAP].
 * Trả về null nếu có ít hơn MIN_N dòng có lệch (không đủ dữ liệu để tự tính).
 */
export function autoTolerance(devs) {
  const T = AUTO_TOL;
  let n = 0, nZero = 0, nGross = 0;
  const pos = [];
  for (const d of devs) { if (!(d >= 0)) continue; n++; if (d === 0) nZero++; else if (d >= T.CAP) nGross++; else pos.push(d); }
  const base = { n, nZero, nGross, nPos: pos.length };
  if (pos.length < T.MIN_N) return { ...base, ok: false };
  pos.sort((a, b) => a - b);
  const q1 = quart(pos, 0.25), median = quart(pos, 0.5), q3 = quart(pos, 0.75), mean = pos.reduce((a, b) => a + b, 0) / pos.length;
  const fence = q3 + T.K * (q3 - q1);
  let threshold = fence, how = TOL_HOW.FENCE, gapLo = null, gapHi = null;
  if (fence < T.CAP) {
    // dòng cuối cùng nằm dưới (≤) rào, rồi các dòng phía trên rào cho tới CAP
    let k = -1;
    for (let i = 0; i < pos.length; i++) { if (pos[i] <= fence) k = i; else break; }
    const seq = [];
    if (k >= 0) seq.push(pos[k]);
    for (let i = k + 1; i < pos.length; i++) seq.push(pos[i]);
    seq.push(T.CAP);
    for (let j = 0; j + 1 < seq.length; j++) {
      const a = seq[j], b = seq[j + 1];
      if (a > 0 && b / a >= T.GAP) { gapLo = a; gapHi = b; threshold = Math.min(Math.sqrt(a * b), T.STEP * a); how = TOL_HOW.GAP; break; }
    }
    if (threshold < fence) threshold = fence; // ngưỡng không thấp hơn rào IQR
  }
  if (threshold < T.FLOOR) { threshold = T.FLOOR; how = TOL_HOW.FLOOR; }
  if (threshold > T.CAP) { threshold = T.CAP; how = TOL_HOW.CAP; }
  return { ...base, ok: true, q1, median, q3, mean, fence, gapLo, gapHi, threshold, how };
}

export function runValidate(engine, progress) {
  const s = engine.settings;
  const manual = s.valueToleranceMode === "manual";
  const fixed = Number(s.valueTolerance) > 0 ? Number(s.valueTolerance) : 0.05;
  const out = { years: {}, mode: manual ? "manual" : "auto", fixed, thresholds: {}, samples: [], params: AUTO_TOL, bins: DEV_BINS };
  const flaggedAll = [];
  // Lượt 1: độ lệch từng dòng (mọi dòng) — tập ước lượng ngưỡng chỉ gồm dòng đã nhận diện được sản phẩm (không Q0)
  const D = {};
  engine.years.forEach((y, yi) => {
    const UP = y.cols.UnitPrice_Clean, TV = y.cols.TotalValue_Clean, Q = y.cols.Quantity_Clean, BF = y.cols.Backfill_Field;
    const diff = new Float64Array(y.n).fill(NaN);
    const list = [];
    let q0 = 0;
    for (let i = 0; i < y.n; i++) {
      if (BF[i]) continue;
      const up = UP[i], tv = TV[i], q = Q[i];
      if (up > 0 && tv > 0 && q > 0) {
        const d = Math.abs(up * q - tv) / tv; diff[i] = d;
        if (isQ0(y, i)) q0++; else list.push(d);
      }
      if ((i & 32767) === 0) progress((yi + i / y.n) / (2 * engine.years.length), `Năm ${y.year} — tính độ lệch`);
    }
    D[y.year] = { diff, list, q0 };
  });
  // Ngưỡng từng năm (tự động) — năm ít dữ liệu dùng ngưỡng chung mọi năm, vẫn thiếu thì dùng ngưỡng cố định
  const pooled = manual ? null : autoTolerance(engine.years.flatMap((y) => D[y.year].list));
  out.pooled = pooled;
  engine.years.forEach((y) => {
    if (manual) { out.thresholds[y.year] = { threshold: fixed, how: TOL_HOW.MANUAL, n: D[y.year].list.length }; return; }
    const a = autoTolerance(D[y.year].list);
    if (a.ok) out.thresholds[y.year] = a;
    else if (pooled?.ok) out.thresholds[y.year] = { ...a, threshold: pooled.threshold, how: TOL_HOW.POOLED };
    else out.thresholds[y.year] = { ...a, threshold: fixed, how: TOL_HOW.FALLBACK };
  });
  // Lượt 2: phân loại từng dòng theo ngưỡng của năm
  engine.years.forEach((y, yi) => {
    const UP = y.cols.UnitPrice_Clean, TV = y.cols.TotalValue_Clean, Q = y.cols.Quantity_Clean, BF = y.cols.Backfill_Field;
    const F = y.cols.Conversion_Factor, PMT = y.cols.UnitPrice_per_MT;
    const tol = out.thresholds[y.year].threshold;
    const diff = D[y.year].diff;
    const chk = new Array(y.n), upMT = new Float64Array(y.n).fill(NaN);
    for (let i = 0; i < y.n; i++) if (UP[i] > 0 && F && F[i] > 0) upMT[i] = UP[i] / F[i];
    // biểu đồ phân bố: chỉ dòng dùng ước lượng ngưỡng (đã nhận diện) — khớp với ngưỡng; đếm Hợp lệ / Vượt: mọi dòng
    const c = { ok: 0, bad: 0, missing: 0, backfilled: 0, estimated: D[y.year].list.length, q0Checked: D[y.year].q0, hist: new Array(DEV_BINS.length + 1).fill(0) };
    for (let i = 0; i < y.n; i++) {
      if (BF[i]) { chk[i] = VC.BACKFILLED; c.backfilled++; continue; }
      const d = diff[i];
      if (!(d >= 0)) { chk[i] = VC.MISSING; c.missing++; continue; }
      if (!isQ0(y, i)) { if (d === 0) c.hist[0]++; else { let b = 0; while (d > DEV_BINS[b]) b++; c.hist[b + 1]++; } }
      if (d > tol) {
        chk[i] = VC.BAD; c.bad++;
        if (flaggedAll.length < 5000) flaggedAll.push({ year: y.year, row: y.rowNum[i], unitPrice: UP[i], quantity: Q[i], totalValue: TV[i], calc: UP[i] * Q[i], diff: d, threshold: tol, unit: val(y, "unit", i), desc: val(y, "productDesc", i), upMT: upMT[i], priceMT: PMT ? PMT[i] : NaN });
      } else { chk[i] = VC.OK; c.ok++; }
      if ((i & 32767) === 0) progress(0.5 + (yi + i / y.n) / (2 * engine.years.length), `Năm ${y.year}`);
    }
    y.cols.Value_Check = chk; y.cols.Value_Check_Diff = diff; y.cols.UnitPrice_Orig_per_MT = upMT;
    out.years[y.year] = { rows: y.n, ...c, threshold: tol };
  });
  out.samples = flaggedAll.sort((a, b) => b.diff - a.diff).slice(0, 50);
  return out;
}
