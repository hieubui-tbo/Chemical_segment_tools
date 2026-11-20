/* ═══════════════════════════════════════════════════════════════
   BƯỚC 6 — QUY ĐỔI ĐƠN VỊ VỀ TẤN (chỉ đơn vị khối lượng cụ thể — không suy luận từ mô tả)
   BƯỚC 13 — LỌC NGOẠI LAI IQR (theo Năm × Sản phẩm mục tiêu × Phân khúc, chỉ dòng Clean)
   BƯỚC 14 — CHỈ SỐ PHÂN KHÚC (trên dòng Clean; dòng có cờ không dùng tính giá)
   ═══════════════════════════════════════════════════════════════ */
import { lookupUnit, UNIT_KIND, describeFactor } from "../dict/units.js";
import { quantileInc } from "../numbers.js";
import { LABELS } from "../constants.js";

const val = (y, f, i) => (y.map[f] >= 0 ? y.rows[i][y.map[f]] : null);
export const OUT_OF_SCOPE = "Ngoài phạm vi sản phẩm";
export const UNCLASSIFIED = "Chưa phân loại";

export const US = {
  CONVERTED: "Đã quy đổi",
  AMBIGUOUS: "Mơ hồ – chưa quy đổi",
  NON_MASS: "Không phải khối lượng",
  UNKNOWN: "Chưa có hệ số",
  BLANK: "Thiếu đơn vị",
  NO_QTY: "Thiếu lượng",
  EXCLUDED: "Người dùng chọn không quy đổi",
};

export const FACTOR_SOURCE = { USER: "Người dùng", DICT: "Từ điển" };

/* ═════════ BƯỚC 6 — QUY ĐỔI ĐƠN VỊ ═════════ */
export function runUnits(engine, progress) {
  const s = engine.settings;
  const user = s.unitFactors || {};
  // 1) thống kê đơn vị + giá tham chiếu (trung vị giá/tấn có trọng số trị giá, chỉ từ các đơn vị khối lượng chuẩn)
  const stats = new Map();
  const refSamples = [];
  engine.years.forEach((y) => {
    const Q = y.cols.Quantity_Clean, TV = y.cols.TotalValue_Clean;
    for (let i = 0; i < y.n; i++) {
      const raw = val(y, "unit", i);
      const u = lookupUnit(raw);
      const key = u.unit || "";
      let st = stats.get(key);
      if (!st) { st = { unit: key, label: u.label, kind: u.kind, dictFactor: u.factor, rows: 0, rowsPriced: 0, value: 0, examples: new Set(), unitValues: [] }; stats.set(key, st); }
      st.rows++;
      if (st.examples.size < 3 && raw !== null && raw !== undefined) st.examples.add(String(raw));
      if (Q[i] > 0 && TV[i] > 0) {
        st.rowsPriced++; st.value += TV[i];
        // trọng số = TRỊ GIÁ (không dùng khối lượng: một dòng sai đơn vị có khối lượng ảo khổng lồ sẽ kéo lệch trung vị)
        if (st.unitValues.length < 20000) st.unitValues.push([TV[i] / Q[i], TV[i]]);
        if (u.factor) refSamples.push([TV[i] / (Q[i] * u.factor), TV[i]]);
      }
    }
  });
  const refPrice = weightedMedian(refSamples);

  // 2) gợi ý hệ số cho đơn vị chưa có trong từ điển / mơ hồ dựa trên giá ngụ ý
  const CANDS = [1, 0.001, 0.000001, 0.90718474, 1.0160469088, 0.1, 0.05, 0.025, 0.00045359237];
  const table = [...stats.values()].map((st) => {
    let suggestion = null;
    // Chỉ gợi ý cho đơn vị CHƯA CÓ trong từ điển hoặc MƠ HỒ — gợi ý không tự áp dụng, người dùng chọn hệ số mới có hiệu lực
    if (!st.dictFactor && (st.kind === UNIT_KIND.UNKNOWN || st.kind === UNIT_KIND.AMBIGUOUS) && st.unitValues.length >= 3 && refPrice) {
      const med = weightedMedian(st.unitValues);
      let best = null;
      for (const f of CANDS) {
        const implied = med / f;
        const d = Math.abs(Math.log(implied / refPrice));
        if (!best || d < best.d) best = { f, d, implied };
      }
      if (best && best.d < Math.log(4)) suggestion = { factor: best.f, impliedPrice: best.implied, label: describeFactor(best.f) };
    }
    const hasUser = Object.prototype.hasOwnProperty.call(user, st.unit);
    const applied = hasUser ? (user[st.unit] === null || user[st.unit] === "" ? null : Number(user[st.unit])) : st.dictFactor;
    return {
      unit: st.unit || "(trống)", unitKey: st.unit, label: st.label, kind: st.kind, rows: st.rows, rowsPriced: st.rowsPriced, value: st.value,
      examples: [...st.examples].join(", "), dictFactor: st.dictFactor, appliedFactor: applied ?? null,
      source: hasUser ? FACTOR_SOURCE.USER : st.dictFactor ? FACTOR_SOURCE.DICT : "—", suggestion,
    };
  }).sort((a, b) => b.value - a.value || b.rows - a.rows);
  const byUnit = new Map(table.map((t) => [t.unitKey, t]));

  // 3) quy đổi từng dòng
  // Khoảng giá hợp lý: người nghiên cứu đặt theo đặc thù sản phẩm (hồ sơ sản phẩm) — nếu để 0 thì tự tính từ giá tham chiếu.
  const bMin = Number(s.priceBandMin) > 0 ? Number(s.priceBandMin) : 0;
  const bMax = Number(s.priceBandMax) > 0 ? Number(s.priceBandMax) : 0;
  const band = {
    low: bMin || (refPrice ? refPrice / 50 : 0),
    high: bMax || (refPrice ? refPrice * 2000 : Infinity),
    mode: bMin || bMax ? (bMin && bMax ? "Thủ công" : "Kết hợp thủ công + tự động") : "Tự động theo giá tham chiếu",
  };
  const sanityOn = s.priceSanityCheck && (refPrice || bMin || bMax);
  const out = { years: {}, refPrice, units: table, sanity: sanityOn ? band : null };
  engine.years.forEach((y, yi) => {
    const Q = y.cols.Quantity_Clean, TV = y.cols.TotalValue_Clean, UP = y.cols.UnitPrice_Clean;
    const UStd = new Array(y.n), USt = new Array(y.n), F = new Float64Array(y.n).fill(NaN), QMT = new Float64Array(y.n).fill(NaN), PMT = new Float64Array(y.n).fill(NaN);
    const c = { converted: 0, ambiguous: 0, nonMass: 0, unknown: 0, blank: 0, noQty: 0, excluded: 0, priced: 0, qtyMT: 0 };
    for (let i = 0; i < y.n; i++) {
      const u = lookupUnit(val(y, "unit", i));
      const t = byUnit.get(u.unit || "");
      UStd[i] = u.unit;
      const f = t ? t.appliedFactor : null;
      let status;
      if (!u.unit) status = US.BLANK;
      else if (f > 0) status = US.CONVERTED;
      else if (t && t.source === FACTOR_SOURCE.USER) status = US.EXCLUDED;
      else if (u.kind === UNIT_KIND.AMBIGUOUS) status = US.AMBIGUOUS;
      else if (u.kind === UNIT_KIND.NON_MASS) status = US.NON_MASS;
      else status = US.UNKNOWN;
      if (f > 0) {
        F[i] = f;
        if (Q[i] > 0) {
          QMT[i] = Q[i] * f;
          if (TV[i] > 0) PMT[i] = TV[i] / QMT[i];
          else if (UP[i] > 0) PMT[i] = UP[i] / f;
          c.converted++;
          c.qtyMT += QMT[i];
          if (PMT[i] > 0) c.priced++;
        } else { status = US.NO_QTY; c.noQty++; }
      } else {
        if (status === US.AMBIGUOUS) c.ambiguous++; else if (status === US.NON_MASS) c.nonMass++;
        else if (status === US.BLANK) c.blank++; else if (status === US.EXCLUDED) c.excluded++; else c.unknown++;
      }
      USt[i] = status;
      if ((i & 16383) === 0) progress((yi + i / y.n) / engine.years.length, `Năm ${y.year}`);
    }
    // Kiểm tra giá/tấn phi lý (dấu hiệu sai đơn vị, vd: ghi TNE nhưng thực chất là KG ⇒ giá thấp hơn 1.000 lần)
    const PS = new Array(y.n).fill("");
    let insane = 0;
    if (sanityOn) {
      const lo2 = band.low, hi2 = band.high;
      for (let i = 0; i < y.n; i++) {
        const pm = PMT[i];
        if (!(pm > 0)) continue;
        if (pm < lo2) { PS[i] = `Thấp phi lý (< ${Math.round(lo2 * 100) / 100} USD/t) – nghi sai đơn vị`; insane++; }
        else if (pm > hi2) { PS[i] = `Cao phi lý (> ${Math.round(hi2)} USD/t) – nghi sai đơn vị`; insane++; }
      }
    }
    c.insane = insane;
    y.cols.Unit_Std = UStd; y.cols.Unit_Status = USt; y.cols.Conversion_Factor = F; y.cols.Quantity_MT = QMT; y.cols.UnitPrice_per_MT = PMT; y.cols.Price_Sanity = PS;
    out.years[y.year] = { rows: y.n, ...c };
  });
  return out;
}

function weightedMedian(pairs) {
  if (!pairs.length) return null;
  const a = pairs.filter((p) => p[0] > 0 && Number.isFinite(p[0])).sort((x, y) => x[0] - y[0]);
  const tot = a.reduce((s, p) => s + p[1], 0);
  let acc = 0;
  for (const p of a) { acc += p[1]; if (acc >= tot / 2) return p[0]; }
  return a.length ? a[a.length - 1][0] : null;
}

/* ═════════ BƯỚC 13 — IQR ═════════
   Chỉ xét dòng Clean (Giữ lại sau lọc = Có). Nhóm: Năm × Phân khúc cuối cùng; khai từ 2 sản phẩm mục tiêu trở lên
   thì nhóm thêm theo sản phẩm (Năm × Sản phẩm × Phân khúc). Giá trị: Đơn giá (USD/tấn) > 0; dòng giá phi lý không vào mẫu.
   Q1, Q3 tính như Excel QUARTILE.INC; ngưỡng = [Q1 − k·IQR ; Q3 + k·IQR] (k mặc định 1.5).
   Tùy chọn tính trên log(giá) — phù hợp phân phối giá lệch phải. Dòng ngoại lai vẫn nằm trong Clean (chỉ gắn cờ). */
export const IQ = { IN: "Trong ngưỡng", OUT: "Ngoại lai IQR", FEW: "Không đủ dữ liệu", NOPRICE: "Không có giá", INSANE: "Giá phi lý (không đưa vào IQR)" };

/** Khóa nhóm phân tích của dòng: phân khúc, kèm sản phẩm mục tiêu nếu có từ 2 sản phẩm. */
export function groupKeyOf(multi, TP, SEG, i) {
  const seg = SEG?.[i] || UNCLASSIFIED;
  if (!multi) return { key: seg, product: "", segment: seg };
  const product = TP?.[i] || "—";
  return { key: `${product} › ${seg}`, product, segment: seg };
}
const isMulti = (engine) => (engine.results.filter?.multiProduct) || false;

export function runIQR(engine, progress) {
  const s = engine.settings;
  const k = Number(s.iqrMultiplier) || 1.5, minN = Math.max(3, Number(s.iqrMinN) || 4), useLog = !!s.iqrLog;
  const multi = isMulti(engine);
  const out = { years: {}, k, minN, useLog, multiProduct: multi };
  engine.years.forEach((y, yi) => {
    const P = y.cols.UnitPrice_per_MT, SEG = y.cols.Final_Segment, TP = y.cols.Target_Product, FI = y.cols.Final_Included, PS = y.cols.Price_Sanity;
    const chk = new Array(y.n).fill(""), lowA = new Float64Array(y.n).fill(NaN), upA = new Float64Array(y.n).fill(NaN);
    const groups = new Map();
    for (let i = 0; i < y.n; i++) {
      if (FI && FI[i] !== LABELS.YES) continue;
      if (!(P[i] > 0)) { chk[i] = IQ.NOPRICE; continue; }
      if (PS && PS[i]) { chk[i] = IQ.INSANE; continue; }
      const g = groupKeyOf(multi, TP, SEG, i);
      if (!groups.has(g.key)) groups.set(g.key, { ...g, all: [], sample: [] });
      const G = groups.get(g.key);
      G.all.push(i); G.sample.push(useLog ? Math.log(P[i]) : P[i]);
    }
    const res = {};
    groups.forEach((g, key) => {
      const n = g.sample.length;
      const head = { product: g.product, segment: g.segment };
      if (n < minN) {
        g.all.forEach((i) => (chk[i] = IQ.FEW));
        res[key] = { ...head, n, q1: null, median: null, q3: null, iqr: null, lower: null, upper: null, outliers: 0, outLow: 0, outHigh: 0, note: `Chỉ có ${n} giá (< ${minN})` };
        return;
      }
      const sorted = g.sample.slice().sort((a, b) => a - b);
      let q1 = quantileInc(sorted, 0.25), q3 = quantileInc(sorted, 0.75), med = quantileInc(sorted, 0.5);
      const iqr = q3 - q1;
      let lower = q1 - k * iqr, upper = q3 + k * iqr;
      if (useLog) { lower = Math.exp(lower); upper = Math.exp(upper); q1 = Math.exp(q1); q3 = Math.exp(q3); med = Math.exp(med); }
      let outL = 0, outH = 0;
      for (const i of g.all) {
        lowA[i] = lower; upA[i] = upper;
        if (P[i] < lower) { chk[i] = IQ.OUT; outL++; }
        else if (P[i] > upper) { chk[i] = IQ.OUT; outH++; }
        else chk[i] = IQ.IN;
      }
      const wide = lower > 0 && upper / lower > 100;
      res[key] = { ...head, n, q1, median: med, q3, iqr: useLog ? q3 - q1 : iqr, lower, upper, outliers: outL + outH, outLow: outL, outHigh: outH, note: wide ? "Biên độ rất rộng (trên/dưới > 100 lần) — nên tách phân khúc" : lower < 0 ? "Ngưỡng dưới âm ⇒ chỉ lọc phía trên" : "" };
    });
    y.cols.IQR_Check = chk; y.cols.IQR_Lower = lowA; y.cols.IQR_Upper = upA;
    out.years[y.year] = res;
    progress((yi + 1) / engine.years.length, `Năm ${y.year}`);
  });
  return out;
}

/* ═════════ BƯỚC 14 — CHỈ SỐ PHÂN KHÚC ═════════
   Chỉ dùng dòng Clean (đã qua Q1–Q4 ở bước 8). Theo từng nhóm (phân khúc, hoặc sản phẩm × phân khúc):
     · Số dòng, tổng trị giá: mọi dòng Clean của nhóm.
     · Tổng lượng (tấn): mọi dòng Clean quy đổi được về tấn (Đơn vị (final) = TNE) — kể cả dòng có cờ.
     · Giá: Giá bình quân = Σ Trị giá / Σ Lượng (tấn) — bình quân gia quyền theo khối lượng, kèm trung vị, P25, P75.
       Mặc định KHÔNG dùng dòng có cờ (ngoại lai IQR, giá/tấn phi lý) để tính giá; bật "tính giá trên mọi dòng" để so sánh. */
export const FLAG = { IQR: "Ngoại lai IQR", INSANE: "Giá/tấn phi lý" };

function priceStat(idx, TV, QMT, P) {
  if (!idx.length) return { count: 0, value: 0, qty: 0, avgPrice: null, median: null, p25: null, p75: null, min: null, max: null };
  let v = 0, q = 0;
  const ps = idx.map((i) => { v += TV[i]; q += QMT[i]; return P[i]; }).sort((a, b) => a - b);
  return { count: idx.length, value: v, qty: q, avgPrice: q ? v / q : null, median: quantileInc(ps, 0.5), p25: quantileInc(ps, 0.25), p75: quantileInc(ps, 0.75), min: ps[0], max: ps[ps.length - 1] };
}

export function runMetrics(engine, progress) {
  const s = engine.settings;
  const inclFlag = !!s.priceStatsIncludeFlagged;
  const multi = isMulti(engine);
  const out = { includeFlagged: inclFlag, multiProduct: multi, years: {}, pivot: {}, segments: [] };
  const segSet = new Map();
  engine.years.forEach((y, yi) => {
    const TV = y.cols.TotalValue_Clean, QMT = y.cols.Quantity_MT, P = y.cols.UnitPrice_per_MT;
    const SEG = y.cols.Final_Segment, TP = y.cols.Target_Product, FI = y.cols.Final_Included, IQR = y.cols.IQR_Check, PS = y.cols.Price_Sanity;
    const groups = new Map();
    const blank = (g) => ({ ...g, rows: 0, value: 0, tonRows: 0, qty: 0, flaggedRows: 0, flaggedQty: 0, flaggedValue: 0, flagIqr: 0, flagInsane: 0, all: [], clean: [] });
    const acc = (G, i) => {
      G.rows++;
      if (TV[i] > 0) G.value += TV[i];
      const fIqr = IQR?.[i] === IQ.OUT, fIns = !!PS?.[i], flagged = fIqr || fIns;
      if (flagged) { G.flaggedRows++; if (TV[i] > 0) G.flaggedValue += TV[i]; if (fIqr) G.flagIqr++; if (fIns) G.flagInsane++; }
      if (QMT[i] > 0) { G.tonRows++; G.qty += QMT[i]; if (flagged) G.flaggedQty += QMT[i]; }
      if (TV[i] > 0 && QMT[i] > 0 && P[i] > 0) { G.all.push(i); if (!flagged) G.clean.push(i); }
    };
    const total = blank({ key: "__total", product: "", segment: "TỔNG (Clean)" });
    const prodTot = new Map();
    let dropped = 0;
    for (let i = 0; i < y.n; i++) {
      if (FI && FI[i] !== LABELS.YES) { dropped++; continue; }
      const g = groupKeyOf(multi, TP, SEG, i);
      if (!groups.has(g.key)) groups.set(g.key, blank(g));
      acc(groups.get(g.key), i); acc(total, i);
      if (multi) { if (!prodTot.has(g.product)) prodTot.set(g.product, blank({ key: "__p:" + g.product, product: g.product, segment: `TỔNG ${g.product}` })); acc(prodTot.get(g.product), i); }
    }
    const fin = (G) => {
      const priceAll = priceStat(G.all, TV, QMT, P), priceClean = priceStat(G.clean, TV, QMT, P);
      const { all, clean, ...rest } = G;
      return { ...rest, priceAll, priceClean, price: inclFlag ? priceAll : priceClean };
    };
    const rows = [...groups.values()].map(fin).sort((a, b) => (a.product || "").localeCompare(b.product || "") || b.qty - a.qty || b.rows - a.rows);
    const T = fin(total);
    rows.forEach((r) => { r.qtyShare = T.qty ? r.qty / T.qty : null; segSet.set(r.key, { key: r.key, product: r.product, segment: r.segment }); });
    const productTotals = [...prodTot.values()].map(fin);
    productTotals.forEach((r) => (r.qtyShare = T.qty ? r.qty / T.qty : null));
    out.years[y.year] = { rows, total: T, productTotals, rowsTotal: y.n, rowsClean: y.n - dropped, rowsDropped: dropped };
    progress((yi + 1) / engine.years.length, `Năm ${y.year}`);
  });
  out.segments = [...segSet.values()].sort((a, b) => (a.product || "").localeCompare(b.product || "") || (a.segment === UNCLASSIFIED) - (b.segment === UNCLASSIFIED) || a.segment.localeCompare(b.segment));
  out.segments.forEach(({ key }) => {
    out.pivot[key] = {};
    engine.years.forEach((y) => {
      const r = out.years[y.year].rows.find((x) => x.key === key);
      out.pivot[key][y.year] = r ? { qty: r.qty, value: r.value, avgPrice: r.price.avgPrice, median: r.price.median, count: r.rows, priceCount: r.price.count } : null;
    });
  });
  return out;
}
