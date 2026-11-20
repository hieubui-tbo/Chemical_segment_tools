/* ═══════════════════════════════════════════════════════════════
   BƯỚC 8 — LỌC DỮ LIỆU (Full → Clean)
   Mọi dòng khởi đầu "Giữ lại sau lọc" = Có. Áp dụng lần lượt Q1 → Q4; mỗi quy tắc chỉ xét dòng còn "Có"
   và dòng đã bị loại giữ nguyên lý do đầu tiên. Dòng thiếu dữ liệu để kiểm tra một quy tắc thì quy tắc đó giữ dòng.
     Q1 — Trống cả ba giá trị gốc: Đơn giá, Trị giá, Lượng đều trống (ô trống hoặc ≤ 0).
     Q2 — Không phải sản phẩm mục tiêu: mô tả hàng hóa không có từ khóa nhận diện của sản phẩm nào,
          hoặc có từ khóa loại trừ. Chỉ xét mô tả, không dùng mã HS. Mô tả trống = không khớp.
     Q3 — Đơn giá × Lượng không khớp Trị giá: đủ ba giá trị gốc và lệch > ngưỡng của năm (bước 7 — mặc định tự tính
          từ phân bố độ lệch của từng năm).
     Q4 — Trùng giữa các nguồn: giống hệt mọi cột gốc trừ cột Nguồn (chữ chuẩn hóa, số làm tròn 4 chữ số,
          cùng ngày). Trong mỗi nhóm, nguồn ưu tiên cao nhất (B) được giữ; nguồn khác (A) bị loại khi số dòng
          của A bằng số dòng của B, ngược lại chỉ đánh dấu nghi trùng.
   Dòng trùng lặp trong cùng nguồn (bước 3) chỉ giữ cờ, không bị loại ở bước nào.
   Kèm 4 cột cuối (final): Lượng theo tấn khi quy đổi được, đơn vị TNE, trị giá USD, đơn giá = trị giá ÷ lượng.
   ═══════════════════════════════════════════════════════════════ */
import { LABELS } from "../constants.js";
import { stripDiacritics } from "../text.js";
import { parseNumberDetailed } from "../numbers.js";
import { resolveCountry, COUNTRY_STATUS } from "../dict/countries.js";
import { VC } from "./prep.js";
import { US } from "./price.js";

/** Lý do loại (cột "Lý do loại") — mã quy tắc đứng đầu để lọc nhanh. */
export const Q = {
  Q1: "Q1 - Trống cả ba giá trị gốc",
  Q2: "Q2 - Không phải sản phẩm mục tiêu",
  Q3: "Q3 - Đơn giá × Lượng không khớp Trị giá",
  Q4: "Q4 - Trùng giữa các nguồn",
};
export const RULES = ["Q1", "Q2", "Q3", "Q4"];
export const ruleOf = (reason) => (reason ? String(reason).slice(0, 2) : "");
export const UNIT_FINAL_TON = "TNE";
export const SUSPECT_PREFIX = "Nghi trùng";

const val = (y, f, i) => (y.map[f] >= 0 ? y.rows[i][y.map[f]] : null);

/** Chuẩn hóa văn bản để so khớp: chữ hoa, bỏ dấu, gộp khoảng trắng — giữ dấu câu. */
export function cmpText(s) {
  if (s === null || s === undefined) return "";
  return stripDiacritics(String(s)).toUpperCase().replace(/\s+/g, " ").trim();
}

/* ─────────── Sản phẩm mục tiêu ─────────── */
const asList = (v) => {
  const a = Array.isArray(v) ? v : typeof v === "string" ? v.split(/[\n;]+/) : [];
  const seen = new Set(), out = [];
  for (const x of a) {
    const k = String(x ?? "").trim();
    if (!k || seen.has(cmpText(k))) continue;
    seen.add(cmpText(k)); out.push(k);
  }
  return out;
};

/** Danh sách sản phẩm mục tiêu hợp lệ: [{ name, include:[], exclude:[] }] — bỏ sản phẩm không có từ khóa nhận diện. */
export function normalizeTargets(products) {
  const out = [];
  for (const p of Array.isArray(products) ? products : []) {
    if (!p || typeof p !== "object") continue;
    const include = asList(p.include), exclude = asList(p.exclude);
    const name = String(p.name ?? "").trim() || include[0] || "";
    if (!name && !include.length) continue;
    out.push({ name: name || "Sản phẩm", include, exclude });
  }
  return out;
}
export const normalizeKeywordList = asList;

const SHORT = 4; // từ khóa viết tắt ngắn (≤ 4 chữ/số, vd DAP, UREA) so khớp theo ranh giới từ
const ALNUM = /[\p{L}\p{N}]/u;
const isAlnum = (c) => !!c && ALNUM.test(c);
function compileKw(raw) {
  const n = cmpText(raw);
  if (!n) return null;
  return { raw: String(raw).trim(), n, word: n.replace(/[^\p{L}\p{N}]/gu, "").length <= SHORT };
}
function hit(text, kw) {
  if (!kw.word) return text.includes(kw.n);
  for (let from = 0; ;) {
    const p = text.indexOf(kw.n, from);
    if (p < 0) return false;
    if (!isAlnum(text[p - 1]) && !isAlnum(text[p + kw.n.length])) return true;
    from = p + 1;
  }
}
const firstHit = (text, list) => { for (const k of list) if (hit(text, k)) return k; return null; };

/**
 * Bộ so khớp Q2. match(mô tả) → { ok, product (chỉ số), inc, exc, why }
 *   why: "inactive" (chưa khai sản phẩm/loại trừ) | "empty" (mô tả trống) | "noinclude" | "excluded"
 */
export function compileTargets(products, exclusions) {
  const prods = normalizeTargets(products).map((p) => ({ name: p.name, inc: p.include.map(compileKw).filter(Boolean), exc: p.exclude.map(compileKw).filter(Boolean) }));
  const glob = asList(exclusions).map(compileKw).filter(Boolean);
  const active = prods.length > 0 || glob.length > 0;
  return {
    active, prods, glob,
    match(desc) {
      if (!active) return { ok: true, product: -1, why: "inactive" };
      const text = cmpText(desc);
      if (!text) return prods.length ? { ok: false, product: -1, why: "empty" } : { ok: true, product: -1, why: "inactive" };
      const g = glob.length ? firstHit(text, glob) : null;
      if (!prods.length) return g ? { ok: false, product: -1, why: "excluded", exc: g } : { ok: true, product: -1, why: "inactive" };
      let excBy = null, incBy = null;
      for (let k = 0; k < prods.length; k++) {
        const p = prods[k];
        const inc = firstHit(text, p.inc);
        if (!inc) continue;
        incBy = incBy || inc;
        const exc = firstHit(text, p.exc) || g;
        if (exc) { excBy = excBy || exc; continue; }
        return { ok: true, product: k, inc };
      }
      return excBy ? { ok: false, product: -1, why: "excluded", exc: excBy, inc: incBy } : { ok: false, product: -1, why: "noinclude" };
    },
  };
}
export const Q2_WHY = { empty: "Mô tả trống", noinclude: "Không có từ khóa nhận diện", excluded: "Khớp từ khóa loại trừ" };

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
  const T = compileTargets(s.targetProducts, s.targetExclusions);
  const inv = sourceInventory(engine);
  const rank = new Map(inv.order.map((n, k) => [n, k]));
  const multi = T.prods.length >= 2;
  const out = {
    toleranceMode: V.mode || "auto", thresholds: Object.fromEntries(Object.entries(V.thresholds || {}).map(([yr, t]) => [yr, { threshold: t.threshold, how: t.how }])), multiProduct: multi,
    targets: { active: T.active, products: T.prods.map((p) => ({ name: p.name, include: p.inc.length, exclude: p.exc.length, rows: 0, value: 0 })), exclusions: T.glob.length },
    sources: inv.sources, sourceMapped: inv.mapped,
    years: {}, samples: { Q1: [], Q2: [], Q3: [], Q4: [], suspect: [] }, q4Pairs: [], q2Top: [], compare: [],
  };
  const pairAgg = new Map(), q2Agg = new Map();
  const ct = memoText();
  const mCache = new Map(); // kết quả Q2 theo mô tả (mô tả lặp lại nhiều)
  const matchDesc = (d) => { const k = d === null || d === undefined ? "" : String(d); let r = mCache.get(k); if (r === undefined) { r = T.match(k); if (mCache.size < 400000) mCache.set(k, r); } return r; };
  const SMAX = 40;
  const sample = (key, o) => { if (out.samples[key].length < SMAX) out.samples[key].push(o); };

  engine.years.forEach((y, yi) => {
    const UP = y.cols.UnitPrice_Clean, TV = y.cols.TotalValue_Clean, QC = y.cols.Quantity_Clean;
    const VCK = y.cols.Value_Check, VD = y.cols.Value_Check_Diff, DUP = y.cols.Duplicate_Flag, DC = y.cols.Date_Clean;
    const UST = y.cols.Unit_Status, USTD = y.cols.Unit_Std, QMT = y.cols.Quantity_MT;
    const FI = new Array(y.n).fill(LABELS.YES), ER = new Array(y.n).fill(""), XD = new Array(y.n).fill(""), TP = new Array(y.n).fill("");
    const c = { rows: y.n, value: 0, Q1: 0, Q2: 0, Q3: 0, Q4: 0, kept: 0, keptValue: 0, dropValue: { Q1: 0, Q2: 0, Q3: 0, Q4: 0 }, q4Groups: 0, suspect: 0, internalDup: 0 };
    const v = (i) => (TV[i] > 0 ? TV[i] : 0);
    const drop = (i, rule) => { FI[i] = LABELS.NO; ER[i] = Q[rule]; c[rule]++; c.dropValue[rule] += v(i); };
    const base = (i) => ({ year: y.year, row: y.rowNum[i], source: sourceOf(y, i), desc: val(y, "productDesc", i), unitPrice: val(y, "unitPrice", i), totalValue: val(y, "totalValue", i), quantity: val(y, "quantity", i), unit: val(y, "unit", i), value: v(i) });
    for (let i = 0; i < y.n; i++) {
      c.value += v(i);
      if (DUP?.[i]) c.internalDup++;
      // Q1 — trống cả ba giá trị gốc (cột *_Clean chỉ khác gốc khi bổ sung từ 2 giá trị có sẵn ⇒ cả ba trống ⇔ cả ba gốc trống)
      if (!(UP[i] > 0) && !(TV[i] > 0) && !(QC[i] > 0)) { drop(i, "Q1"); sample("Q1", base(i)); continue; }
      // Q2 — sản phẩm mục tiêu
      const m = matchDesc(val(y, "productDesc", i));
      if (!m.ok) {
        drop(i, "Q2");
        const why = Q2_WHY[m.why] + (m.exc ? `: ${m.exc.raw}` : "");
        sample("Q2", { ...base(i), why });
        const nd = ct(val(y, "productDesc", i)).slice(0, 160) || "(trống)";
        const a = q2Agg.get(nd) || { desc: nd, rows: 0, value: 0, why };
        a.rows++; a.value += v(i); q2Agg.set(nd, a);
        continue;
      }
      if (m.product >= 0) { TP[i] = T.prods[m.product].name; out.targets.products[m.product].rows++; out.targets.products[m.product].value += v(i); }
      // Q3 — đủ ba giá trị gốc và lệch vượt ngưỡng (dòng được bổ sung ở bước 5 không kiểm được ⇒ giữ)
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
      if ((i & 16383) === 0) progress((yi + 0.5 + 0.4 * (i / y.n)) / engine.years.length, `Năm ${y.year} — so trùng giữa các nguồn`);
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
          aRows.forEach((i) => { XD[i] = `${SUSPECT_PREFIX} với nguồn "${B}" (${aRows.length} dòng ≠ ${bRows.length} dòng) – chưa loại`; c.suspect++; pa.suspect++; pa.suspectValue += v(i); sample("suspect", { ...base(i), keep: B, m: aRows.length, k: bRows.length }); });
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
      if (FI[i] === LABELS.YES) { c.kept++; c.keptValue += v(i); }
    }
    y.cols.Final_Included = FI; y.cols.Exclusion_Reason = ER; y.cols.Cross_Source_Dup = XD;
    y.cols.Target_Product = TP;
    y.cols.Quantity_Final = QF; y.cols.Unit_Final = UF; y.cols.TotalValue_Final = TVF; y.cols.UnitPrice_Final = UPF;
    out.years[y.year] = c;
    progress((yi + 1) / engine.years.length, `Năm ${y.year}`);
  });
  out.q4Pairs = [...pairAgg.values()].sort((a, b) => b.dropped + b.suspect - (a.dropped + a.suspect));
  out.q2Top = [...q2Agg.values()].sort((a, b) => b.value - a.value || b.rows - a.rows).slice(0, 60);
  return out;
}

/** Sản phẩm mục tiêu của dòng (có cột riêng khi khai từ 2 sản phẩm trở lên). */
export function targetCol(y) { return y.cols.Target_Product || null; }

/* ─────────── Xem trước Q2 (trình soạn sản phẩm mục tiêu) ─────────── */
export function previewTargets(engine, def) {
  const T = compileTargets(def?.products, def?.exclusions);
  const prods = T.prods.map((p) => ({ name: p.name, rows: 0, value: 0, kw: p.inc.map((k) => ({ keyword: k.raw, rows: 0 })), exc: p.exc.map((k) => ({ keyword: k.raw, rows: 0 })) }));
  const glob = T.glob.map((k) => ({ keyword: k.raw, rows: 0 }));
  const tot = { rows: 0, value: 0, kept: 0, keptValue: 0, dropped: 0, droppedValue: 0, empty: 0, excluded: 0, noinclude: 0 };
  const unmatched = new Map(), excluded = new Map();
  for (const y of engine.years) {
    const TV = y.cols.TotalValue_Clean, di = y.map.productDesc;
    for (let i = 0; i < y.n; i++) {
      const tv = TV ? TV[i] : parseNumberDetailed(val(y, "totalValue", i)).value;
      const v = tv > 0 ? tv : 0;
      tot.rows++; tot.value += v;
      const desc = di >= 0 ? y.rows[i][di] : null;
      const m = T.match(desc);
      if (m.ok) {
        tot.kept++; tot.keptValue += v;
        if (m.product >= 0) {
          const p = prods[m.product]; p.rows++; p.value += v;
          const k = p.kw.find((x) => x.keyword === m.inc.raw); if (k) k.rows++;
        }
        continue;
      }
      tot.dropped++; tot.droppedValue += v; tot[m.why] = (tot[m.why] || 0) + 1;
      if (m.exc) {
        const gk = glob.find((x) => x.keyword === m.exc.raw); if (gk) gk.rows++;
        prods.forEach((p) => { const k = p.exc.find((x) => x.keyword === m.exc.raw); if (k) k.rows++; });
      }
      const nd = cmpText(desc).slice(0, 160) || "(trống)";
      const map = m.why === "excluded" ? excluded : unmatched;
      const a = map.get(nd) || { desc: nd, rows: 0, value: 0, why: Q2_WHY[m.why] + (m.exc ? `: ${m.exc.raw}` : "") };
      a.rows++; a.value += v; map.set(nd, a);
    }
  }
  const top = (mp) => [...mp.values()].sort((a, b) => b.value - a.value || b.rows - a.rows).slice(0, 50);
  return { active: T.active, totals: tot, products: prods, exclusions: glob, unmatched: top(unmatched), excluded: top(excluded), unmatchedDistinct: unmatched.size };
}
