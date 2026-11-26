/* ═══════════════════════════════════════════════════════════════
   BƯỚC 9 — LỌC DỮ LIỆU (Full → Clean) VÀ KIỂM TRA GIÁ/TẤN
   Mọi dòng khởi đầu "Giữ lại sau lọc" = Có. Thứ tự: Q0 (kết quả bước 4) → Q1 → Q2 → Q3 → Q4; mỗi quy tắc chỉ xét
   dòng còn "Có" và dòng đã bị loại giữ nguyên lý do đầu tiên. Dòng thiếu dữ liệu để kiểm tra một quy tắc thì quy tắc
   đó giữ dòng (trừ Q0, Q1 — hai quy tắc xét chính việc thiếu).
     Q0 — Không nhận diện được sản phẩm (bước 4).
     Q1 — Trống cả ba giá trị gốc: Đơn giá, Trị giá, Lượng đều trống (ô trống hoặc ≤ 0).
     Q2 — Ngoài phạm vi nghiên cứu: xét từng sản phẩm dòng đã nhận diện được ở bước 4; mô tả có từ khóa loại trừ
          riêng của sản phẩm nào thì sản phẩm đó bị gạt. Còn ít nhất một sản phẩm ⇒ giữ ("Sản phẩm mục tiêu" = các
          sản phẩm còn lại); bị gạt hết ⇒ loại. Không dùng mã HS.
     Q3 — Đơn giá × Lượng không khớp Trị giá: đủ ba giá trị gốc và lệch > ngưỡng của năm (bước 8).
     Q4 — Trùng giữa các nguồn: giống hệt mọi cột gốc trừ cột Nguồn (chữ chuẩn hóa, số làm tròn 4 chữ số,
          cùng ngày). Trong mỗi nhóm, nguồn ưu tiên cao nhất (B) được giữ; nguồn khác (A) bị loại khi số dòng
          của A bằng số dòng của B, ngược lại chỉ đánh dấu nghi trùng.
   Dòng trùng lặp trong cùng nguồn (bước 3) chỉ giữ cờ, không bị loại ở bước nào.
   Kèm 4 cột cuối (final): Lượng theo tấn khi quy đổi được, đơn vị TNE, trị giá USD, đơn giá = trị giá ÷ lượng.
   Sau Q1–Q4 (trên Clean): giá tham chiếu riêng từng sản phẩm và cờ giá/tấn phi lý (khoảng ÷ k đến × k).
   ═══════════════════════════════════════════════════════════════ */
import { LABELS } from "../constants.js";
import { stripDiacritics } from "../text.js";
import { parseNumberDetailed } from "../numbers.js";
import { resolveCountry, COUNTRY_STATUS } from "../dict/countries.js";
import { VC } from "./prep.js";
import { US, weightedMedian } from "./price.js";
import { cmpText, compileProducts, firstHit, normalizeTargets, normalizeKeywordList, shortExclusionWarnings } from "./targets.js";
import { identifiedOf } from "./identify.js";

export { cmpText, normalizeTargets, normalizeKeywordList, shortExclusionWarnings };

/** Lý do loại (cột "Lý do loại") — mã quy tắc đứng đầu để lọc nhanh. */
export const Q = {
  Q0: "Q0 - Không nhận diện được sản phẩm",
  Q1: "Q1 - Trống cả ba giá trị gốc",
  Q2: "Q2 - Ngoài phạm vi nghiên cứu",
  Q3: "Q3 - Đơn giá × Lượng không khớp Trị giá",
  Q4: "Q4 - Trùng giữa các nguồn",
};
export const RULES = ["Q0", "Q1", "Q2", "Q3", "Q4"];
export const ruleOf = (reason) => (reason ? String(reason).slice(0, 2) : "");
export const UNIT_FINAL_TON = "TNE";
export const SUSPECT_PREFIX = "Nghi trùng";
/** Khoảng giá hợp lý = giá tham chiếu ÷ k đến × k. k trong [2 ; 31]: k² < 1.000 ⇒ mọi lỗi nhầm kg/tấn (lệch đúng 1.000 lần) rơi ra ngoài khoảng. */
export const PRICE_BAND = { MIN_K: 2, MAX_K: 31, DEFAULT_K: 30, MIN_ROWS: 5 };
export const validBandFactor = (k) => { const n = Number(k); return Number.isFinite(n) && n >= PRICE_BAND.MIN_K && n <= PRICE_BAND.MAX_K; };

const val = (y, f, i) => (y.map[f] >= 0 ? y.rows[i][y.map[f]] : null);
const fmtP = (v) => (Number.isFinite(v) ? v.toLocaleString("vi-VN", { maximumFractionDigits: v >= 100 ? 0 : 2 }) : "—");

/**
 * Thử nhanh một mô tả với bộ sản phẩm đang soạn (bước 4 + Q2): { rule: ""|"Q0"|"Q2", identified:[{name,keyword}], kept:[tên], excluded:[{name,keyword}] }.
 * Không khai sản phẩm ⇒ rule "" (Q0, Q2 không áp dụng).
 */
export function compileTargets(products) {
  const prods = compileProducts(products);
  return {
    active: prods.length > 0, prods,
    test(desc) {
      if (!prods.length) return { rule: "", identified: [], kept: [], excluded: [] };
      const text = cmpText(desc);
      const identified = [], kept = [], excluded = [];
      if (text) prods.forEach((p) => {
        const inc = firstHit(text, p.inc);
        if (!inc) return;
        identified.push({ name: p.name, keyword: inc.raw });
        const exc = firstHit(text, p.exc);
        if (exc) excluded.push({ name: p.name, keyword: exc.raw }); else kept.push(p.name);
      });
      return { rule: !identified.length ? "Q0" : !kept.length ? "Q2" : "", identified, kept, excluded };
    },
  };
}

/* ─────────── Nguồn dữ liệu & thứ tự ưu tiên ─────────── */
/** Tên nguồn của dòng: cột Nguồn dữ liệu (nếu đã ánh xạ), không thì tên tệp. */
export function sourceOf(y, i) {
  if (y.map.dataSource >= 0) { const v = y.rows[i][y.map.dataSource]; const s = v === null || v === undefined ? "" : String(v).trim(); return s || "(trống)"; }
  return y.srcNames[y.srcIdx[i]].file;
}

/** Nhóm ưu tiên mặc định: 1 = nguồn mang tên quốc gia (số liệu hải quan của chính nước đó) · 2 = nguồn khác · 3 = nguồn đuôi (EXP), (QK)… */
export function sourceTier(name) {
  const n = stripDiacritics(name).toUpperCase();
  if (/\(\s*(EXP|EXPORT|EXPORTS|QK|XK|XUAT KHAU|TRANSIT|RE ?EXPORT)\s*\)/.test(n) || /[\s_-](EXP|EXPORT|QK|XK)\s*$/.test(n)) return 3;
  if (resolveCountry(name).status === COUNTRY_STATUS.OK) return 1;
  return 2;
}
export const TIER_LABEL = { 1: "Nguồn mang tên quốc gia", 2: "Nguồn khác", 3: "Nguồn đuôi (EXP)/(QK)" };

/** Danh sách nguồn (mọi năm) + thứ tự ưu tiên đang áp dụng: thứ tự người dùng đặt trước, phần còn lại theo nhóm mặc định rồi số dòng. */
export function sourceInventory(engine) {
  const cnt = new Map();
  for (const y of engine.years) {
    for (let i = 0; i < y.n; i++) { const s = sourceOf(y, i); cnt.set(s, (cnt.get(s) || 0) + 1); }
  }
  const user = (engine.settings.sourcePriority || []).filter((s) => cnt.has(s));
  const rest = [...cnt.keys()].filter((s) => !user.includes(s))
    .sort((a, b) => sourceTier(a) - sourceTier(b) || cnt.get(b) - cnt.get(a) || a.localeCompare(b));
  const order = [...user, ...rest];
  return {
    mapped: engine.years.some((y) => y.map?.dataSource >= 0),
    order,
    sources: order.map((name, k) => ({ name, rows: cnt.get(name), rank: k + 1, tier: sourceTier(name), tierLabel: TIER_LABEL[sourceTier(name)], custom: user.includes(name) })),
  };
}

/** Cột gốc dùng để so trùng Q4: mọi cột gốc trừ cột Nguồn, bỏ các cột người dùng chọn bỏ qua. */
export function compareColumns(engine, y) {
  const ign = new Set((engine.settings.q4IgnoreColumns || []).map((h) => String(h)));
  const out = [];
  y.headers.forEach((h, j) => {
    if (j === y.map.dataSource || ign.has(h)) return;
    const kind = j === y.map.date ? "date" : j === y.map.unitPrice || j === y.map.totalValue || j === y.map.quantity ? "num" : "auto";
    out.push({ j, h, kind });
  });
  return out;
}
const r4 = (v) => String(Math.round(v * 1e4) / 1e4);
const iso = (d) => (d instanceof Date && !Number.isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : "");
/** Bộ nhớ đệm chuẩn hóa chữ (tên doanh nghiệp, mô tả… lặp lại rất nhiều) — dùng trong một lần chạy. */
function memoText() {
  const m = new Map();
  return (raw) => {
    if (raw === null || raw === undefined) return "";
    const k = String(raw);
    let v = m.get(k);
    if (v === undefined) { v = cmpText(k); if (m.size < 400000) m.set(k, v); }
    return v;
  };
}
function cellKey(y, i, c, DC, ct) {
  const raw = y.rows[i][c.j];
  if (c.kind === "date") { const d = DC ? iso(DC[i]) : ""; return d || (raw instanceof Date ? iso(raw) : ct(raw)); }
  if (c.kind === "num") {
    if (raw === null || raw === undefined || raw === "") return "";
    const v = typeof raw === "number" ? raw : parseNumberDetailed(raw).value;
    if (typeof v === "number" && Number.isFinite(v)) return v === 0 ? "" : r4(v);
    return ct(raw);
  }
  if (typeof raw === "number") return Number.isFinite(raw) ? r4(raw) : "";
  if (raw instanceof Date) return iso(raw);
  return ct(raw);
}

/* ─────────── Chạy bước ─────────── */
export function runFilter(engine, progress) {
  const s = engine.settings;
  const V = engine.results.validate || {};
  const ID = engine.results.identify || { active: false, productNames: [] };
  const prods = compileProducts(s.targetProducts);
  const active = !!ID.active;
  if (active && JSON.stringify(prods.map((p) => p.name)) !== JSON.stringify(ID.productNames || [])) {
    throw new Error("Danh sách sản phẩm mục tiêu đã đổi sau khi chạy bước 4 — chạy lại bước 4 (Nhận diện sản phẩm) trước.");
  }
  const inv = sourceInventory(engine);
  const rank = new Map(inv.order.map((n, k) => [n, k]));
  const multi = prods.length >= 2;
  const out = {
    toleranceMode: V.mode || "auto", thresholds: Object.fromEntries(Object.entries(V.thresholds || {}).map(([yr, t]) => [yr, { threshold: t.threshold, how: t.how }])), multiProduct: multi,
    targets: { active, products: prods.map((p) => ({ name: p.name, include: p.inc.length, exclude: p.exc.length, rows: 0, value: 0 })) },
    q2Table: prods.flatMap((p) => p.exc.map((k) => ({ product: p.name, keyword: k.raw, rows: 0, value: 0 }))),
    warnings: { shortExclusions: shortExclusionWarnings(s.targetProducts) },
    sources: inv.sources, sourceMapped: inv.mapped,
    years: {}, samples: { Q0: [], Q1: [], Q2: [], Q3: [], Q4: [], suspect: [] }, q4Pairs: [], q2Top: [], compare: [],
  };
  const q2Idx = new Map(out.q2Table.map((r, k) => [r.product + "\u0001" + r.keyword, k]));
  const pairAgg = new Map(), q2Agg = new Map();
  const ct = memoText();
  // Q2 theo mô tả (mô tả quyết định cả kết quả bước 4 lẫn Q2 ⇒ lưu đệm theo mô tả)
  const q2Cache = new Map();
  const q2Of = (desc, ids) => {
    const k = desc === null || desc === undefined ? "" : String(desc);
    let r = q2Cache.get(k);
    if (r === undefined) {
      const text = cmpText(k);
      const keep = [], gone = [];
      for (const p of ids) { const exc = firstHit(text, prods[p].exc); if (exc) gone.push({ p, kw: exc }); else keep.push(p); }
      r = { keep, gone, note: gone.map((g) => `${prods[g.p].name}: từ khóa "${g.kw.raw}"`).join("; "), names: keep.map((p) => prods[p].name).join("; ") };
      if (q2Cache.size < 400000) q2Cache.set(k, r);
    }
    return r;
  };
  const SMAX = 40;
  const sample = (key, o) => { if (out.samples[key].length < SMAX) out.samples[key].push(o); };

  engine.years.forEach((y, yi) => {
    const UP = y.cols.UnitPrice_Clean, TV = y.cols.TotalValue_Clean, QC = y.cols.Quantity_Clean;
    const VCK = y.cols.Value_Check, VD = y.cols.Value_Check_Diff, DUP = y.cols.Duplicate_Flag, DC = y.cols.Date_Clean;
    const UST = y.cols.Unit_Status, USTD = y.cols.Unit_Std, QMT = y.cols.Quantity_MT;
    const FI = new Array(y.n).fill(LABELS.YES), ER = new Array(y.n).fill(""), XD = new Array(y.n).fill(""), TP = new Array(y.n).fill(""), SN = new Array(y.n).fill("");
    const TPI = new Array(y.n).fill(null); // chỉ số sản phẩm mục tiêu của dòng (sau Q2)
    const c = { rows: y.n, value: 0, Q0: 0, Q1: 0, Q2: 0, Q3: 0, Q4: 0, kept: 0, keptValue: 0, dropValue: { Q0: 0, Q1: 0, Q2: 0, Q3: 0, Q4: 0 }, q4Groups: 0, suspect: 0, suspectValue: 0, internalDup: 0, insane: 0, insaneValue: 0 };
    const v = (i) => (TV[i] > 0 ? TV[i] : 0);
    const drop = (i, rule) => { FI[i] = LABELS.NO; ER[i] = Q[rule]; c[rule]++; c.dropValue[rule] += v(i); };
    const base = (i) => ({ year: y.year, row: y.rowNum[i], source: sourceOf(y, i), desc: val(y, "productDesc", i), unitPrice: val(y, "unitPrice", i), totalValue: val(y, "totalValue", i), quantity: val(y, "quantity", i), unit: val(y, "unit", i), value: v(i) });
    for (let i = 0; i < y.n; i++) {
      c.value += v(i);
      if (DUP?.[i]) c.internalDup++;
      // Q0 — không nhận diện được sản phẩm (bước 4)
      const ids = active ? identifiedOf(y, i) : null;
      if (active && (!ids || !ids.length)) { drop(i, "Q0"); sample("Q0", base(i)); continue; }
      // Q1 — trống cả ba giá trị gốc (cột *_Clean chỉ khác gốc khi bổ sung từ 2 giá trị có sẵn ⇒ cả ba trống ⇔ cả ba gốc trống)
      if (!(UP[i] > 0) && !(TV[i] > 0) && !(QC[i] > 0)) { drop(i, "Q1"); sample("Q1", base(i)); continue; }
      // Q2 — ngoài phạm vi nghiên cứu (từ khóa loại trừ riêng của từng sản phẩm đã nhận diện)
      if (active) {
        const desc = val(y, "productDesc", i);
        const r = q2Of(desc, ids);
        if (!r.keep.length) {
          drop(i, "Q2"); SN[i] = r.note;
          r.gone.forEach((g) => { const k = q2Idx.get(prods[g.p].name + "\u0001" + g.kw.raw); if (k !== undefined) { out.q2Table[k].rows++; out.q2Table[k].value += v(i); } });
          sample("Q2", { ...base(i), why: r.note });
          const nd = ct(desc).slice(0, 160) || "(trống)";
          const a = q2Agg.get(nd) || { desc: nd, rows: 0, value: 0, why: r.note };
          a.rows++; a.value += v(i); q2Agg.set(nd, a);
          continue;
        }
        TPI[i] = r.keep; TP[i] = r.names;
      }
      // Q3 — đủ ba giá trị gốc và lệch vượt ngưỡng của năm (dòng được bổ sung ở bước 6 không kiểm được ⇒ giữ)
      if (VCK?.[i] === VC.BAD) { drop(i, "Q3"); sample("Q3", { ...base(i), diff: VD[i], calc: UP[i] * QC[i] }); continue; }
    }
    // Q4 — trùng giữa các nguồn
    const cols = compareColumns(engine, y);
    if (yi === 0) out.compare = cols.map((x) => x.h);
    const groups = new Map();
    for (let i = 0; i < y.n; i++) {
      if (FI[i] !== LABELS.YES) continue;
      let key = "";
      for (const col of cols) key += cellKey(y, i, col, DC, ct) + "\u0001";
      const src = sourceOf(y, i);
      let g = groups.get(key);
      if (!g) { g = new Map(); groups.set(key, g); }
      if (!g.has(src)) g.set(src, []);
      g.get(src).push(i);
      if ((i & 16383) === 0) progress((yi + 0.5 + 0.3 * (i / y.n)) / (engine.years.length + 1), `Năm ${y.year} — so trùng giữa các nguồn`);
    }
    groups.forEach((g) => {
      if (g.size < 2) return;
      c.q4Groups++;
      const srcs = [...g.keys()].sort((a, b) => (rank.get(a) ?? 1e9) - (rank.get(b) ?? 1e9));
      const B = srcs[0], bRows = g.get(B);
      for (const A of srcs.slice(1)) {
        const aRows = g.get(A);
        const pk = `${A} → ${B}`;
        const pa = pairAgg.get(pk) || { a: A, b: B, dropped: 0, droppedValue: 0, suspect: 0, suspectValue: 0 };
        if (aRows.length === bRows.length) {
          aRows.forEach((i, k) => { drop(i, "Q4"); XD[i] = `Trùng với nguồn "${B}" (dòng ${y.rowNum[bRows[k]]})`; pa.dropped++; pa.droppedValue += v(i); sample("Q4", { ...base(i), keep: B, keepRow: y.rowNum[bRows[k]] }); });
        } else {
          aRows.forEach((i) => { XD[i] = `${SUSPECT_PREFIX} với nguồn "${B}" (${aRows.length} dòng ≠ ${bRows.length} dòng) – chưa loại`; c.suspect++; c.suspectValue += v(i); pa.suspect++; pa.suspectValue += v(i); sample("suspect", { ...base(i), keep: B, m: aRows.length, k: bRows.length }); });
        }
        pairAgg.set(pk, pa);
      }
    });
    // 4 cột cuối (final)
    const QF = new Float64Array(y.n).fill(NaN), UF = new Array(y.n), TVF = new Float64Array(y.n).fill(NaN), UPF = new Float64Array(y.n).fill(NaN);
    for (let i = 0; i < y.n; i++) {
      const conv = UST?.[i] === US.CONVERTED;
      QF[i] = conv ? QMT[i] : QC[i];
      UF[i] = conv ? UNIT_FINAL_TON : USTD?.[i] || "";
      TVF[i] = TV[i];
      if (TVF[i] > 0 && QF[i] > 0) UPF[i] = TVF[i] / QF[i];
      if (FI[i] === LABELS.YES) {
        c.kept++; c.keptValue += v(i);
        if (TPI[i]) TPI[i].forEach((p) => { out.targets.products[p].rows++; out.targets.products[p].value += v(i); });
      }
    }
    y.cols.Final_Included = FI; y.cols.Exclusion_Reason = ER; y.cols.Cross_Source_Dup = XD;
    y.cols.Target_Product = TP; y.cols.Scope_Note = SN; y.cols.__filter_tp = TPI;
    y.cols.Quantity_Final = QF; y.cols.Unit_Final = UF; y.cols.TotalValue_Final = TVF; y.cols.UnitPrice_Final = UPF;
    out.years[y.year] = c;
    progress((yi + 1) / (engine.years.length + 1), `Năm ${y.year}`);
  });
  out.q4Pairs = [...pairAgg.values()].sort((a, b) => b.dropped + b.suspect - (a.dropped + a.suspect));
  out.q2Top = [...q2Agg.values()].sort((a, b) => b.value - a.value || b.rows - a.rows).slice(0, 60);
  out.price = priceCheck(engine, prods, active, out.years);
  return out;
}

/* ─────────── Giá tham chiếu & cờ giá/tấn phi lý (trên Clean, riêng từng sản phẩm) ───────────
   Dòng đủ điều kiện tính giá tham chiếu của P: thuộc Clean; "Sản phẩm mục tiêu" chỉ gồm đúng P; Unit (final) = TNE;
   Total Value (final) > 0 và Quantity (final) > 0; không có giá trị bổ sung ở bước 6.
   Giá tham chiếu = trung vị có trọng số trị giá của Unit Price (final), gộp mọi năm (cùng hàm weightedMedian như trước).
   Chưa khai sản phẩm ⇒ một nhóm chung cho mọi dòng. Dưới 5 dòng đủ điều kiện ⇒ không tính, không gắn cờ.
   Cờ: mọi dòng Clean có Unit (final) = TNE và giá ngoài [giá tham chiếu ÷ k ; × k] — kể cả dòng bổ sung;
   dòng thuộc nhiều sản phẩm chỉ bị gắn cờ khi nằm ngoài khoảng của mọi sản phẩm có giá tham chiếu.
   Tác dụng của cờ: dòng ở lại Clean, không dùng tính giá, vẫn cộng trị giá và lượng. */
function priceCheck(engine, prods, active, outYears) {
  const s = engine.settings;
  const k = validBandFactor(s.priceBandFactor) ? Number(s.priceBandFactor) : PRICE_BAND.DEFAULT_K;
  const enabled = s.priceSanityCheck !== false;
  const groups = active ? prods.map((p) => p.name) : ["Mọi dòng (chưa khai sản phẩm)"];
  const pairs = groups.map(() => []);
  for (const y of engine.years) {
    const FI = y.cols.Final_Included, UF = y.cols.Unit_Final, TVF = y.cols.TotalValue_Final, QF = y.cols.Quantity_Final, UPF = y.cols.UnitPrice_Final, BF = y.cols.Backfill_Field, TPI = y.cols.__filter_tp;
    for (let i = 0; i < y.n; i++) {
      if (FI[i] !== LABELS.YES || UF[i] !== UNIT_FINAL_TON || !(TVF[i] > 0) || !(QF[i] > 0) || BF?.[i]) continue;
      if (active) { const t = TPI[i]; if (!t || t.length !== 1) continue; pairs[t[0]].push([UPF[i], TVF[i]]); }
      else pairs[0].push([UPF[i], TVF[i]]);
    }
  }
  const products = groups.map((name, g) => {
    const enough = pairs[g].length >= PRICE_BAND.MIN_ROWS;
    const ref = enough ? weightedMedian(pairs[g]) : null;
    return { name, eligible: pairs[g].length, enough, ref, lo: ref ? ref / k : null, hi: ref ? ref * k : null, flagged: 0, flaggedLow: 0, flaggedHigh: 0, flaggedValue: 0, flaggedQty: 0 };
  });
  const out = { enabled, factor: k, minRows: PRICE_BAND.MIN_ROWS, pooled: !active, products, years: {} };
  for (const y of engine.years) {
    const FI = y.cols.Final_Included, UF = y.cols.Unit_Final, TVF = y.cols.TotalValue_Final, QF = y.cols.Quantity_Final, UPF = y.cols.UnitPrice_Final, TPI = y.cols.__filter_tp;
    const PS = new Array(y.n).fill("");
    const c = { flagged: 0, flaggedValue: 0, flaggedQty: 0 };
    if (enabled) for (let i = 0; i < y.n; i++) {
      if (FI[i] !== LABELS.YES || UF[i] !== UNIT_FINAL_TON || !(UPF[i] > 0)) continue;
      const gs = (active ? TPI[i] || [] : [0]).filter((g) => products[g].ref);
      if (!gs.length) continue;
      const p = UPF[i];
      if (!gs.every((g) => p < products[g].lo || p > products[g].hi)) continue;
      const low = gs.every((g) => p < products[g].lo);
      const tag = active && prods.length >= 2 ? `, ${gs.map((g) => products[g].name).join("; ")}` : "";
      PS[i] = gs.length === 1
        ? (low ? `Thấp phi lý (< ${fmtP(products[gs[0]].lo)} USD/t${tag}) – nghi sai đơn vị` : `Cao phi lý (> ${fmtP(products[gs[0]].hi)} USD/t${tag}) – nghi sai đơn vị`)
        : `Ngoài khoảng giá hợp lý của mọi sản phẩm (${gs.map((g) => `${products[g].name}: ${fmtP(products[g].lo)} – ${fmtP(products[g].hi)}`).join("; ")} USD/t) – nghi sai đơn vị`;
      const tv = TVF[i] > 0 ? TVF[i] : 0, q = QF[i] > 0 ? QF[i] : 0;
      c.flagged++; c.flaggedValue += tv; c.flaggedQty += q;
      gs.forEach((g) => { const P = products[g]; P.flagged++; P.flaggedValue += tv; P.flaggedQty += q; if (p < P.lo) P.flaggedLow++; else P.flaggedHigh++; });
    }
    y.cols.Price_Sanity = PS;
    out.years[y.year] = c;
    const Y = outYears[y.year];
    if (Y) { Y.insane = c.flagged; Y.insaneValue = c.flaggedValue; }
  }
  return out;
}

/** Sản phẩm mục tiêu của dòng (có cột riêng khi khai từ 2 sản phẩm trở lên). */
export function targetCol(y) { return y.cols.Target_Product || null; }

/* ─────────── Xem trước Q2 (trình soạn từ khóa loại trừ) — chạy trên dòng đã nhận diện ở bước 4 ─────────── */
export function previewExclusions(engine, def) {
  const prods = compileProducts(def?.products);
  const ID = engine.results.identify;
  const tot = { identified: 0, identifiedValue: 0, dropped: 0, droppedValue: 0, kept: 0, keptValue: 0 };
  const table = prods.flatMap((p) => p.exc.map((k) => ({ product: p.name, keyword: k.raw, rows: 0, value: 0 })));
  const idx = new Map(table.map((r, k) => [r.product + "\u0001" + r.keyword, k]));
  const dropped = new Map();
  if (!ID || !ID.active) return { ready: !!ID, active: false, totals: tot, table, dropped: [], warnings: shortExclusionWarnings(def?.products) };
  const same = JSON.stringify(prods.map((p) => p.name)) === JSON.stringify(ID.productNames || []);
  for (const y of engine.years) {
    const TV = y.cols.TotalValue_Clean;
    for (let i = 0; i < y.n; i++) {
      const ids = identifiedOf(y, i);
      if (!ids || !ids.length) continue;
      const tv = TV ? TV[i] : parseNumberDetailed(val(y, "totalValue", i)).value;
      const v = tv > 0 ? tv : 0;
      tot.identified++; tot.identifiedValue += v;
      if (!same) continue;
      const text = cmpText(val(y, "productDesc", i));
      const gone = [];
      let keep = 0;
      for (const p of ids) { const exc = firstHit(text, prods[p].exc); if (exc) gone.push({ p, kw: exc }); else keep++; }
      if (keep) { tot.kept++; tot.keptValue += v; continue; }
      tot.dropped++; tot.droppedValue += v;
      gone.forEach((g) => { const k = idx.get(prods[g.p].name + "\u0001" + g.kw.raw); if (k !== undefined) { table[k].rows++; table[k].value += v; } });
      const nd = cmpText(val(y, "productDesc", i)).slice(0, 160) || "(trống)";
      const a = dropped.get(nd) || { desc: nd, rows: 0, value: 0, why: gone.map((g) => `${prods[g.p].name}: từ khóa "${g.kw.raw}"`).join("; ") };
      a.rows++; a.value += v; dropped.set(nd, a);
    }
  }
  return { ready: true, active: true, sameProducts: same, totals: tot, table, dropped: [...dropped.values()].sort((a, b) => b.value - a.value || b.rows - a.rows).slice(0, 50), warnings: shortExclusionWarnings(def?.products) };
}
