/* ═══════════════════════════════════════════════════════════════
   BƯỚC 4 — NHẬN DIỆN SẢN PHẨM (trước khâu làm sạch)
   Với từng sản phẩm mục tiêu: dòng khớp khi Mô tả hàng hóa chứa ít nhất một từ khóa nhận diện của sản phẩm đó.
   Không xét từ khóa loại trừ (việc của Q2 ở bước 9), không dùng mã HS.
   Mỗi dòng ghi: danh sách sản phẩm nhận diện được, kèm từ khóa khớp đầu tiên của từng sản phẩm.
   Không khớp sản phẩm nào (kể cả mô tả trống) ⇒ Q0 - Không nhận diện được sản phẩm.
   Chưa khai sản phẩm nào ⇒ bỏ qua: mọi dòng coi như đã nhận diện; Q0 và Q2 không áp dụng.
   Dòng Q0 vẫn được xử lý ở bước 5–8 (sheet Full đầy đủ); cột Giữ lại sau lọc / Lý do loại chốt ở bước 9.
   ═══════════════════════════════════════════════════════════════ */
import { parseNumberDetailed } from "../numbers.js";
import { cmpText, compileProducts, firstHit } from "./targets.js";

const val = (y, f, i) => (y.map[f] >= 0 ? y.rows[i][y.map[f]] : null);
const rawValue = (y, i) => { const v = parseNumberDetailed(val(y, "totalValue", i)).value; return v > 0 ? v : 0; };

/** Dòng bị Q0 (chỉ khi đã khai sản phẩm và bước 4 đã chạy). */
export function isQ0(y, i) { const ids = y.cols.__identify_ids; return !!ids && ids[i].length === 0; }
/** Chỉ số các sản phẩm nhận diện được của dòng (null = chưa khai sản phẩm ⇒ mọi dòng coi như đã nhận diện). */
export function identifiedOf(y, i) { const ids = y.cols.__identify_ids; return ids ? ids[i] : null; }

/** Quét mọi dòng: write = true ⇒ ghi cột kết quả (chạy bước); false ⇒ chỉ thống kê (xem trước khi soạn). */
function scan(engine, products, { write, progress = () => {} }) {
  const prods = compileProducts(products);
  const active = prods.length > 0;
  const out = {
    active,
    products: prods.map((p) => ({ name: p.name, include: p.inc.length, rows: 0, value: 0, only: 0, keywords: p.inc.map((k) => ({ keyword: k.raw, rows: 0, value: 0 })) })),
    years: {}, q0Top: [], q0Distinct: 0,
    totals: { rows: 0, value: 0, identified: 0, identifiedValue: 0, q0: 0, q0Value: 0, multi: 0 },
  };
  const q0 = new Map();
  const cache = new Map();
  const idOf = (desc) => {
    const k = desc === null || desc === undefined ? "" : String(desc);
    let r = cache.get(k);
    if (r === undefined) {
      const text = cmpText(k);
      const ids = [], kws = [];
      if (text) for (let p = 0; p < prods.length; p++) { const kw = firstHit(text, prods[p].inc); if (kw) { ids.push(p); kws.push(kw); } }
      r = { ids, kws, label: ids.map((p, j) => `${prods[p].name}: ${kws[j].raw}`).join("; "), norm: text };
      if (cache.size < 400000) cache.set(k, r);
    }
    return r;
  };
  engine.years.forEach((y, yi) => {
    const c = { rows: y.n, value: 0, identified: 0, identifiedValue: 0, q0: 0, q0Value: 0, multi: 0 };
    const LBL = write ? new Array(y.n).fill("") : null;
    const IDS = write && active ? new Array(y.n) : null;
    for (let i = 0; i < y.n; i++) {
      const v = rawValue(y, i);
      c.value += v;
      if (!active) { c.identified++; c.identifiedValue += v; continue; }
      const r = idOf(val(y, "productDesc", i));
      if (IDS) { IDS[i] = r.ids; LBL[i] = r.label; }
      if (!r.ids.length) {
        c.q0++; c.q0Value += v;
        const nd = r.norm.slice(0, 160) || "(trống)";
        const a = q0.get(nd) || { desc: nd, rows: 0, value: 0 };
        a.rows++; a.value += v; q0.set(nd, a);
        continue;
      }
      c.identified++; c.identifiedValue += v;
      if (r.ids.length > 1) c.multi++;
      r.ids.forEach((p, j) => {
        const P = out.products[p]; P.rows++; P.value += v; if (r.ids.length === 1) P.only++;
        const kk = P.keywords.find((x) => x.keyword === r.kws[j].raw); if (kk) { kk.rows++; kk.value += v; }
      });
      if ((i & 16383) === 0) progress((yi + i / y.n) / engine.years.length, `Năm ${y.year}`);
    }
    if (write) { y.cols.Product_Identified = LBL; y.cols.__identify_ids = IDS; }
    out.years[y.year] = c;
    for (const k of Object.keys(out.totals)) out.totals[k] += c[k];
  });
  out.q0Distinct = q0.size;
  out.q0Top = [...q0.values()].sort((a, b) => b.value - a.value || b.rows - a.rows).slice(0, 80);
  return out;
}

export function runIdentify(engine, progress) {
  const out = scan(engine, engine.settings.targetProducts, { write: true, progress });
  out.productNames = out.products.map((p) => p.name);
  return out;
}

/** Xem trước bộ sản phẩm đang soạn (không thay đổi kết quả đang có). */
export function previewIdentify(engine, def) {
  return scan(engine, def?.products, { write: false });
}
