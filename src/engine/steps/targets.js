/* ═══════════════════════════════════════════════════════════════
   SẢN PHẨM MỤC TIÊU — khai báo & so khớp văn bản dùng chung cho
     · bước 4  Nhận diện sản phẩm (từ khóa nhận diện ⇒ Q0)
     · bước 9  Lọc dữ liệu, quy tắc Q2 (từ khóa loại trừ riêng của từng sản phẩm)
   So khớp chỉ dùng khi so sánh, không sửa dữ liệu hiển thị:
     chuẩn hóa = chữ hoa, bỏ dấu, gộp khoảng trắng; tìm chuỗi con;
     từ khóa có từ 4 chữ/số trở xuống so theo ranh giới từ (vd URE không khớp PURE, UREA không khớp THIOUREA).
   ═══════════════════════════════════════════════════════════════ */
import { stripDiacritics } from "../text.js";

/** Chuẩn hóa văn bản để so khớp: chữ hoa, bỏ dấu, gộp khoảng trắng — giữ dấu câu. */
export function cmpText(s) {
  if (s === null || s === undefined) return "";
  return stripDiacritics(String(s)).toUpperCase().replace(/\s+/g, " ").trim();
}

/** Danh sách từ khóa: bỏ trống, bỏ trùng (sau chuẩn hóa). Nhận mảng chuỗi, mảng { keyword } hoặc chuỗi nhiều dòng. */
export function normalizeKeywordList(v) {
  const a = Array.isArray(v) ? v : typeof v === "string" ? v.split(/[\n;]+/) : [];
  const seen = new Set(), out = [];
  for (const x0 of a) {
    const x = x0 && typeof x0 === "object" ? x0.keyword ?? x0.text ?? "" : x0;
    const k = String(x ?? "").trim();
    if (!k || seen.has(cmpText(k))) continue;
    seen.add(cmpText(k)); out.push(k);
  }
  return out;
}

/** Danh sách sản phẩm mục tiêu hợp lệ: [{ name, include:[], exclude:[] }] — bỏ mục không có tên lẫn từ khóa nhận diện. */
export function normalizeTargets(products) {
  const out = [];
  for (const p of Array.isArray(products) ? products : []) {
    if (!p || typeof p !== "object") continue;
    const include = normalizeKeywordList(p.include), exclude = normalizeKeywordList(p.exclude);
    const name = String(p.name ?? "").trim() || include[0] || "";
    if (!name && !include.length) continue;
    out.push({ name: name || "Sản phẩm", include, exclude });
  }
  return out;
}

/** Khóa nhận diện của bộ sản phẩm (tên + từ khóa nhận diện): đổi khóa này ⇒ phải chạy lại từ bước 4; chỉ đổi từ khóa loại trừ ⇒ từ bước 9. */
export function targetsIdentityKey(products) {
  return JSON.stringify(normalizeTargets(products).map((p) => [p.name, p.include.map(cmpText)]));
}

const SHORT = 4; // từ khóa viết tắt ngắn (≤ 4 chữ/số, vd URE, UREA, NH4) so khớp theo ranh giới từ
const ALNUM = /[\p{L}\p{N}]/u;
const isAlnum = (c) => !!c && ALNUM.test(c);
export function compileKw(raw) {
  const n = cmpText(raw);
  if (!n) return null;
  return { raw: String(raw).trim(), n, word: n.replace(/[^\p{L}\p{N}]/gu, "").length <= SHORT };
}
export function hit(text, kw) {
  if (!kw.word) return text.includes(kw.n);
  for (let from = 0; ;) {
    const p = text.indexOf(kw.n, from);
    if (p < 0) return false;
    if (!isAlnum(text[p - 1]) && !isAlnum(text[p + kw.n.length])) return true;
    from = p + 1;
  }
}
export const firstHit = (text, list) => { for (const k of list) if (hit(text, k)) return k; return null; };

/** Bộ sản phẩm đã biên dịch: [{ name, inc:[kw], exc:[kw] }] — chỉ số trùng với thứ tự khai. */
export function compileProducts(products) {
  return normalizeTargets(products).map((p) => ({ name: p.name, inc: p.include.map(compileKw).filter(Boolean), exc: p.exclude.map(compileKw).filter(Boolean) }));
}

/**
 * Cảnh báo (không chặn): từ khóa loại trừ mà sau chuẩn hóa là MỘT từ đơn có từ 4 ký tự trở xuống —
 * sau khi bỏ dấu dễ trùng với từ khác (vd "khô" → KHO trùng "kho"). Nên dùng cụm từ (vd "dạng khô").
 */
export function shortExclusionWarnings(products) {
  const out = [];
  for (const p of normalizeTargets(products)) {
    for (const k of p.exclude) {
      const n = cmpText(k);
      if (n && !/\s/.test(n) && n.length <= 4) out.push({ product: p.name, keyword: k, normalized: n });
    }
  }
  return out;
}
