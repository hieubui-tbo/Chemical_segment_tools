/* ═══════════════════════════════════════════════════════════════
   XUẤT FILE EXCEL
   - Báo cáo kiểm toán (tóm tắt + từ điển DN + nhật ký từng bước + từ điển cột + cấu hình)
   - Dữ liệu chi tiết từng năm: sheet Full (mọi dòng, cột "Giữ lại sau lọc" + "Lý do loại") và sheet Clean (dòng giữ lại)
   - File nghiên cứu Top DN (theo phạm vi) & danh sách DN cần nghiên cứu ngành (gộp nhiều năm)
   - File rà soát tên DN (điền "Tên chuẩn hóa (sửa)" rồi tải lại làm từ điển)
   - File mẫu: bộ từ khóa, Industry Master, từ điển DN
   - Tệp rà soát dữ liệu sau xử lý (bước 17): mỗi trường hợp một trang tính, cột đối chiếu + cột Quyết định
   ═══════════════════════════════════════════════════════════════ */
import * as XLSX from "xlsx";
import { COLUMN_DEFS, COLUMN_MAP, DETAIL_COMPUTED_ORDER, FULL_DROP, CLEAN_RAW_FIELDS, CLEAN_COMPUTED, headerLabel } from "../columns.js";
import { SCHEMA_FIELDS, STEPS, DEFAULT_SETTINGS, LABELS } from "../constants.js";
import { safeSheetName, safeFileName } from "../text.js";
import { scopeLabel } from "../steps/ranking.js";
import { yearLabel, periodLabel } from "../period.js";
import { normalizeProfile } from "../profile.js";
import { applyProfile, profileFromEngine } from "../profileApply.js";
import { REVIEW_CASES, REVIEW_TIERS, REVIEW_MODE, CROSS_CHECKS, REVIEW_STEPS, computeReview, reviewRowColumns, rowsOfCase } from "../review.js";
import { RULES as Q_RULES } from "../steps/filter.js";

const today = () => new Date().toISOString().slice(0, 10);
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const r2 = (v, d = 4) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : null);

function writeBook(wb) {
  return XLSX.write(wb, { type: "array", bookType: "xlsx", compression: true, bookSST: true });
}

/** aoa → sheet + bộ lọc + độ rộng cột. */
function sheetFrom(aoa, widths) {
  const ws = XLSX.utils.aoa_to_sheet(aoa, { cellDates: true });
  if (aoa.length > 1 && aoa[0].length) ws["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: aoa.length - 1, c: aoa[0].length - 1 } }) };
  ws["!cols"] = (widths || aoa[0].map((h) => Math.min(48, Math.max(10, String(h ?? "").length + 2)))).map((w) => ({ wch: w }));
  return ws;
}

function addSheet(wb, used, name, aoa, widths) {
  if (!aoa || aoa.length < 1) return;
  XLSX.utils.book_append_sheet(wb, sheetFrom(aoa, widths), safeSheetName(name, used));
}

function objRows(headers, rows) { return [headers.map((h) => h[1]), ...rows.map((r) => headers.map((h) => (typeof h[0] === "function" ? h[0](r) : r[h[0]])))]; }

/* ═════════ BÁO CÁO KIỂM TOÁN ═════════ */
export function buildAuditWorkbook(engine) {
  const wb = XLSX.utils.book_new();
  const used = new Set();
  const R = engine.results, S = engine.settings;
  const years = engine.years.map((y) => y.year);
  const YL = Object.fromEntries(engine.years.map((y) => [y.year, yearLabel(y)]));
  const partialYears = engine.years.filter((y) => y.coverage?.partial);

  // 00 — Hướng dẫn
  const sheetsInfo = [
    ["01_Tổng quan", "Các chỉ tiêu chính theo năm qua từng bước xử lý."],
    ["02_Chất lượng", "Thống kê ô hợp lệ/thiếu/0/âm/chữ cho các cột số; ô trống/giá trị thay thế cho cột chữ; dòng trùng lặp."],
    ["02b_Nhận diện sản phẩm", "Bước 4: số dòng và trị giá nhận diện được / bị Q0 theo năm; từ khóa nhận diện của từng sản phẩm; mô tả bị Q0 nhiều trị giá nhất."],
    ["03_Bổ sung-Đối chiếu", "Số dòng được bổ sung Đơn giá/Trị giá/Lượng; ngưỡng lệch từng năm (chỉ ước lượng trên dòng đã nhận diện) và phân bố độ lệch Đơn giá × Lượng so với Trị giá."],
    ["04_Quy đổi đơn vị", "Bảng đơn vị → hệ số quy đổi về tấn (nguồn hệ số, gợi ý); giá USD/tấn theo từng lựa chọn hệ số của đơn vị cần quyết định, cạnh mốc so sánh. Chỉ quy đổi đơn vị khối lượng cụ thể."],
    ["05_Từ điển doanh nghiệp mua", "Mỗi dòng = một nhóm doanh nghiệp mua sau chuẩn hóa: mã, tên, các biến thể, giá trị, độ tin cậy, cảnh báo rủi ro."],
    ["06_Từ điển doanh nghiệp bán", "Tương tự cho doanh nghiệp bán (nhà cung cấp)."],
    ["07_Biến thể tên (sửa)", "Mỗi dòng = một cách viết tên gốc. Điền cột \"Tên chuẩn hóa (sửa)\" rồi tải lại ở bước 5 để sửa gộp/tách."],
    ["08_Placeholder", "Các tên bị coi là không xác định (TO ORDER, NONE, ô trống…) và lý do."],
    ["09_Lọc Full-Clean", "Phễu Tổng → Q0 → Q1 → Q2 → Q3 → Q4 → Clean theo năm (dòng & trị giá); nghi trùng; Q2 theo sản phẩm × từ khóa loại trừ; giá tham chiếu & khoảng hợp lý theo sản phẩm; thứ tự ưu tiên nguồn, cặp nguồn trùng (Q4)."],
    ["10_Top DN", "Danh sách doanh nghiệp thuộc Top theo từng năm & phạm vi."],
    ["11_Ngành", "Kết quả gán ngành; doanh nghiệp thuộc Top chưa có ngành; xung đột trong Industry Master."],
    ["12_Từ khóa", "Số dòng khớp từng từ khóa; từ khóa không khớp dòng nào; mô tả chưa phân loại nhiều nhất."],
    ["13_Phân loại", "Phân bố phân khúc cuối cùng theo năm."],
    ["14_IQR", "Tứ phân vị, ngưỡng và số giá trị ngoại lai theo Năm × (Sản phẩm) × Phân khúc — chỉ dòng Clean."],
    ["15_Chỉ số phân khúc", "Trên dòng Clean: số dòng, trị giá, lượng (tấn), giá bình quân, trung vị — dòng có cờ không dùng tính giá."],
    ["16_Tổng hợp nhiều năm", "Bảng chéo Phân khúc × Năm (dòng Clean)."],
    ["17_Từ điển cột", "Ý nghĩa & cách tính mọi cột trong tệp dữ liệu chi tiết."],
    ["18_Cấu hình", "Toàn bộ tham số đã dùng + ánh xạ cột từng năm (để tái lập kết quả)."],
  ];
  addSheet(wb, used, "00_Hướng dẫn", [
    ["BÁO CÁO KIỂM TOÁN XỬ LÝ DỮ LIỆU — ChemSeg Analyst · The Blue Ocean"],
    ["Dự án", S.projectName], ["Hồ sơ sản phẩm", engine.profile ? `${engine.profile.name}${engine.profile.updatedAt ? " (cập nhật " + engine.profile.updatedAt + ")" : ""}` : "(không dùng hồ sơ)"],
    ["Ngày xuất", today()], ["Giai đoạn dữ liệu", periodLabel(engine.years)], ["Các năm", years.map((yr) => YL[yr]).join(", ")],
    ...(partialYears.length ? [["Lưu ý", `Năm chưa đủ 12 tháng: ${partialYears.map((y) => YL[y.year]).join(", ")} — không so sánh trực tiếp tổng lượng/trị giá với năm đủ; giá bình quân vẫn so sánh được.`]] : []),
    ["Tổng số dòng", engine.years.reduce((a, y) => a + y.n, 0)],
    [],
    ["Sheet", "Nội dung"],
    ...sheetsInfo,
  ], [26, 110]);

  // 01 — Tổng quan
  const ov = [["Chỉ tiêu", ...years.map((yr) => YL[yr])]];
  const row = (label, fn) => ov.push([label, ...years.map((yr) => { try { return fn(yr); } catch { return null; } })]);
  row("Tổng số dòng", (yr) => engine.years.find((y) => y.year === yr).n);
  row("Kỳ dữ liệu (theo cột Ngày)", (yr) => { const c = engine.years.find((y) => y.year === yr).coverage; return c ? `${c.from} → ${c.to}` : "—"; });
  row("Số tháng có dữ liệu", (yr) => engine.years.find((y) => y.year === yr).coverage?.monthsWithData ?? null);
  row("Dòng trùng lặp hoàn toàn", (yr) => R.quality?.years[yr]?.duplicates);
  row("Dòng đủ dữ liệu cốt lõi (%)", (yr) => r2(R.quality?.years[yr]?.coreCompletePct * 100, 1));
  row("Dòng được bổ sung số liệu", (yr) => R.backfill?.years[yr]?.backfilled);
  row("Dòng quy đổi được về tấn", (yr) => R.units?.years[yr]?.converted);
  row("Dòng có đơn giá USD/tấn", (yr) => R.units?.years[yr]?.priced);
  row("Dòng lệch giá trị vượt ngưỡng", (yr) => R.validate?.years[yr]?.bad);
  row("Lọc — Q0 Không nhận diện được sản phẩm (bước 4)", (yr) => R.filter?.years[yr]?.Q0);
  row("Lọc — Q1 Trống cả ba giá trị gốc", (yr) => R.filter?.years[yr]?.Q1);
  row("Lọc — Q2 Ngoài phạm vi nghiên cứu", (yr) => R.filter?.years[yr]?.Q2);
  row("Lọc — Q3 Đơn giá × Lượng không khớp Trị giá", (yr) => R.filter?.years[yr]?.Q3);
  row("Lọc — Q4 Trùng giữa các nguồn", (yr) => R.filter?.years[yr]?.Q4);
  row("Dòng Clean (giữ lại sau lọc)", (yr) => R.filter?.years[yr]?.kept);
  row("Trị giá Clean (USD)", (yr) => r2(R.filter?.years[yr]?.keptValue, 0));
  row("Dòng nghi trùng giữa các nguồn (giữ lại)", (yr) => R.filter?.years[yr]?.suspect);
  row("Dòng Clean có cờ giá/tấn phi lý (nghi sai đơn vị)", (yr) => R.filter?.years[yr]?.insane);
  row("Doanh nghiệp mua thuộc Top (toàn cầu)", (yr) => R.ranking?.years[yr]?.scopes.P_ALL?.topCount);
  row("Doanh nghiệp mua thuộc Top (Việt Nam)", (yr) => R.ranking?.years[yr]?.scopes.P_VN?.topCount);
  row("Doanh nghiệp bán thuộc Top (toàn cầu)", (yr) => R.ranking?.years[yr]?.scopes.S_ALL?.topCount);
  row("Tỷ trọng giá trị doanh nghiệp không xác định (%)", (yr) => r2(R.ranking?.years[yr]?.scopes.P_ALL?.placeholderShare * 100, 2));
  row("Dòng phân loại theo từ khóa", (yr) => R.classify?.years[yr]?.keyword);
  row("Dòng phân loại theo ngành (dự phòng)", (yr) => R.classify?.years[yr]?.industry);
  row("Dòng chưa phân loại", (yr) => R.classify?.years[yr]?.unclassified);
  row("Dòng Clean có cờ (ngoại lai IQR / giá phi lý)", (yr) => R.metrics?.years[yr]?.total.flaggedRows);
  row("Dòng dùng tính giá", (yr) => R.metrics?.years[yr]?.total.price.count);
  row("Giá bình quân (USD/tấn)", (yr) => r2(R.metrics?.years[yr]?.total.price.avgPrice, 2));
  row("Tổng lượng Clean (tấn)", (yr) => r2(R.metrics?.years[yr]?.total.qty, 2));
  row("Tổng trị giá Clean (USD)", (yr) => r2(R.metrics?.years[yr]?.total.value, 0));
  addSheet(wb, used, "01_Tổng quan", ov, [44, ...years.map(() => 16)]);

  // 02 — Chất lượng
  if (R.quality) {
    const q = [["Năm", "Trường", "Hợp lệ (>0)", "Bằng 0", "Âm", "Chữ", "Không hợp lệ", "Trống", "Đọc từ chuỗi có định dạng"]];
    years.forEach((yr) => Object.entries(R.quality.years[yr].num).forEach(([f, v]) => q.push([yr, R.quality.fieldLabels[f], v.valid, v.zero, v.negative, v.text, v.invalid, v.blank, v.fromText])));
    q.push([]); q.push(["Năm", "Trường", "Có dữ liệu", "Trống", "Placeholder / không xác định"]);
    years.forEach((yr) => Object.entries(R.quality.years[yr].text).forEach(([f, v]) => q.push([yr, R.quality.fieldLabels[f], v.filled, v.blank, v.placeholder])));
    q.push([]); q.push(["Năm", "Dòng trùng lặp", "Dòng đủ dữ liệu cốt lõi", "Ngày đọc được", "Ngày không đọc được", "Ngày khác năm của trang tính"]);
    years.forEach((yr) => { const v = R.quality.years[yr]; q.push([yr, v.duplicates, v.coreComplete, v.date?.parsed ?? null, v.date?.unparsed ?? null, v.date?.yearMismatch ?? null]); });
    q.push([]); q.push(["Quốc gia không nhận diện được", "Cột", "Số dòng"]);
    R.quality.countriesUnmapped.forEach((c) => q.push([c.value, c.field, c.count]));
    addSheet(wb, used, "02_Chất lượng", q, [14, 28, 14, 12, 10, 10, 14, 10, 18]);
  }

  // 02b — Nhận diện sản phẩm (bước 4)
  if (R.identify) {
    const I = R.identify;
    const d = [["Nhận diện sản phẩm (bước 4) — mô tả hàng hóa chứa ít nhất một từ khóa nhận diện của sản phẩm; không xét từ khóa loại trừ, không dùng mã HS. Không khớp sản phẩm nào (kể cả mô tả trống) ⇒ Q0. Trị giá: trị giá gốc (trước bổ sung)."]];
    if (!I.active) d.push(["(chưa khai sản phẩm mục tiêu — mọi dòng coi như đã nhận diện; Q0 và Q2 không áp dụng)"]);
    d.push([]); d.push(["Năm", "Tổng dòng", "Trị giá (USD)", "Dòng nhận diện được", "Trị giá nhận diện (USD)", "Dòng Q0", "Trị giá Q0 (USD)", "Dòng thuộc từ 2 sản phẩm"]);
    years.forEach((yr) => { const v = I.years[yr]; if (v) d.push([YL[yr], v.rows, r2(v.value, 0), v.identified, r2(v.identifiedValue, 0), v.q0, r2(v.q0Value, 0), v.multi]); });
    if (I.active) {
      d.push([]); d.push(["Sản phẩm mục tiêu", "Dòng nhận diện", "Trị giá (USD)", "Từ khóa nhận diện (số dòng có từ khóa này là từ khóa khớp đầu tiên)"]);
      I.products.forEach((p) => d.push([p.name, p.rows, r2(p.value, 0), p.keywords.map((k) => `${k.keyword} (${k.rows})`).join("; ")]));
      if (I.q0Top.length) { d.push([]); d.push(["Mô tả bị Q0 (chuẩn hóa, nhiều trị giá nhất)", "Số dòng", "Trị giá (USD)"]); I.q0Top.forEach((x) => d.push([x.desc, x.rows, r2(x.value, 0)])); }
    }
    addSheet(wb, used, "02b_Nhận diện sản phẩm", d, [60, 14, 18, 18, 20, 12, 16, 16]);
  }

  // 03 — Bổ sung & đối chiếu
  if (R.backfill) {
    const b = [["Năm", "Đủ 3 trường", "Bổ sung Đơn giá", "Bổ sung Trị giá", "Bổ sung Lượng", "Thiếu ≥ 2 trường (không bổ sung được)"]];
    years.forEach((yr) => { const v = R.backfill.years[yr]; b.push([yr, v.complete, v.unitPrice, v.totalValue, v.quantity, v.notPossible]); });
    if (R.validate) {
      const V = R.validate, pc = (x) => (typeof x === "number" && Number.isFinite(x) ? r2(x * 100, 3) : null);
      b.push([]); b.push([V.mode === "manual" ? `Đối chiếu giá trị — ngưỡng cố định ${pc(V.fixed)}% cho mọi năm` : "Đối chiếu giá trị — ngưỡng tự động theo phân bố độ lệch của từng năm, CHỈ ước lượng trên các dòng đã nhận diện được sản phẩm (bước 4; không gồm dòng Q0, dòng bổ sung). Cột Đối chiếu giá trị vẫn tính cho mọi dòng."]);
      b.push(["Năm", "Dòng dùng ước lượng (đã nhận diện)", "Dòng Q0 đủ số (không dùng)", "Khớp tuyệt đối", "Có lệch (< 50%)", "Lệch ≥ 50%", "Trung vị lệch (%)", "Q1 (%)", "Q3 (%)", "Rào IQR Q3 + 1,5×IQR (%)", "Khoảng trống từ (%)", "đến (%)", "Ngưỡng áp dụng (%)", "Cách xác định", "Hợp lệ", "Lệch vượt ngưỡng", "Thiếu dữ liệu", "Đã bổ sung"]);
      years.forEach((yr) => { const v = V.years[yr], t = V.thresholds?.[yr] || {}; b.push([yr, t.n ?? null, v.q0Checked ?? 0, t.nZero ?? null, t.nPos ?? null, t.nGross ?? null, pc(t.median), pc(t.q1), pc(t.q3), pc(t.fence), pc(t.gapLo), pc(t.gapHi), pc(t.threshold), t.how || "", v.ok, v.bad, v.missing, v.backfilled]); });
      if (V.mode !== "manual") b.push(["Cách tính: (1) bỏ dòng lệch ≥ 50% (chắc chắn sai tiền tệ/đơn vị) khỏi phép đo; (2) mức lệch thông thường = Q1, trung vị, Q3 của các dòng có lệch; rào IQR = Q3 + 1,5 × IQR; (3) dời ngưỡng lên khoảng trống tự nhiên đầu tiên (hai dòng liền nhau cách ≥ 15%), đặt ngay trên cụm lệch thông thường; (4) giữ trong 1% – 50%. Năm có dưới 20 dòng có lệch dùng ngưỡng tính chung mọi năm."]);
      b.push([]); b.push(["Phân bố độ lệch (số dòng, chỉ dòng đã nhận diện)", ...years]);
      const lbl = ["Khớp tuyệt đối (0)", "≤ 0,1%", "0,1–0,5%", "0,5–1%", "1–2%", "2–3%", "3–5%", "5–10%", "10–20%", "20–30%", "30–50%", "50–100%", "100–1.000%", "> 1.000%"];
      lbl.forEach((l, k) => b.push([l, ...years.map((yr) => V.years[yr].hist?.[k] ?? null)]));
      b.push([]); b.push(["Mẫu dòng lệch lớn nhất", "", "", "", "", "", "", ""]);
      b.push(["Năm", "Dòng Excel", "Đơn giá", "Lượng", "Trị giá", "Đơn giá × Lượng", "Tỷ lệ lệch", "Đơn vị", "Mô tả"]);
      R.validate.samples.forEach((s) => b.push([s.year, s.row, s.unitPrice, s.quantity, s.totalValue, r2(s.calc, 2), r2(s.diff, 4), s.unit, String(s.desc ?? "").slice(0, 200)]));
    }
    addSheet(wb, used, "03_Bổ sung-Đối chiếu", b, [10, 12, 14, 14, 14, 18, 12, 10, 80]);
  }

  // 04 — Đơn vị
  if (R.units) {
    const u = [["Đơn vị (chuẩn hóa)", "Ví dụ gốc", "Loại", "Diễn giải", "Số dòng", "Dòng có trị giá & lượng", "Trị giá (USD)", "Hệ số từ điển", "Hệ số áp dụng", "Nguồn hệ số", "Gợi ý hệ số (chưa áp dụng)", "Giá ngụ ý theo gợi ý (USD/tấn)"]];
    R.units.units.forEach((t) => u.push([t.unit, t.examples, t.kind, t.label, t.rows, t.rowsPriced, r2(t.value, 0), t.dictFactor, t.appliedFactor, t.source, t.suggestion?.factor ?? null, r2(t.suggestion?.impliedPrice, 0)]));
    u.push([]); u.push(["Giá tham chiếu và cờ giá/tấn phi lý: tính ở bước 9, trên dữ liệu Clean, riêng từng sản phẩm — xem trang 09_Lọc Full-Clean."]);
    u.push([]); u.push(["Mốc so sánh (chỉ để hiển thị): trung vị có trọng số trị giá của giá USD/tấn — dòng cùng sản phẩm, đã nhận diện, đơn vị khối lượng rõ ràng (hệ số từ điển), gộp mọi năm", "Số dòng", "Mốc (USD/tấn)"]);
    (R.units.benchmarks || []).forEach((b) => u.push([b.name, b.rows, r2(b.price, 2)]));
    const ch = R.units.factorChoices || [];
    const dec = R.units.units.filter((t) => t.decide && t.priceCheck?.length);
    if (dec.length) {
      u.push([]); u.push(["Đơn vị cần quyết định — giá USD/tấn theo từng lựa chọn hệ số", "Sản phẩm", "Số dòng", "Mốc so sánh (USD/tấn)", ...ch.map((c) => c.label), "Lựa chọn gần mốc nhất"]);
      dec.forEach((t) => t.priceCheck.forEach((c) => u.push([t.unit, c.product, c.rows, r2(c.benchmark, 2), ...ch.map((x) => r2(c.options.find((o) => o.f === x.f)?.price, 2)), c.closest ?? null])));
    }
    addSheet(wb, used, "04_Quy đổi đơn vị", u, [20, 24, 20, 30, 10, 14, 16, 12, 12, 12, 14, 18]);
  }

  // 05–08 — DN
  const ents = (type) => engine.entities[type]?.entities || [];
  const entSheet = (type) => {
    const a = [["Mã nhóm doanh nghiệp", "Tên chuẩn hóa", "Quốc gia (chính)", "Châu lục", "Đông Nam Á", "Các quốc gia xuất hiện", "Số biến thể tên", "Biến thể tên (tối đa 10)", "Số dòng", "Tổng trị giá (USD, mọi năm)", "Độ tin cậy", "Cách gộp", "Trạng thái rà soát", "Cờ rủi ro"]];
    ents(type).slice().sort((x, y) => x.id.localeCompare(y.id)).forEach((e) => a.push([e.id, e.name, e.countryName, e.continent, e.isSEA ? LABELS.YES : LABELS.NO, e.countriesAll.slice(0, 8).join(", "), e.nVariants, e.variants.slice(0, 10).map((v) => v.raw).join(" | "), e.rows, r2(e.value, 0), e.confidence, e.methods.join("; "), e.review, e.flags.join("; ")]));
    return a;
  };
  if (engine.entities.Purchaser) {
    addSheet(wb, used, "05_Từ điển doanh nghiệp mua", entSheet("Purchaser"), [10, 44, 16, 14, 10, 26, 10, 90, 10, 18, 12, 40, 22, 40]);
    addSheet(wb, used, "06_Từ điển doanh nghiệp bán", entSheet("Supplier"), [10, 44, 16, 14, 10, 26, 10, 90, 10, 18, 12, 40, 22, 40]);
    addSheet(wb, used, "07_Biến thể tên (sửa)", variantRows(engine), [10, 10, 44, 50, 16, 10, 16, 12, 22, 36, 40]);
    const ph = [["Loại", "Tên gốc", "Số dòng", "Trị giá (USD)", "Lý do"]];
    ["Purchaser", "Supplier"].forEach((t) => engine.entities[t].placeholder.list.slice(0, 3000).forEach((p) => ph.push([t === "Purchaser" ? "Doanh nghiệp mua" : "Doanh nghiệp bán", p.raw, p.count, r2(p.value, 0), p.reason])));
    addSheet(wb, used, "08_Placeholder", ph, [10, 50, 10, 16, 40]);
  }
  // 09 — Lọc Full → Clean
  if (R.filter) {
    const F = R.filter;
    const a = [[`Lọc Full → Clean: Q0 (bước 4) → Q1 → Q2 → Q3 → Q4 (bước 9); ${F.toleranceMode === "manual" ? "ngưỡng Q3 cố định" : "ngưỡng Q3 theo từng năm"}: ${years.map((yr) => `${YL[yr]} ${F.thresholds?.[yr] ? String(r2(F.thresholds[yr].threshold * 100, 2)).replace(".", ",") + "%" : "—"}`).join(" · ")}`]];
    a.push([]); a.push(["Phễu theo năm — số dòng", "Tổng", "Q0 - Không nhận diện được sản phẩm", "Q1 - Trống cả ba giá trị gốc", "Q2 - Ngoài phạm vi nghiên cứu", "Q3 - Đơn giá × Lượng không khớp Trị giá", "Q4 - Trùng giữa các nguồn", "Clean", "Nghi trùng (giữ lại)", "Trùng lặp cùng nguồn (giữ, chỉ gắn cờ)", "Giá/tấn phi lý (giữ, chỉ gắn cờ)"]);
    years.forEach((yr) => { const v = F.years[yr]; if (!v) return; a.push([YL[yr], v.rows, v.Q0 ?? 0, v.Q1, v.Q2, v.Q3, v.Q4, v.kept, v.suspect, v.internalDup, v.insane ?? 0]); });
    a.push([]); a.push(["Phễu theo năm — trị giá (USD, trị giá sạch)", "Tổng", "Q0", "Q1", "Q2", "Q3", "Q4", "Clean", "Nghi trùng (giữ lại)", "", "Giá/tấn phi lý"]);
    years.forEach((yr) => { const v = F.years[yr]; if (!v) return; a.push([YL[yr], r2(v.value, 0), ...Q_RULES.map((k) => r2(v.dropValue[k] || 0, 0)), r2(v.keptValue, 0), r2(v.suspectValue ?? 0, 0), "", r2(v.insaneValue ?? 0, 0)]); });
    a.push([]); a.push(["Q2 — sản phẩm mục tiêu", "Từ khóa loại trừ", "Dòng bị loại (Q2)", "Trị giá bị loại (USD)"]);
    if (!F.targets.active) a.push(["(chưa khai sản phẩm mục tiêu — Q0 và Q2 không áp dụng)"]);
    else if (!F.q2Table.length) a.push(["(chưa khai từ khóa loại trừ nào)"]);
    F.q2Table.forEach((x) => a.push([x.product, x.keyword, x.rows, r2(x.value, 0)]));
    a.push(["Ghi chú: Q2 không dùng mã HS — dòng bị loại khi mô tả có từ khóa loại trừ của mọi sản phẩm dòng đã nhận diện ở bước 4. Dòng loại theo Q2 được tính cho từ khóa khớp đầu tiên của từng sản phẩm."]);
    a.push([]); a.push(["Sản phẩm mục tiêu", "Dòng Clean", "Trị giá Clean (USD)", "Từ khóa nhận diện (bước 4)", "Từ khóa loại trừ (bước 9)"]);
    const tp = S.targetProducts || [];
    F.targets.products.forEach((p, k) => a.push([p.name, p.rows, r2(p.value, 0), (tp[k]?.include || []).join("; "), (tp[k]?.exclude || []).join("; ")]));
    const P = F.price;
    if (P) {
      a.push([]); a.push([`Giá tham chiếu & cờ giá/tấn phi lý (trên Clean, sau Q1–Q4) — khoảng hợp lý = giá tham chiếu ÷ k đến × k, k = ${P.factor}${P.enabled ? "" : " — ĐANG TẮT gắn cờ"}`]);
      a.push(["Sản phẩm", "Dòng đủ điều kiện", "Giá tham chiếu (USD/tấn)", "Cận dưới (USD/tấn)", "Cận trên (USD/tấn)", "Dòng gắn cờ", "Thấp phi lý", "Cao phi lý", "Trị giá gắn cờ (USD)", "Lượng gắn cờ (tấn)", "Ghi chú"]);
      P.products.forEach((x) => a.push([x.name, x.eligible, r2(x.ref, 2), r2(x.lo, 4), r2(x.hi, 2), x.flagged, x.flaggedLow, x.flaggedHigh, r2(x.flaggedValue, 0), r2(x.flaggedQty, 3), x.ref ? "" : `không đủ dữ liệu (< ${P.minRows} dòng) — không tính, không gắn cờ`]));
      a.push([`Dòng đủ điều kiện: thuộc Clean; Sản phẩm mục tiêu chỉ gồm đúng sản phẩm đó${P.pooled ? " (chưa khai sản phẩm: một nhóm chung)" : ""}; Unit (final) = TNE; trị giá & lượng (final) > 0; không có giá trị bổ sung ở bước 6. Giá tham chiếu = trung vị có trọng số trị giá của Unit Price (final), gộp mọi năm. Cờ: mọi dòng Clean TNE ngoài khoảng (kể cả dòng bổ sung); dòng nhiều sản phẩm chỉ bị gắn cờ khi ngoài khoảng của mọi sản phẩm có giá tham chiếu. Dòng gắn cờ vẫn ở Clean, vẫn cộng trị giá và lượng, không dùng tính giá.`]);
    }
    a.push([]); a.push(["Thứ tự ưu tiên nguồn (Q4)", "Số dòng", "Nhóm mặc định", "Do người dùng đặt"]);
    F.sources.forEach((x) => a.push([`${x.rank}. ${x.name}`, x.rows, x.tierLabel, x.custom ? LABELS.YES : ""]));
    if (!F.sourceMapped) a.push(["(chưa ánh xạ cột Nguồn dữ liệu — dùng tên tệp làm nguồn)"]);
    a.push([]); a.push(["Cột so trùng (Q4)", F.compare.join(" · ")]);
    a.push([]); a.push(["Nguồn bị so (A) → nguồn ưu tiên (B)", "Dòng bị loại (Q4)", "Trị giá bị loại (USD)", "Nghi trùng – giữ lại", "Trị giá nghi trùng (USD)"]);
    F.q4Pairs.forEach((x) => a.push([`${x.a} → ${x.b}`, x.dropped, r2(x.droppedValue, 0), x.suspect, r2(x.suspectValue, 0)]));
    if (F.q2Top.length) { a.push([]); a.push(["Mô tả bị loại theo Q2 (nhiều trị giá nhất)", "Số dòng", "Trị giá (USD)", "Ghi chú phạm vi"]); F.q2Top.forEach((x) => a.push([x.desc, x.rows, r2(x.value, 0), x.why])); }
    addSheet(wb, used, "09_Lọc Full-Clean", a, [50, 16, 22, 22, 22, 22, 18, 14, 18, 18, 22]);
  }

  // 10 — Top
  if (engine.rankings) {
    const metricLbl = engine.results.ranking?.metric === "volume" ? "Khối lượng (tấn)" : "Trị giá (USD)";
    const a = [["Năm / Giai đoạn", "Phạm vi", "Hạng", "Mã nhóm doanh nghiệp", "Tên chuẩn hóa", "Quốc gia", metricLbl, "Tỷ trọng", "Tỷ trọng lũy kế", "Số dòng"]];
    const pushTop = (lbl, scopes) => Object.values(scopes).forEach((sc) => {
      const E = ents(sc.group);
      sc.list.filter((r) => r.top).forEach((r) => a.push([lbl, sc.label, r.rank, E[r.e].id, E[r.e].name, r.country, r2(r.value, 2), r2(r.share, 6), r2(r.cum, 6), r.rows]));
    });
    years.forEach((yr) => pushTop(YL[yr], engine.rankings.years[yr]));
    if (engine.rankings.period) pushTop(`Cả giai đoạn ${periodLabel(engine.years)}`, engine.rankings.period);
    addSheet(wb, used, "10_Top DN", a, [16, 36, 7, 10, 46, 16, 16, 10, 12, 8]);
  }

  // 11 — Ngành
  if (R.industry && !R.industry._skipped) {
    const a = [["Chỉ tiêu", "Giá trị"], ["Doanh nghiệp khớp ngành", R.industry.entitiesMatched], ["  khớp chính xác", R.industry.exact], ["  khớp gần đúng (tên lõi)", R.industry.loose], ["Dòng trong Industry Master", R.industry.masterEntries], ["Dòng master không dùng tới", R.industry.unusedEntries], ["Phạm vi gán", R.industry.scope === "top" ? "Chỉ dòng thuộc Top" : "Mọi dòng của doanh nghiệp"]];
    a.push([]); a.push(["Năm", "Dòng được gán ngành", "Tỷ trọng trị giá có ngành (%)"]);
    years.forEach((yr) => a.push([yr, R.industry.years[yr].rows, r2(R.industry.years[yr].valueShare * 100, 2)]));
    a.push([]); a.push(["Doanh nghiệp thuộc Top CHƯA có ngành", "", "", "", ""]); a.push(["Mã nhóm", "Tên chuẩn hóa", "Quốc gia", "Trị giá các năm thuộc Top (USD)", "Các năm thuộc Top"]);
    R.industry.topMissing.forEach((m) => a.push([m.id, m.name, m.country, r2(m.value, 0), m.years]));
    const cf = engine.refs.industry.conflicts;
    if (cf.length) { a.push([]); a.push(["Xung đột trong Industry Master (cùng doanh nghiệp, khác ngành)", "", "", "", ""]); a.push(["Tên", "Quốc gia", "Trước", "Sau (được dùng)", "File / Sheet"]); cf.forEach((c) => a.push([c.name, c.country, c.before, c.after, `${c.file} / ${c.sheet}`])); }
    addSheet(wb, used, "11_Ngành", a, [34, 46, 18, 22, 22]);
  }

  // 12–13 — Từ khóa & phân loại
  if (R.classify) {
    const a = [["Phân khúc", "Từ khóa", "Số dòng khớp"]];
    (R.classify.keywordStats || []).forEach((k) => a.push([k.segment, k.keyword, k.rows]));
    if (engine.refs.keywords?.conflicts?.length) { a.push([]); a.push(["Từ khóa trùng ở nhiều phân khúc", "Các phân khúc", ""]); engine.refs.keywords.conflicts.forEach((c) => a.push([c.keyword, c.segments, ""])); }
    a.push([]); a.push(["MÔ TẢ CHƯA PHÂN LOẠI (nhiều trị giá nhất) — gợi ý bổ sung từ khóa", "Số dòng", "Trị giá (USD)"]);
    R.classify.unclassifiedTop.forEach((u) => a.push([u.desc, u.rows, r2(u.value, 0)]));
    addSheet(wb, used, "12_Từ khóa", a, [90, 28, 14]);
    const c = [["Năm", "Phân khúc cuối cùng", "Số dòng", "Trị giá (USD)"]];
    years.forEach((yr) => R.classify.years[yr].segments.forEach((s) => c.push([yr, s.segment, s.rows, r2(s.value, 0)])));
    c.push([]); c.push(["Năm (dòng Clean)", "Theo từ khóa", "Theo ngành (dự phòng)", "Chưa phân loại", "Hòa – cần rà soát", "Từ khóa khác ngành"]);
    years.forEach((yr) => { const v = R.classify.years[yr]; c.push([yr, v.keyword, v.industry, v.unclassified, v.ties, v.mismatch]); });
    addSheet(wb, used, "13_Phân loại", c, [10, 36, 12, 16, 14, 16, 16]);
  }

  // 14 — IQR
  if (R.iqr) {
    const mp = !!R.iqr.multiProduct;
    const a = [["Năm", ...(mp ? ["Sản phẩm mục tiêu"] : []), "Phân khúc", "Số giá (n)", "Q1", "Trung vị", "Q3", "IQR", "Ngưỡng dưới", "Ngưỡng trên", "Ngoại lai", "Thấp bất thường", "Cao bất thường", "Ghi chú"]];
    years.forEach((yr) => Object.entries(R.iqr.years[yr]).forEach(([key, v]) => a.push([yr, ...(mp ? [v.product] : []), v.segment ?? key, v.n, r2(v.q1, 2), r2(v.median, 2), r2(v.q3, 2), r2(v.iqr, 4), r2(v.lower, 2), r2(v.upper, 2), v.outliers, v.outLow, v.outHigh, v.note])));
    a.push([]); a.push([`Chỉ dòng Clean. Hệ số k = ${R.iqr.k}; tối thiểu ${R.iqr.minN} giá/nhóm; ${R.iqr.useLog ? "tính trên logarit của giá" : "tính trên giá gốc"}; tứ phân vị theo Excel QUARTILE.INC. Dòng ngoại lai vẫn ở Clean (gắn cờ).`]);
    addSheet(wb, used, "14_IQR", a, [8, ...(mp ? [24] : []), 30, 10, 12, 12, 12, 12, 14, 14, 10, 12, 12, 50]);
  }

  // 15–16 — Chỉ số
  if (R.metrics) {
    const M = R.metrics, mp = !!M.multiProduct;
    const a = [["Năm", ...(mp ? ["Sản phẩm mục tiêu"] : []), "Phân khúc", "Số dòng Clean", "Trị giá (USD)", "Dòng có lượng tấn", "Lượng (tấn)", "Tỷ trọng lượng", "Dòng có cờ", "  ngoại lai IQR", "  giá/tấn phi lý", "Lượng của dòng có cờ (tấn)", "Dòng tính giá", "Giá BQ (USD/tấn)", "Trung vị", "P25", "P75", "Thấp nhất", "Cao nhất", "Giá BQ nếu tính cả dòng có cờ"]];
    const push = (yr, r) => a.push([YL[yr], ...(mp ? [r.product] : []), r.segment, r.rows, r2(r.value, 2), r.tonRows, r2(r.qty, 3), r2(r.qtyShare, 4), r.flaggedRows, r.flagIqr, r.flagInsane, r2(r.flaggedQty, 3), r.price.count, r2(r.price.avgPrice, 2), r2(r.price.median, 2), r2(r.price.p25, 2), r2(r.price.p75, 2), r2(r.price.min, 2), r2(r.price.max, 2), r2(r.priceAll.avgPrice, 2)]);
    years.forEach((yr) => { const Y = M.years[yr]; Y.rows.forEach((r) => push(yr, r)); (Y.productTotals || []).forEach((r) => push(yr, r)); push(yr, Y.total); });
    a.push([]);
    a.push([M.includeFlagged ? "Giá tính trên MỌI dòng Clean có giá (kể cả dòng có cờ)." : "Giá tính trên dòng Clean có giá, KHÔNG gồm dòng có cờ (ngoại lai IQR, giá/tấn phi lý). Số dòng, trị giá, lượng gồm mọi dòng Clean."]);
    a.push(["Giá bình quân = Σ Trị giá / Σ Lượng (tấn) — bình quân gia quyền theo khối lượng. Lượng chỉ tính dòng quy đổi được về tấn (Unit (final) = TNE)."]);
    addSheet(wb, used, "15_Chỉ số phân khúc", a, [8, ...(mp ? [22] : []), 30, 12, 16, 12, 14, 10, 10, 10, 10, 14, 10, 14, 12, 12, 12, 12, 12, 16]);
    const p = [[mp ? "Sản phẩm › Phân khúc" : "Phân khúc", ...years.flatMap((yr) => [`${YL[yr]} – Lượng (tấn)`, `${YL[yr]} – Trị giá (USD)`, `${YL[yr]} – Giá BQ (USD/tấn)`])]];
    M.segments.forEach((sg) => p.push([sg.key, ...years.flatMap((yr) => { const v = M.pivot[sg.key][yr]; return v ? [r2(v.qty, 2), r2(v.value, 0), r2(v.avgPrice, 2)] : [null, null, null]; })]));
    if (partialYears.length) { p.push([]); p.push([`Lưu ý: ${partialYears.map((y) => YL[y.year]).join(", ")} chưa đủ 12 tháng — tổng lượng/trị giá không so sánh trực tiếp với năm đủ.`]); }
    addSheet(wb, used, "16_Tổng hợp nhiều năm", p, [36, ...years.flatMap(() => [18, 18, 18])]);
  }

  // 17 — Từ điển cột
  const cd = [["Cột (tiếng Việt)", "Cột (tiếng Anh / mã)", "Tạo ở bước", "Cách tính / ý nghĩa"]];
  COLUMN_DEFS.forEach((c) => cd.push([c.vi, c.en, stepLabel(c.step), c.desc]));
  addSheet(wb, used, "17_Từ điển cột", cd, [34, 30, 26, 120]);

  // 18 — Cấu hình
  const cf = [["Tham số", "Giá trị", "Mặc định"]];
  Object.keys(DEFAULT_SETTINGS).forEach((k) => cf.push([SETTING_LABELS[k] || k, fmtSetting(S[k]), fmtSetting(DEFAULT_SETTINGS[k])]));
  if (engine.profile) {
    cf.push([]); cf.push(["Hồ sơ sản phẩm", engine.profile.name]);
    cf.push(["Sản phẩm · Mã HS", [engine.profile.product, (engine.profile.hsCodes || []).join(", ")].filter(Boolean).join(" · ")]);
    if (engine.profile.intent) cf.push(["Ý đồ phân khúc", engine.profile.intent]);
    cf.push(["Nguồn hồ sơ", engine.profile.origin === "library" ? "Thư viện chung" : engine.profile.origin === "local" ? "Lưu trên máy người dùng" : engine.profile.origin === "new" ? "Hồ sơ mới (chưa lưu)" : "File"]);
  }
  if ((S.targetProducts || []).length) {
    cf.push([]); cf.push(["Sản phẩm mục tiêu", "Từ khóa nhận diện (bước 4)", "Từ khóa loại trừ (bước 9, Q2)"]);
    (S.targetProducts || []).forEach((tp) => cf.push([tp.name, tp.include.join("; "), tp.exclude.join("; ")]));
  }
  if (engine.refs.keywords) {
    cf.push([]); cf.push(["Bộ phân khúc", "Từ khóa", "Loại trừ riêng"]);
    engine.refs.keywords.segments.forEach((sg) => cf.push([sg.name, sg.include.join("; "), sg.exclude.join("; ")]));
  }
  cf.push([]); cf.push(["Ánh xạ cột", ...years]);
  SCHEMA_FIELDS.forEach((f) => cf.push([f.label, ...years.map((yr) => engine.schema.perYear[yr]?.[f.key] || "—")]));
  cf.push([]); cf.push(["Nguồn dữ liệu (tệp › trang tính)", "Năm", "Số dòng"]);
  engine.sources.filter((s) => s.include).forEach((s) => cf.push([`${s.file} › ${s.sheet}`, s.year, s.nRows]));
  cf.push([]); cf.push(["Tệp tham chiếu", "Loại", "Số dòng"]);
  if (engine.refs.keywords) cf.push([engine.refs.keywords.fileName, "Bộ từ khóa", engine.refs.keywords.segments.reduce((a, s) => a + s.include.length, 0)]);
  engine.refs.industry.files.forEach((f) => cf.push([f.name, "Industry Master", f.rows]));
  engine.refs.overrides.files.forEach((f) => cf.push([f.name, "Từ điển doanh nghiệp", f.rows]));
  addSheet(wb, used, "18_Cấu hình", cf, [44, 30, 30]);

  return { filename: `${safeFileName(S.projectName)}_ChemSeg_BaoCaoKiemToan_${today()}.xlsx`, buffer: writeBook(wb) };
}

const SETTING_LABELS = {
  projectName: "Tên dự án",
  supplierGroupByCountry: "Nhóm doanh nghiệp bán theo cả nước xuất xứ (bước 5)", fuzzyEnabled: "Gộp gần đúng ký tự (bước 5)", fuzzyThreshold: "Ngưỡng giống nhau tối thiểu (bước 5)",
  customPlaceholders: "Placeholder bổ sung (bước 5)", nameCase: "Kiểu chữ tên chuẩn hóa (bước 5)",
  unitFactors: "Hệ số đơn vị do người dùng nhập (bước 7)", priceSanityCheck: "Gắn cờ giá/tấn phi lý – nghi sai đơn vị (bước 9, trên Clean)",
  priceBandFactor: "Hệ số khoảng giá k: giá tham chiếu ÷ k đến × k (bước 9; 2–31)",
  valueToleranceMode: "Cách đặt ngưỡng lệch giá trị (bước 8: tự động theo phân bố / cố định)", valueTolerance: "Ngưỡng lệch cố định (bước 8; khi chọn cố định hoặc không đủ dữ liệu)",
  targetProducts: "Sản phẩm mục tiêu: từ khóa nhận diện (bước 4, Q0) & loại trừ riêng (bước 9, Q2)",
  sourcePriority: "Thứ tự ưu tiên nguồn do người dùng đặt (bước 9, Q4)", q4IgnoreColumns: "Cột gốc bỏ qua khi so trùng (bước 9, Q4)",
  topThreshold: "Ngưỡng Top (bước 10)", rankingMetric: "Tiêu chí xếp hạng (bước 10)", industryApplyScope: "Phạm vi gán ngành (bước 11)",
  keywordMatchMode: "Chế độ khớp từ khóa (bước 13)", keywordFields: "Trường dùng để khớp từ khóa (bước 13)", segmentBasis: "Cách xác định phân khúc (bước 13)",
  iqrMinN: "Số giá tối thiểu mỗi nhóm IQR (bước 14)", iqrMultiplier: "Hệ số k của IQR (bước 14)", iqrLog: "Tính IQR trên logarit của giá (bước 14)",
  priceStatsIncludeFlagged: "Tính giá trên cả dòng có cờ (bước 15)",
  headerLanguage: "Ngôn ngữ tiêu đề cột khi xuất", exportFullSheet: "Kèm trang tính Full trong tệp chi tiết", exportAllOriginalColumns: "Giữ mọi cột gốc trong tệp chi tiết",
};
function fmtSetting(v) { if (typeof v === "boolean") return v ? LABELS.YES : LABELS.NO; if (v && typeof v === "object") return JSON.stringify(v); return v; }
function stepLabel(id) { const s = STEPS.find((x) => x.id === id); return s ? `${s.no}. ${s.label}` : id; }

function variantRows(engine) {
  const a = [["Loại", "Mã nhóm doanh nghiệp", "Tên chuẩn hóa hiện tại", "Tên gốc (biến thể)", "Quốc gia", "Số dòng", "Trị giá (USD)", "Độ tin cậy", "Trạng thái rà soát", "Cờ rủi ro", "Tên chuẩn hóa (sửa)"]];
  for (const t of ["Purchaser", "Supplier"]) {
    const E = engine.entities[t]?.entities || [];
    E.slice().sort((x, y) => (x.review === y.review ? x.id.localeCompare(y.id) : x.review === LABELS.REVIEW.REVIEW ? -1 : 1)).forEach((e) => e.variants.forEach((v) => a.push([t === "Purchaser" ? "Doanh nghiệp mua" : "Doanh nghiệp bán", e.id, e.name, v.raw, e.countryName, v.count, r2(v.value, 0), e.confidence, e.review, e.flags.join("; "), null])));
  }
  return a;
}

export function buildEntityReviewWorkbook(engine) {
  const wb = XLSX.utils.book_new(); const used = new Set();
  addSheet(wb, used, "Biến thể tên doanh nghiệp", variantRows(engine), [10, 10, 44, 50, 16, 10, 16, 12, 22, 36, 40]);
  addSheet(wb, used, "Hướng dẫn", [
    ["CÁCH DÙNG FILE NÀY"],
    ["1. Lọc cột \"Trạng thái rà soát\" = \"Cần rà soát\" để xem các nhóm gộp gần đúng hoặc có cảnh báo rủi ro."],
    ["2. Nếu một biến thể bị gộp SAI: điền tên đúng vào cột \"Tên chuẩn hóa (sửa)\" (tên mới ⇒ tách thành doanh nghiệp riêng)."],
    ["3. Nếu hai nhóm khác nhau thực ra là một doanh nghiệp: điền CÙNG một tên vào \"Tên chuẩn hóa (sửa)\" cho các biến thể của cả hai nhóm."],
    ["4. Nếu tên thực chất là \"không xác định\" (đại lý, ngân hàng, TO ORDER…): điền #LOAI."],
    ["5. Lưu file, quay lại bước 5 → \"Tải từ điển doanh nghiệp\" → chạy lại bước 5. Chỉ các dòng có điền \"Tên chuẩn hóa (sửa)\" mới được dùng."],
    ["6. Có thể giữ tệp này để dùng lại cho các dự án/các lần cập nhật dữ liệu sau."],
  ], [140]);
  return { filename: `${safeFileName(engine.settings.projectName)}_RaSoat_TenDN_${today()}.xlsx`, buffer: writeBook(wb) };
}

/* ═════════ DỮ LIỆU CHI TIẾT TỪNG NĂM — SHEET FULL & CLEAN ═════════
   Full: mọi dòng; mọi cột gốc + cột tính toán (bỏ cột xếp hạng và Hệ số quy đổi) + 4 cột (final) ở cuối.
   Clean: dòng Giữ lại sau lọc = Có; cột rút gọn theo thiết kế (CLEAN_RAW_FIELDS + cột gốc chưa ánh xạ + CLEAN_COMPUTED). */
export function detailLayout(engine, y) {
  const S = engine.settings, lang = S.headerLanguage;
  const multi = !!engine.results.filter?.multiProduct;
  const mappedIdx = SCHEMA_FIELDS.map((f) => y.map[f.key]).filter((j) => j >= 0);
  const extraIdx = S.exportAllOriginalColumns ? y.headers.map((h, j) => j).filter((j) => !mappedIdx.includes(j)) : [];
  const has = (k) => k === "_Source_File" || k === "_Source_Sheet" || k === "_Source_Row" || !!y.cols[k];
  const scoped = !!engine.results.identify?.active; // đã khai sản phẩm ⇒ có cột Sản phẩm nhận diện (bước 4) và Ghi chú phạm vi (Q2)
  const fullComp = DETAIL_COMPUTED_ORDER.filter((k) => !FULL_DROP.has(k) && (k !== "Target_Product" || multi) && ((k !== "Product_Identified" && k !== "Scope_Note") || scoped) && has(k));
  const multiSrc = (y.srcNames?.length || 0) > 1;
  const cleanComp = CLEAN_COMPUTED.filter((k) => (k !== "Target_Product" || multi) && ((k !== "_Source_File" && k !== "_Source_Sheet") || multiSrc) && has(k));
  const cleanRaw = [...CLEAN_RAW_FIELDS.map((f) => ({ j: y.map[f], field: f })).filter((x) => x.j >= 0), ...extraIdx.map((j) => ({ j, field: null }))];
  return {
    full: { raw: [...mappedIdx, ...extraIdx].map((j) => ({ j, field: null })), comp: fullComp },
    clean: { raw: cleanRaw, comp: cleanComp },
    label: (k) => headerLabel(k, lang),
  };
}

export function buildDetailWorkbook(engine, year) {
  const y = engine.years.find((x) => x.year === year);
  if (!y) throw new Error("Không có năm " + year);
  const S = engine.settings;
  const L = detailLayout(engine, y);
  const cell = (k, i) => {
    if (k === "_Source_File") return y.srcNames[y.srcIdx[i]].file;
    if (k === "_Source_Sheet") return y.srcNames[y.srcIdx[i]].sheet;
    if (k === "_Source_Row") return y.rowNum[i];
    const v = y.cols[k][i];
    if (typeof v === "number") return Number.isFinite(v) ? v : null;
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    return v === "" ? null : v;
  };
  const hsDigits = (v) => { if (v === null || v === undefined || v === "") return null; const d = String(v).replace(/\D/g, ""); return d || null; };
  const build = (lay, filter) => {
    const header = [...lay.raw.map((x) => y.headers[x.j]), ...lay.comp.map(L.label)];
    const aoa = [header];
    for (let i = 0; i < y.n; i++) {
      if (filter && !filter(i)) continue;
      const r = y.rows[i];
      const out = new Array(header.length);
      for (let j = 0; j < lay.raw.length; j++) { const x = lay.raw[j]; out[j] = x.field === "hsCode" ? hsDigits(r[x.j]) : r[x.j]; }
      for (let j = 0; j < lay.comp.length; j++) out[lay.raw.length + j] = cell(lay.comp[j], i);
      aoa.push(out);
    }
    return aoa;
  };
  const wb = XLSX.utils.book_new(); const used = new Set();
  const widths = (aoa) => aoa[0].map((h) => Math.min(40, Math.max(10, String(h).length + 2)));
  const MAX = 1048000;
  const FI = y.cols.Final_Included;
  if (S.exportFullSheet !== false) { const full = build(L.full, null); splitAppend(wb, used, `${year}_Full`, full, widths(full), MAX); }
  const clean = build(L.clean, FI ? (i) => FI[i] === LABELS.YES : null);
  splitAppend(wb, used, `${year}_Clean`, clean, widths(clean), MAX);
  return { filename: `${safeFileName(S.projectName)}_ChemSeg_ChiTiet_${year}_${today()}.xlsx`, buffer: writeBook(wb) };
}
function splitAppend(wb, used, name, aoa, widths, max) {
  if (aoa.length - 1 <= max) { addSheet(wb, used, name, aoa, widths); return; }
  const h = aoa[0];
  for (let k = 1, part = 1; k < aoa.length; k += max, part++) addSheet(wb, used, `${name}_${part}`, [h, ...aoa.slice(k, k + max)], widths);
}

/* ═════════ FILE NGHIÊN CỨU TOP DN ═════════ */
const RESEARCH_KINDS = {
  P_ALL: { file: "Top_NhapKhau_ToanCau", match: (id) => id === "P_ALL" },
  P_VN: { file: "Top_NhapKhau_VietNam", match: (id) => id === "P_VN" },
  P_CONT: { file: "Top_NhapKhau_TheoChauLuc", match: (id) => id.startsWith("P_CONT:") },
  S_ALL: { file: "Top_XuatKhau_ToanCau", match: (id) => id === "S_ALL" },
  S_VN: { file: "Top_XuatKhau_VaoVietNam", match: (id) => id === "S_VN" },
  S_CONT: { file: "Top_XuatKhau_TheoChauLuc", match: (id) => id.startsWith("S_CONT:") },
};

export function buildResearchWorkbook(engine, kind) {
  const K = RESEARCH_KINDS[kind];
  if (!K || !engine.rankings) throw new Error("Chưa có kết quả xếp hạng.");
  const S = engine.settings, en = S.headerLanguage === "en";
  const isP = kind.startsWith("P");
  const E = engine.entities[isP ? "Purchaser" : "Supplier"].entities;
  const match = isP ? engine.industryMatch : null;
  const vol = engine.results.ranking?.metric === "volume";
  const H = en
    ? ["Year", "Scope", "Rank", "Entity_ID", isP ? "Purchaser_Standardize" : "Supplier_Standardize", "Raw_Name_Samples", isP ? "Purchasing Country" : "Country of Origin", "Continent", "Is_Southeast_Asia", vol ? "Company_Volume_MT" : "Company_Value_USD", "Scope_Total", "Share", "Cumulative_Share", "Rows", "Confidence", "Review_Status", "Industry", "Industry Segment"]
    : ["Năm", "Phạm vi", "Hạng", "Mã nhóm doanh nghiệp", "Tên chuẩn hóa", "Biến thể tên (mẫu)", isP ? "Quốc gia" : "Nước xuất xứ", "Châu lục", "Đông Nam Á", vol ? "Khối lượng năm (tấn)" : "Trị giá năm (USD)", "Tổng phạm vi", "Tỷ trọng", "Tỷ trọng lũy kế", "Số dòng", "Độ tin cậy", "Trạng thái rà soát", "Ngành", "Phân khúc ngành"];
  const wb = XLSX.utils.book_new(); const used = new Set();
  engine.years.forEach((y) => {
    const aoa = [H];
    Object.values(engine.rankings.years[y.year]).filter((sc) => K.match(sc.id)).forEach((sc) => {
      sc.list.filter((r) => r.top).forEach((r) => {
        const e = E[r.e];
        const m = match?.[r.e];
        aoa.push([y.year, sc.label, r.rank, e.id, e.name, e.variants.slice(0, 5).map((v) => v.raw).join(" | "), r.country || e.countryName, e.continent, e.isSEA ? LABELS.YES : LABELS.NO, r2(r.value, 2), r2(sc.total, 2), r2(r.share, 6), r2(r.cum, 6), r.rows, e.confidence, e.review, m?.e.industry ?? null, m?.e.segment ?? null]);
      });
    });
    if (aoa.length > 1) addSheet(wb, used, `${y.year}`, aoa, [7, 34, 7, 10, 46, 70, 16, 14, 10, 16, 16, 10, 12, 8, 12, 20, 26, 26]);
  });
  if (engine.rankings.period) {
    const pl = periodLabel(engine.years);
    const aoa = [H.map((h, i) => (i === 0 ? (en ? "Period" : "Giai đoạn") : i === 9 ? (en ? (vol ? "Company_Volume_MT_Period" : "Company_Value_USD_Period") : vol ? "Khối lượng cả giai đoạn (tấn)" : "Trị giá cả giai đoạn (USD)") : h))];
    Object.values(engine.rankings.period).filter((sc) => K.match(sc.id)).forEach((sc) => sc.list.filter((r) => r.top).forEach((r) => {
      const e = E[r.e]; const m = match?.[r.e];
      aoa.push([pl, sc.label, r.rank, e.id, e.name, e.variants.slice(0, 5).map((v) => v.raw).join(" | "), r.country || e.countryName, e.continent, e.isSEA ? LABELS.YES : LABELS.NO, r2(r.value, 2), r2(sc.total, 2), r2(r.share, 6), r2(r.cum, 6), r.rows, e.confidence, e.review, m?.e.industry ?? null, m?.e.segment ?? null]);
    }));
    if (aoa.length > 1) addSheet(wb, used, "Cả giai đoạn", aoa, [14, 34, 7, 10, 46, 70, 16, 14, 10, 18, 16, 10, 12, 8, 12, 20, 26, 26]);
  }
  if (!wb.SheetNames.length) addSheet(wb, used, "Trống", [["Không có doanh nghiệp nào trong phạm vi này."]], [60]);
  return { filename: `${safeFileName(S.projectName)}_${K.file}_${Math.round(engine.rankings.threshold * 100)}pct_${today()}.xlsx`, buffer: writeBook(wb) };
}

/** Danh sách DN mua cần nghiên cứu ngành — gộp mọi năm, mỗi DN một dòng (điền 2 cột cuối rồi tải lại ở bước 11). */
export function buildResearchMasterWorkbook(engine) {
  if (!engine.rankings) throw new Error("Chưa có kết quả xếp hạng.");
  const S = engine.settings, en = S.headerLanguage === "en";
  const E = engine.entities.Purchaser.entities;
  const years = engine.years.map((y) => y.year);
  const map = new Map();
  years.forEach((yr) => ["P_ALL", "P_VN"].forEach((sid) => engine.rankings.years[yr][sid]?.list.forEach((r) => {
    if (!r.top) return;
    const m = map.get(r.e) || { e: r.e, val: {}, scopes: new Set() };
    if (sid === "P_ALL" || m.val[yr] === undefined) m.val[yr] = sid === "P_ALL" ? r.value : (m.val[yr] ?? r.value);
    m.scopes.add(sid === "P_ALL" ? "Toàn cầu" : "Việt Nam"); map.set(r.e, m);
  })));
  // giá trị theo năm lấy từ phạm vi toàn cầu (đầy đủ hơn)
  years.forEach((yr) => engine.rankings.years[yr].P_ALL.list.forEach((r) => { const m = map.get(r.e); if (m) m.val[yr] = r.value; }));
  const rows = [...map.values()].map((m) => ({ ...m, total: Object.values(m.val).reduce((a, v) => a + v, 0) })).sort((a, b) => b.total - a.total);
  const H = en
    ? ["Entity_ID", "Purchaser_Standardize", "Purchasing Country", "Continent", "Top_Scopes", ...years.map((y) => `Value_${y}`), "Total_Value", "Raw_Name_Samples", "Confidence", "Review_Status", "Industry", "Industry Segment"]
    : ["Mã nhóm doanh nghiệp", "Tên chuẩn hóa", "Quốc gia", "Châu lục", "Thuộc Top phạm vi", ...years.map((y) => `Trị giá ${y}`), "Tổng trị giá", "Biến thể tên (mẫu)", "Độ tin cậy", "Trạng thái rà soát", "Ngành", "Phân khúc ngành"];
  const aoa = [H];
  rows.forEach((m) => {
    const e = E[m.e]; const mm = engine.industryMatch?.[m.e];
    aoa.push([e.id, e.name, e.countryName, e.continent, [...m.scopes].join(", "), ...years.map((yr) => r2(m.val[yr], 2)), r2(m.total, 2), e.variants.slice(0, 6).map((v) => v.raw).join(" | "), e.confidence, e.review, mm?.e.industry ?? null, mm?.e.segment ?? null]);
  });
  const wb = XLSX.utils.book_new(); const used = new Set();
  addSheet(wb, used, en ? "Industry_Research" : "Doanh nghiệp cần nghiên cứu ngành", aoa, [10, 46, 16, 14, 18, ...years.map(() => 14), 16, 70, 12, 20, 28, 28]);
  addSheet(wb, used, "Hướng dẫn", [
    ["CÁCH DÙNG"], ["1. Mỗi dòng là một doanh nghiệp mua thuộc Top (toàn cầu hoặc Việt Nam) ở ít nhất một năm — chỉ cần nghiên cứu một LẦN cho mọi năm."],
    ["2. Điền cột \"Ngành\" và \"Phân khúc ngành\". \"Phân khúc ngành\" nên trùng tên với cột phân khúc trong bộ từ khóa để dùng làm phương án dự phòng khi phân loại."],
    ["3. doanh nghiệp đã có ngành từ Industry Master trước đó được điền sẵn — chỉ cần bổ sung ô trống."],
    ["4. Lưu tệp và tải lên ở bước 11 \"Gán ngành\". Có thể tải nhiều file; tệp tải sau ghi đè thông tin trùng."],
  ], [140]);
  return { filename: `${safeFileName(S.projectName)}_DN_Can_Nghien_Cuu_Nganh_${today()}.xlsx`, buffer: writeBook(wb) };
}

/* ═════════ FILE MẪU ═════════ */
export function buildTemplate(kind) {
  const wb = XLSX.utils.book_new(); const used = new Set();
  if (kind === "keywords") {
    addSheet(wb, used, "Keyword_Matrix", [
      ["STT", "Phân khúc A (ví dụ: Nông nghiệp)", "Phân khúc B (ví dụ: Công nghiệp)", "Phân khúc C (ví dụ: Thực phẩm)", "LOẠI TRỪ"],
      [1, "FERTILIZER", "INDUSTRIAL", "FOOD GRADE", "(tên hàng khác lẫn vào)"],
      [2, "PHAN BON", "TECHNICAL GRADE", "FOOD ADDITIVE", null],
      [3, "AGRICULTURAL", "TECH*", null, null],
      [4, "-FEED GRADE", null, null, null],
    ], [6, 30, 30, 30, 26]);
    addSheet(wb, used, "Hướng dẫn", [
      ["QUY ƯỚC BỘ TỪ KHÓA"],
      ["• Mỗi cột = một phân khúc (tên cột = tên phân khúc). Từ khóa liệt kê bên dưới, mỗi ô một từ khóa (hoặc nhiều từ khóa ngăn bằng dấu ;)."],
      ["• Không phân biệt hoa/thường, có dấu/không dấu. Mặc định khớp theo TỪ NGUYÊN VẸN: \"UREA\" không khớp \"THIOUREA\"."],
      ["• Thêm * ở cuối để khớp tiền tố: \"GALVANIZ*\" khớp GALVANIZING, GALVANIZED…"],
      ["• Thêm - ở đầu để tạo từ khóa loại trừ riêng của phân khúc: \"-FEED GRADE\" trong cột Phân bón ⇒ mô tả có FEED GRADE không được xếp vào Phân bón."],
      ["• Cột tên \"LOẠI TRỪ\" (hoặc NGOÀI PHẠM VI / EXCLUDE): các từ này được thêm vào từ khóa loại trừ của mọi sản phẩm mục tiêu ở bước 9 (Lọc dữ liệu) — cần khai sản phẩm ở bước 4 trước; mô tả chứa các từ này bị loại khỏi Clean theo quy tắc Q2."],
      ["• Một mô tả khớp nhiều phân khúc ⇒ chọn phân khúc có NHIỀU từ khóa khớp nhất; hòa ⇒ chọn từ khóa dài/cụ thể hơn; hòa nữa ⇒ theo thứ tự cột (đánh dấu cần rà soát)."],
      ["• Cột STT/No/# bị bỏ qua."],
    ], [150]);
    return { filename: "Mau_Bo_Tu_Khoa.xlsx", buffer: writeBook(wb) };
  }
  if (kind === "industry") {
    addSheet(wb, used, "Industry_Master", [
      ["Tên chuẩn hóa", "Quốc gia", "Ngành", "Phân khúc ngành"],
      ["ABC Agro Trading Co., Ltd. (ví dụ)", "Vietnam", "Thương mại phân bón", "Nông nghiệp"],
      ["XYZ Chemical Industries (ví dụ)", "Thailand", "Sản xuất hóa chất", "Công nghiệp"],
    ], [44, 18, 28, 28]);
    addSheet(wb, used, "Hướng dẫn", [
      ["• Bắt buộc: Tên doanh nghiệp + Phân khúc ngành. Nên có Quốc gia (để phân biệt doanh nghiệp trùng tên ở các nước)."],
      ["• Chấp nhận cả tiêu đề tiếng Anh của bản cũ: Purchaser_Standardize | Purchasing Country | Industry | Industry Segment."],
      ["• Tên không cần viết giống hệt — công cụ so khớp theo tên lõi (bỏ hậu tố pháp lý, không phân biệt Việt/Anh)."],
      ["• Có thể tải nhiều tệp và nhiều trang tính; dòng sau ghi đè dòng trước nếu cùng doanh nghiệp + quốc gia."],
    ], [150]);
    return { filename: "Mau_Industry_Master.xlsx", buffer: writeBook(wb) };
  }
  if (kind === "overrides") {
    addSheet(wb, used, "Tu_dien_DN", [
      ["Loại", "Tên gốc (biến thể)", "Quốc gia", "Tên chuẩn hóa (sửa)"],
      ["Doanh nghiệp mua", "CONG TY TNHH THUONG MAI ABC (ví dụ)", "Vietnam", "ABC Trading Co., Ltd."],
      ["Doanh nghiệp mua", "ABC CO.,LTD. (ví dụ)", "Vietnam", "ABC Trading Co., Ltd."],
      ["Doanh nghiệp bán", "XYZ LOGISTICS COMPANY LIMITED (ví dụ)", "", "#LOAI"],
    ], [10, 50, 16, 40]);
    addSheet(wb, used, "Hướng dẫn", [
      ["• Bắt buộc: Tên gốc + Tên chuẩn hóa (sửa). Loại (doanh nghiệp mua/doanh nghiệp bán) và Quốc gia là tùy chọn (bỏ trống = áp dụng cho mọi trường hợp)."],
      ["• Các biến thể có cùng \"Tên chuẩn hóa (sửa)\" sẽ được gộp thành một doanh nghiệp, độ tin cậy = Đã xác nhận."],
      ["• Điền #LOAI để coi tên đó là không xác định (ví dụ: hãng tàu, forwarder, ngân hàng)."],
      ["• Cách nhanh nhất: xuất tệp \"Rà soát tên doanh nghiệp\" ở bước 5, điền cột cuối, tải lại."],
    ], [150]);
    return { filename: "Mau_Tu_Dien_DN.xlsx", buffer: writeBook(wb) };
  }
  if (kind === "input") {
    const h = ["Data Source", "Date", "HS CODE", "Product Description", "Supplier", "Purchaser", "Country of Origin", "Purchasing Country", "Total Value ($)", "Unit Price ($)", "Quantity", "Unit"];
    addSheet(wb, used, "2024", [h, ["Nguồn A", "2024-03-01", "(mã HS)", "(mô tả hàng hóa) FERTILIZER GRADE, 50KG/BAG", "XYZ EXPORT CO., LTD (ví dụ)", "CONG TY TNHH ABC (ví dụ)", "CHINA", "VIETNAM", 45000, 150, 300, "TNE"]], h.map(() => 18));
    addSheet(wb, used, "Hướng dẫn", [
      ["• Mỗi năm một trang tính (tên trang tính chứa năm: 2023, 2024_Data, Data2024…), hoặc mỗi năm một tệp có năm trong tên file, HOẶC một trang tính chứa nhiều năm có cột Ngày (công cụ tự tách theo năm)."],
      ["• Không giới hạn số năm. Nên có cột Ngày để công cụ nhận biết năm chưa đủ 12 tháng (ví dụ: 2026 chỉ có T1–T10)."],
      ["• Dòng tiêu đề có thể không nằm ở dòng 1 — công cụ tự dò."],
      ["• Bắt buộc 9 trường: Mô tả hàng hóa, Nhà cung cấp, Người mua, Nước xuất xứ, Nước nhập khẩu, Đơn giá, Trị giá, Lượng, Đơn vị tính."],
      ["• Tùy chọn: Nguồn dữ liệu (để loại dòng trùng giữa các nguồn — quy tắc Q4), Mã HS, Ngày."],
    ], [150]);
    return { filename: "Mau_Du_Lieu_Dau_Vao.xlsx", buffer: writeBook(wb) };
  }
  throw new Error("Không có mẫu " + kind);
}

/* ═════════ CẤU HÌNH DỰ ÁN (.json) ═════════ */
/* ═════════ HỒ SƠ SẢN PHẨM (file JSON) ═════════ */
export function exportProject(engine, meta = {}, opts = {}) {
  const p = profileFromEngine(engine, meta, opts);
  const buf = new TextEncoder().encode(JSON.stringify(p, null, 2));
  return { filename: `HoSo_${safeFileName(p.name).slice(0, 50)}_${today()}.json`, buffer: buf.buffer, profile: p };
}

export function importProject(engine, buffer) {
  let data;
  try { data = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer))); } catch { throw new Error("Tệp không đọc được (không phải JSON hợp lệ)."); }
  const p = normalizeProfile(data, { origin: "file" });
  const r = applyProfile(engine, p);
  return { ok: true, profile: p, ...r };
}

/** Xuất bộ phân khúc hiện tại ra Excel (định dạng ma trận — tải lại được ở bước 12). */
export function buildKeywordWorkbook(engine, def) {
  const kw = def || engine.getKeywords();
  if (!kw || !kw.segments?.length) throw new Error("Chưa có bộ phân khúc để xuất.");
  const cols = kw.segments.map((s) => ({ name: s.name, items: [...s.include, ...s.exclude.map((x) => "-" + x)] }));
  if (kw.exclusions?.length) cols.push({ name: "LOẠI TRỪ", items: kw.exclusions });
  const maxLen = Math.max(1, ...cols.map((c) => c.items.length));
  const aoa = [["STT", ...cols.map((c) => c.name)]];
  for (let i = 0; i < maxLen; i++) aoa.push([i + 1, ...cols.map((c) => c.items[i] ?? null)]);
  const wb = XLSX.utils.book_new(); const used = new Set();
  addSheet(wb, used, "Keyword_Matrix", aoa, [6, ...cols.map(() => 28)]);
  const name = engine.profile?.name || engine.settings.projectName;
  return { filename: `BoTuKhoa_${safeFileName(name).slice(0, 50)}_${today()}.xlsx`, buffer: writeBook(wb) };
}

/* ═════════ TỆP RÀ SOÁT DỮ LIỆU SAU XỬ LÝ (bước 17) ═════════ */
export function buildDataReviewWorkbook(engine) {
  if (!engine.years.length) throw new Error("Chưa có dữ liệu.");
  const wb = XLSX.utils.book_new(); const used = new Set();
  const R = computeReview(engine);
  const st = Object.fromEntries(R.cases.map((c) => [c.id, c]));
  const sheetName = (k) => `${k.id}_${k.short}`.slice(0, 31);
  const guide = [
    ["TỆP RÀ SOÁT DỮ LIỆU SAU XỬ LÝ — ChemSeg Analyst · The Blue Ocean"],
    ["Dự án", engine.settings.projectName], ["Ngày xuất", today()],
    ["Tổng số dòng (Full)", R.totalRows], ["Dòng Clean (Giữ lại sau lọc = Có)", R.kept.rows], ["Đã loại khỏi Clean (Giữ lại sau lọc = Không)", R.finalExcluded.rows],
    [],
    ["BA MỨC XỬ LÝ"], ...Object.values(REVIEW_TIERS).map((t) => [t.label, t.desc]),
    [],
    ["CÁCH DÙNG TỆP NÀY"], ...REVIEW_STEPS.map((x, i) => [`${i + 1}.`, x]),
    [],
    ["CÁC TRƯỜNG HỢP CẦN RÀ SOÁT", "Mức xử lý", "Công cụ xử lý thế nào", "Cách lọc trong tệp dữ liệu chi tiết (sheet Full)", "Cột cần đối chiếu", "Việc cần làm", "Số dòng", "Trị giá (USD)", "Trang tính"],
    ...REVIEW_CASES.map((k) => [`${k.id} · ${k.title}`, REVIEW_TIERS[k.tier].label, REVIEW_MODE[k.mode], k.filter, k.check, k.action, st[k.id].rows, r2(st[k.id].value, 0), st[k.id].rows ? sheetName(k) : "—"]),
  ];
  addSheet(wb, used, "00_Hướng dẫn", guide, [44, 30, 22, 46, 46, 70, 10, 16, 22]);
  addSheet(wb, used, "01_Đối chiếu chéo", [["Cột A", "Đối chiếu với cột B", "Dấu hiệu bất thường", "Ý nghĩa / cách xử lý"], ...CROSS_CHECKS.map((c) => [c.a, c.b, c.signal, c.meaning])], [36, 44, 36, 70]);
  const yl = Object.fromEntries(engine.years.map((y) => [y.year, yearLabel(y)]));
  addSheet(wb, used, "02_Tổng hợp theo năm", [
    ["Trường hợp", "Mức xử lý", ...R.years.flatMap((yr) => [`${yl[yr]} — dòng`, `${yl[yr]} — trị giá`]), "Tổng dòng", "Tổng trị giá"],
    ...REVIEW_CASES.map((k) => [`${k.id} · ${k.title}`, REVIEW_TIERS[k.tier].label, ...R.years.flatMap((yr) => [st[k.id].years[yr]?.rows ?? 0, r2(st[k.id].years[yr]?.value ?? 0, 0)]), st[k.id].rows, r2(st[k.id].value, 0)]),
  ], [44, 28, ...R.years.flatMap(() => [12, 16]), 12, 16]);
  const cols = reviewRowColumns(engine, headerLabel);
  const LIMIT = 30000;
  for (const k of REVIEW_CASES) {
    if (!st[k.id].rows) continue;
    const list = rowsOfCase(engine, k.id, LIMIT);
    const aoa = [cols.map((c) => c[0]), ...list.map(([y, i]) => cols.map((c) => c[1](y, i)))];
    if (st[k.id].rows > LIMIT) aoa.push([`… còn ${st[k.id].rows - LIMIT} dòng — lọc trong tệp dữ liệu chi tiết theo: ${k.filter}`]);
    addSheet(wb, used, sheetName(k), aoa);
  }
  return { filename: `${safeFileName(engine.settings.projectName)}_RaSoat_DuLieu_${today()}.xlsx`, buffer: writeBook(wb) };
}
