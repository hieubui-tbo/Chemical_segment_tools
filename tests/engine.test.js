import { describe, it, expect, beforeAll } from "vitest";
import * as XLSX from "xlsx";
import { parseNumber, quantileInc, parseDate } from "../src/engine/numbers.js";
import { extractYear, normText, smartTitleCase } from "../src/engine/text.js";
import { resolveCountry } from "../src/engine/dict/countries.js";
import { lookupUnit } from "../src/engine/dict/units.js";
import { analyzeName, cleanDisplayName, compilePlaceholders, placeholderReason } from "../src/engine/names.js";
import { compileMatcher } from "../src/engine/steps/classify.js";
import { Engine } from "../src/engine/engine.js";
import * as X from "../src/engine/io/export.js";
import { STEPS } from "../src/engine/constants.js";
import { computeReview, REVIEW_CASES } from "../src/engine/review.js";
import { buildWorkbookA, buildWorkbookB, buildKeywords, buildIndustryV17, buildMultiYearWorkbook, buildMultiYearRows, H as HEADERS } from "./fixtures.js";

describe("Đọc số chịu lỗi", () => {
  it.each([
    ["1,234.56", 1234.56], ["1.234,56", 1234.56], ["12 500", 12500], ["$1,200", 1200], ["(123)", -123],
    ["12,5", 12.5], ["1.234.567", 1234567], ["2.5E3", 2500], [" 45,000.00 ", 45000], ["1200 USD", 1200],
  ])("%s → %d", (s, v) => expect(parseNumber(s)).toBeCloseTo(v, 6));
  it("chữ / trống → null", () => { expect(parseNumber("N/A")).toBeNull(); expect(parseNumber("")).toBeNull(); expect(parseNumber(null)).toBeNull(); });
});

describe("Tứ phân vị khớp Excel QUARTILE.INC", () => {
  it("1,2,3,4", () => { expect(quantileInc([1, 2, 3, 4], 0.25)).toBe(1.75); expect(quantileInc([1, 2, 3, 4], 0.75)).toBe(3.25); });
  it("n nhỏ không trả về max như V17", () => expect(quantileInc([10, 11, 12, 100], 0.75)).toBe(34));
});

describe("Nhận diện năm", () => {
  it.each([["2023", "2023"], ["2023_Data", "2023"], ["Data2023", "2023"], ["Y2024", "2024"], ["Urea_2022_Q1", "2022"], ["abc", null], ["120231", null]])("%s", (s, y) => expect(extractYear(s)).toBe(y));
});

describe("Quốc gia", () => {
  it.each([["DE", "Germany", "Châu Âu"], ["CA", "Canada", "Châu Mỹ"], ["BR", "Brazil", "Châu Mỹ"], ["IN", "India", "Châu Á"], ["Viet Nam", "Vietnam", "Châu Á"], ["Trung Quốc", "China", "Châu Á"], ["KOREA, REPUBLIC OF", "South Korea", "Châu Á"], ["TAIWAN(CN)", "Taiwan", "Châu Á"], ["Russian Federation (the)", "Russia", "Châu Âu"], ["TRINIDAD & TOBAGO", "Trinidad and Tobago", "Châu Mỹ"]])("%s → %s", (raw, name, cont) => {
    const c = resolveCountry(raw); expect(c.name).toBe(name); expect(c.continentLabel).toBe(cont);
  });
  it("Đông Nam Á chỉ cho 11 nước", () => { expect(resolveCountry("IN").isSEA).toBe(false); expect(resolveCountry("Viet Nam").isSEA).toBe(true); });
  it("UNKNOW = trống", () => expect(resolveCountry("UNKNOW").status).toBe("Trống"));
});

describe("Đơn vị", () => {
  it.each([["KGM", 0.001], ["Kgs.", 0.001], ["M.T.", 1], ["TONNE (METRIC TON)", 1], ["TONELADA METRICA", 1], ["LBS", 0.00045359237], ["Tấn", 1], ["KGL", 0.001]])("%s", (u, f) => expect(lookupUnit(u).factor).toBeCloseTo(f, 12));
  it("TON mơ hồ, BAG không phải khối lượng", () => { expect(lookupUnit("TON").factor).toBeNull(); expect(lookupUnit("TON").kind).toBe("Mơ hồ"); expect(lookupUnit("BAG").kind).toBe("Không phải khối lượng"); });
});

describe("Khóa so khớp tên DN", () => {
  const same = (a, b) => expect(analyzeName(a).coreKey).toBe(analyzeName(b).coreKey);
  const diff = (a, b) => expect(analyzeName(a).coreKey).not.toBe(analyzeName(b).coreKey);
  it("bí danh Việt–Anh", () => { same("CÔNG TY TNHH PHÂN BÓN NAM PHONG", "NAM PHONG FERTILIZER CO., LTD."); same("CONG TY TNHH MTV THUONG MAI MINH KHOA", "TRADING COMPANY LIMITED MINH KHOA"); });
  it("Đ và MTV", () => same("CÔNG TY TNHH MTV ĐẠI PHÁT", "DAI PHAT CO LTD"));
  it("PetroVietnam", () => same("TỔNG CÔNG TY PHÂN BÓN VÀ HÓA CHẤT DẦU KHÍ", "PETROVIETNAM FERTILIZER AND CHEMICALS CORPORATION"));
  it("thứ tự tên riêng có ý nghĩa", () => diff("AN BINH FERTILIZER", "BINH AN FERTILIZER"));
  it("chữ Kirin", () => same('ООО "ТК АГРОСНАБ"', "OOO TK AGROSNAB"));
  it("M/S tiền tố Ấn Độ", () => same("M/S ORVANTA LABS INTERNATIONAL GMBH", "ORVANTA-LABS INTERNATIONAL GMBH"));
  it("chi nhánh Indonesia gộp về DN chính", () => same("PT. SURYA KIMIA LESTARI CAB. MEDAN", "PT SURYA KIMIA LESTARI"));
  it("cờ nhiều DN trong một ô — không bắt nhầm PTE LTD", () => {
    expect(analyzeName("ABC CO LTD / XYZ JSC").flags).toContain("Có thể nhiều DN trong một ô");
    expect(analyzeName("SILVERLEAF INTERNATIONAL PTE LTD").flags).not.toContain("Có thể nhiều DN trong một ô");
  });
  it("tên hiển thị", () => {
    expect(cleanDisplayName("BASF SE")).toBe("BASF SE");
    expect(cleanDisplayName("CÔNG TY TNHH MTV ĐẠI PHÁT")).toBe("Công Ty TNHH MTV Đại Phát");
    expect(cleanDisplayName("ABC CHEMICALS CO.,LTD")).toBe("ABC Chemicals Co., Ltd.");
  });
});

describe("Placeholder", () => {
  const ph = compilePlaceholders(["DUMMY*"]);
  it.each(["TO THE ORDER OF ABC BANK", "", "N/A", "---", "NONE", "Theo lệnh của ngân hàng", "DUMMY COMPANY", "12345"])("'%s' là placeholder", (s) => expect(placeholderReason(s, ph)).toBeTruthy());
  it("tên Kirin không bị coi là trống", () => expect(placeholderReason('ООО "ТК АГРОСНАБ"', ph)).toBeNull());
});

describe("Từ khóa", () => {
  const kw = { segments: [{ name: "Urea", include: ["UREA"], exclude: [] }, { name: "Phân bón", include: ["FERTILIZER", "PHAN BON", "GRANULAR"], exclude: ["FEED GRADE"] }, { name: "Công nghiệp", include: ["GALVANIZ*", "INDUSTRIAL"], exclude: [] }], exclusions: ["ZINC"] };
  it("từ nguyên vẹn: THIOUREA ≠ UREA", () => expect(compileMatcher(kw, "word").find("THIOUREA 99%").seg).toBeNull());
  it("chế độ chứa chuỗi giữ hành vi V17", () => expect(compileMatcher(kw, "substring").find("THIOUREA 99%").seg).toBe("Urea"));
  it("không dấu khớp có dấu", () => expect(compileMatcher(kw).find("Phân bón magie sunfat").seg).toBe("Phân bón"));
  it("tiền tố *", () => expect(compileMatcher(kw).find("FOR GALVANIZING BATH").seg).toBe("Công nghiệp"));
  it("loại trừ riêng", () => expect(compileMatcher(kw).find("FERTILIZER FEED GRADE").seg).toBeNull());
  it("cột LOẠI TRỪ ⇒ ngoài phạm vi", () => expect(compileMatcher(kw).find("ZINC SULPHATE 33%").seg).toBe("Ngoài phạm vi sản phẩm"));
  it("nhiều từ khóa thắng", () => expect(compileMatcher(kw).find("INDUSTRIAL FERTILIZER GRANULAR").seg).toBe("Phân bón"));
});


/* ═════════ KIỂM THỬ TOÀN TRÌNH ═════════ */
describe("Toàn trình trên dữ liệu có bẫy", () => {
  let e;
  const col = (yr, c) => e.years.find((y) => y.year === yr).cols[c];
  const findRow = (yr, pred) => { const y = e.years.find((x) => x.year === yr); for (let i = 0; i < y.n; i++) if (pred(y, i)) return i; return -1; };
  const raw = (y, f, i) => y.rows[i][y.map[f]];

  beforeAll(() => {
    e = new Engine();
    const res = e.addFiles([{ name: "TongHop_GiaLap.xlsx", buffer: buildWorkbookA() }, { name: "Data2024.xlsx", buffer: buildWorkbookB() }]);
    expect(res.errors).toEqual([]);
    e.confirmSources([]);
    e.confirmSchema();
    e.updateSettings({ targetProducts: [{ name: "Magie sunfat", include: ["MAGNESIUM SULPHATE", "MAGIE SUNFAT", "MGSO4", "SULFATO DE MAGNESIO", "МАГНИЙ СЕРНОКИСЛЫЙ", "THIOUREA", "ZINC SULPHATE"], exclude: [] }] });
    e.loadKeywords(buildKeywords(), "kw.xlsx");          // cột LOẠI TRỪ ⇒ thêm vào loại trừ riêng của mọi sản phẩm (Q2)
    for (const s of ["quality", "identify", "entity", "backfill", "units", "validate", "filter", "ranking"]) e.runStep(s);
    e.loadIndustry(buildIndustryV17(), "industry_v17.xlsx");
    for (const s of ["industry", "classify", "iqr", "metrics"]) e.runStep(s);
  });

  it("nhận năm từ '2023_Data' và từ tên file 'Data2024'; bỏ sheet Notes", () => {
    expect(e.years.map((y) => y.year)).toEqual(["2023", "2024"]);
    expect(e.sources.find((s) => s.sheet === "Notes").include).toBe(false);
  });
  it("dò dòng tiêu đề ở dòng 3 và giữ số dòng Excel gốc", () => {
    expect(e.sources.find((s) => s.sheet === "2023_Data").headerRowNo).toBe(3);
    expect(e.years[0].rowNum[0]).toBe(4);
  });
  it("tự ánh xạ đúng 'Unit' và 'Unit Price ($)' (V17 nhận nhầm)", () => {
    expect(e.schema.perYear["2023"].unit).toBe("Unit");
    expect(e.schema.perYear["2023"].unitPrice).toBe("Unit Price ($)");
    expect(e.schema.perYear["2023"].dataSource).toBe("Data Source");
  });
  it("bổ sung trị giá nhưng không ghi đè dữ liệu gốc", () => {
    const y = e.years[0];
    const i = findRow("2023", (y, i) => String(raw(y, "purchaser", i)).includes("DUOC PHAM"));
    expect(raw(y, "totalValue", i)).toBeNull();
    expect(col("2023", "TotalValue_Clean")[i]).toBe(5000);
    expect(col("2023", "Backfill_Field")[i]).toBe("Trị giá");
  });
  it("gộp bí danh Việt–Anh + 'Viet Nam'/'VN' thành một DN, mã nhóm thống nhất giữa các năm", () => {
    const y23 = e.years[0], y24 = e.years[1];
    const ids = new Set();
    for (let i = 0; i < y23.n; i++) if (/LAM HONG|LAM HỒNG/i.test(String(raw(y23, "purchaser", i)))) ids.add(col("2023", "Purchaser_Entity_ID")[i]);
    for (let i = 0; i < y24.n; i++) if (/LAM HONG/i.test(String(raw(y24, "purchaser", i)))) ids.add(col("2024", "Purchaser_Entity_ID")[i]);
    expect(ids.size).toBe(1);
  });
  it("không gộp 'An Bình' với 'Bình An'", () => {
    const a = findRow("2024", (y, i) => String(raw(y, "purchaser", i)).startsWith("AN BINH"));
    const b = findRow("2024", (y, i) => String(raw(y, "purchaser", i)).startsWith("BINH AN"));
    expect(col("2024", "Purchaser_Entity_ID")[a]).not.toBe(col("2024", "Purchaser_Entity_ID")[b]);
  });
  it("gộp tên Kirin với tên Latin", () => {
    const y = e.years[1];
    const ids = new Set(); for (let i = 0; i < y.n; i++) if (/AGROSNAB|АГРОСНАБ/.test(String(raw(y, "purchaser", i)))) ids.add(col("2024", "Purchaser_Entity_ID")[i]);
    expect(ids.size).toBe(1);
  });
  it("placeholder & ô trống KHÔNG vào bảng xếp hạng (V17 xếp '(Placeholder)' và 'TO THE ORDER OF…' vào Top)", () => {
    const list = e.rankings.years["2023"].P_ALL.list;
    const names = list.map((r) => e.entities.Purchaser.entities[r.e].name.toUpperCase());
    expect(names.some((n) => n.includes("ORDER") || n.includes("PLACEHOLDER") || n.includes("KHÔNG XÁC ĐỊNH"))).toBe(false);
    expect(e.rankings.years["2023"].P_ALL.phValue).toBeGreaterThan(1_000_000);
  });
  it("phạm vi Việt Nam nhận cả 'Viet Nam' và 'VN'", () => {
    const vn = e.rankings.years["2023"].P_VN.list.map((r) => e.entities.Purchaser.entities[r.e].name);
    expect(vn.some((n) => /Lam Hong/i.test(n))).toBe(true);
  });
  it("mã ISO2 'DE' → Châu Âu", () => {
    const i = findRow("2023", (y, i) => raw(y, "countryOrigin", i) === "DE");
    expect(col("2023", "Supplier_Continent")[i]).toBe("Châu Âu");
  });
  it("không còn phát hiện trùng gần đúng: dòng nguồn tổng hợp lệch ngày, khác mô tả được giữ, không gắn cờ", () => {
    const i = findRow("2023", (y, i) => raw(y, "dataSource", i) === "Asia Trade Hub");
    expect(col("2023", "Cross_Source_Dup")[i]).toBe("");
    expect(col("2023", "Final_Included")[i]).toBe("Có");
    expect(col("2023", "Row_Ranking_Value")[i]).toBe(45000);
  });
  it("không suy luận khối lượng bao bì từ mô tả; TON mơ hồ chưa quy đổi", () => {
    const i = findRow("2023", (y, i) => raw(y, "unit", i) === "BLE");
    expect(Number.isNaN(col("2023", "Quantity_MT")[i])).toBe(true);
    expect(col("2023", "Unit_Status")[i]).toBe("Không phải khối lượng");
    expect(col("2023", "Unit_Final")[i]).toBe("BLE");
    expect(col("2023", "Quantity_Final")[i]).toBe(160);
    const j = findRow("2023", (y, i) => raw(y, "unit", i) === "TON");
    expect(col("2023", "Unit_Status")[j]).toMatch(/Mơ hồ/);
  });
  it("giá/tấn phi lý (480.000 'TNE' = kg) chỉ gắn cờ: vẫn ở Clean, không dùng tính giá", () => {
    const i = findRow("2023", (y, i) => String(raw(y, "quantity", i)) === "480000");
    expect(col("2023", "Price_Sanity")[i]).toMatch(/phi lý/);
    expect(col("2023", "Final_Included")[i]).toBe("Có");
    expect(col("2023", "IQR_Check")[i]).toMatch(/phi lý/);
    const T = e.results.metrics.years["2023"].total;
    expect(T.flagInsane).toBeGreaterThanOrEqual(1);
    expect(T.price.count).toBe(T.priceClean.count);
    expect(T.price.count).toBeLessThan(T.priceAll.count);
    expect(T.qty).toBeGreaterThan(480000);            // tổng lượng vẫn gồm dòng có cờ
  });
  it("THIOUREA không bị xếp vào phân khúc Urea; kẽm sunfat bị loại theo Q2 nhờ cột LOẠI TRỪ (gán vào loại trừ riêng của sản phẩm, bước 9)", () => {
    expect(e.settings.targetProducts[0].exclude).toEqual(["ZINC", "ZINC SULPHATE"]);
    expect(e.getKeywords().exclusions).toEqual([]);
    const i = findRow("2023", (y, i) => String(raw(y, "productDesc", i)).startsWith("THIOUREA"));
    expect(col("2023", "Keyword_Segment")[i]).not.toBe("Urea test");
    const j = findRow("2023", (y, i) => String(raw(y, "productDesc", i)).startsWith("ZINC"));
    expect(col("2023", "Exclusion_Reason")[j]).toBe("Q2 - Ngoài phạm vi nghiên cứu");
    expect(col("2023", "Scope_Note")[j]).toBe('Magie sunfat: từ khóa "ZINC"');
    expect(col("2023", "Final_Segment")[j]).toBe("Ngoài phạm vi sản phẩm");
  });
  it("Industry Master kiểu V17 (nhiều sheet, tên cũ) vẫn khớp", () => {
    expect(e.results.industry.entitiesMatched).toBe(2);
    const i = findRow("2024", (y, i) => String(raw(y, "purchaser", i)).includes("SURYA KIMIA"));
    expect(col("2024", "Industry_Segment")[i]).toBe("Công nghiệp");
  });
  it("chạy lại bước 4 (chuẩn hóa doanh nghiệp) xóa kết quả các bước sau (không còn dữ liệu lệch pha)", () => {
    e.updateSettings({ fuzzyEnabled: false });
    expect(e.stepState("ranking")).toBe("pending");
    expect(e.years[0].cols.Final_Segment).toBeUndefined();
    expect(e.years[0].cols.Quantity_MT).toBeUndefined(); // bước 6 nằm sau bước 4 ⇒ phải chạy lại
    expect(e.years[0].cols.Cross_Source_Dup).toBeUndefined();
    expect(e.years[0].cols.Duplicate_Flag).toBeDefined(); // bước 3 vẫn giữ
    e.runAll();
    expect(e.stepState("metrics")).toBe("done");
  });
  it("xuất đủ các file", () => {
    const a = X.buildAuditWorkbook(e);
    const wb = XLSX.read(new Uint8Array(a.buffer), { type: "array" });
    expect(wb.SheetNames.length).toBe(20);                     // thêm trang 02b_Nhận diện sản phẩm
    expect(wb.SheetNames).toContain("02b_Nhận diện sản phẩm");
    expect(wb.SheetNames).toContain("17_Từ điển cột");
    expect(wb.SheetNames).toContain("09_Lọc Full-Clean");
    const d = XLSX.read(new Uint8Array(X.buildDetailWorkbook(e, "2023").buffer), { type: "array" });
    expect(d.SheetNames).toEqual(["2023_Full", "2023_Clean"]);
    const hdr = XLSX.utils.sheet_to_json(d.Sheets["2023_Full"], { header: 1 })[0];
    expect(hdr).toContain("Đơn giá (USD/tấn)");
    expect(hdr).toContain("Lượng (tấn)");
    expect(hdr).toContain("Nguồn - Dòng Excel");
    expect(hdr.slice(-4)).toEqual(["Unit Price (final)", "Total Value (final)", "Quantity (final)", "Unit (final)"]);
    for (const k of ["P_ALL", "P_VN", "P_CONT", "S_ALL", "S_VN", "S_CONT"]) expect(X.buildResearchWorkbook(e, k).buffer.byteLength).toBeGreaterThan(1000);
    const m = XLSX.read(new Uint8Array(X.buildResearchMasterWorkbook(e).buffer), { type: "array" });
    expect(XLSX.utils.sheet_to_json(m.Sheets[m.SheetNames[0]]).length).toBeGreaterThan(0);
  });
  it("bước 17: thống kê trường hợp rà soát khớp kết quả các bước & xuất tệp rà soát", () => {
    const R = computeReview(e);
    expect(R.ready).toBe(true);
    const c = Object.fromEntries(R.cases.map((x) => [x.id, x]));
    const sumF = (k) => Object.values(e.results.filter.years).reduce((a, y) => a + y[k], 0);
    expect(c.R01.rows).toBe(sumF("Q0"));                  // mã R mới: R01 = Q0, R02–R05 = Q1–Q4
    expect(c.R02.rows).toBe(sumF("Q1"));
    expect(c.R03.rows).toBe(sumF("Q2"));
    expect(c.R04.rows).toBe(sumF("Q3"));
    expect(c.R05.rows).toBe(sumF("Q4"));
    expect(c.R03.rows).toBeGreaterThan(0);
    expect(R.cases.map((x) => x.id)).toEqual(Array.from({ length: 18 }, (_, k) => "R" + String(k + 1).padStart(2, "0")));
    expect(R.finalExcluded.rows).toBe(sumF("Q0") + sumF("Q1") + sumF("Q2") + sumF("Q3") + sumF("Q4"));
    expect(c.R06.rows).toBe(Object.values(e.results.metrics.years).reduce((a, y) => a + y.total.flagInsane, 0));
    const wb = XLSX.read(new Uint8Array(X.buildDataReviewWorkbook(e).buffer), { type: "array" });
    expect(wb.SheetNames.slice(0, 3)).toEqual(["00_Hướng dẫn", "01_Đối chiếu chéo", "02_Tổng hợp theo năm"]);
    const r03 = wb.SheetNames.find((n) => n.startsWith("R03_"));
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[r03]);
    expect(rows.length).toBe(c.R03.rows);
    const hdr = XLSX.utils.sheet_to_json(wb.Sheets[r03], { header: 1 })[0];
    expect(hdr).toContain("Ghi chú phạm vi");
    expect(hdr).toContain("Quyết định (Giữ / Loại / Sửa)");
    expect(hdr).toContain("Đơn giá gốc quy đổi (USD/tấn)");
  });
});

describe("Quy trình mới: làm sạch trước, đối chiếu sau", () => {
  it("thứ tự bước: chuẩn hóa doanh nghiệp → bổ sung số liệu → quy đổi đơn vị → đối chiếu → … → xuất → rà soát", () => {
    expect(STEPS.map((s) => s.id)).toEqual(["upload", "schema", "quality", "identify", "entity", "backfill", "units", "validate", "filter", "ranking", "industry", "keywords", "classify", "iqr", "metrics", "export", "review"]);
    expect(STEPS.map((s) => s.no)).toEqual(Array.from({ length: 17 }, (_, k) => k + 1));
    expect(STEPS.map((s) => s.no)).toEqual(STEPS.map((_, i) => i + 1));
    expect(REVIEW_CASES.length).toBeGreaterThanOrEqual(15);
  });
  it("đối chiếu dùng giá USD/tấn: đơn giá gốc quy đổi so với trị giá ÷ lượng tấn", () => {
    const aoa = [HEADERS,
      ["Vietnam Customs", "2024-03-02", "22221000", "MAGNESIUM SULPHATE 25KG BAG", "KOVALIS CHEMIE GMBH", "CONG TY TNHH LAM HONG", "GERMANY", "VIETNAM", 7500, 0.3, 25000, "KGM"],
      ["Vietnam Customs", "2024-05-02", "22221000", "MAGNESIUM SULPHATE", "KOVALIS CHEMIE GMBH", "CONG TY TNHH LAM HONG", "GERMANY", "VIETNAM", 9000, 7000000, 30, "TNE"],
    ];
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), "2024");
    const e = new Engine();
    e.addFiles([{ name: "x.xlsx", buffer: XLSX.write(wb, { type: "array", bookType: "xlsx" }) }]);
    e.confirmSources([]); e.confirmSchema();
    for (const s of ["quality", "identify", "entity", "backfill", "units", "validate"]) e.runStep(s);
    const y = e.years[0];
    expect(e.results.validate.mode).toBe("auto");
    expect(e.results.validate.thresholds["2024"].threshold).toBeGreaterThan(0);
    expect(y.cols.Value_Check[1]).toBe("Lệch vượt ngưỡng");
    expect(y.cols.UnitPrice_per_MT[1]).toBeCloseTo(300, 0);
    expect(y.cols.UnitPrice_Orig_per_MT[1]).toBeCloseTo(7000000, 0);
    expect(y.cols.UnitPrice_Orig_per_MT[0]).toBeCloseTo(300, 0);
  });
});

/* ═════════ NGƯỠNG LỆCH TỰ ĐỘNG (bước 7, quy tắc Q3) ═════════ */
import { autoTolerance, TOL_HOW, AUTO_TOL } from "../src/engine/steps/prep.js";

describe("Ngưỡng lệch tự tính theo phân bố độ lệch", () => {
  const rng = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  it("có khoảng trống tự nhiên (cụm lệch tới 4,25% rồi trống tới 5,6%) ⇒ ngưỡng nằm trong khoảng trống", () => {
    const r = rng(7), d = [];
    for (let i = 0; i < 900; i++) d.push(0.0425 * r() ** 3);
    d.push(0.0425, 0.056, 0.08, 0.2, 3, 12, 0, 0, 0);
    const a = autoTolerance(d);
    expect(a.ok).toBe(true);
    expect(a.how).toBe(TOL_HOW.GAP);
    expect(a.gapLo).toBeCloseTo(0.0425, 6);
    expect(a.gapHi).toBeCloseTo(0.056, 6);
    expect(a.threshold).toBeGreaterThan(0.0425);
    expect(a.threshold).toBeLessThan(0.056);
    expect(a.nZero).toBe(3);
    expect(a.nGross).toBe(2);               // lệch ≥ 50% không tham gia ước lượng
  });
  it("dữ liệu lệch nhiều (trung bình ~10%) ⇒ ngưỡng nằm trên cụm lệch thông thường, không cắt ở 5%", () => {
    const r = rng(11), d = [];
    for (let i = 0; i < 800; i++) d.push(0.2 * r());
    d.push(0.9, 2, 40);
    const a = autoTolerance(d);
    expect(a.mean).toBeGreaterThan(0.08);
    expect(a.mean).toBeLessThan(0.12);
    expect(a.threshold).toBeGreaterThanOrEqual(a.fence);
    expect(a.threshold).toBeGreaterThan(0.2);
    expect(a.threshold).toBeLessThan(AUTO_TOL.CAP);
    expect(d.filter((x) => x > a.threshold && x < 0.2).length).toBe(0);   // không loại dòng nào trong cụm thông thường
  });
  it("một dòng sai tiền tệ không kéo ngưỡng lên (dùng tứ phân vị, không dùng trung bình)", () => {
    const r = rng(3), d = [];
    for (let i = 0; i < 300; i++) d.push(0.03 * r() ** 2);
    const a1 = autoTolerance(d);
    const a2 = autoTolerance([...d, 23000, 0.45]);
    expect(Math.abs(a2.threshold - a1.threshold)).toBeLessThan(0.005);
  });
  it("dữ liệu rất sạch ⇒ ngưỡng tối thiểu 1%; ít dữ liệu ⇒ không tự tính", () => {
    const r = rng(5), d = [];
    for (let i = 0; i < 200; i++) d.push(0.0008 * r());
    const a = autoTolerance(d);
    expect(a.threshold).toBe(AUTO_TOL.FLOOR);
    expect(a.how).toBe(TOL_HOW.FLOOR);
    expect(autoTolerance([0.01, 0.02, 0.03, 0, 0]).ok).toBe(false);
  });
  it("mỗi năm một ngưỡng; năm ít dữ liệu dùng ngưỡng chung; chế độ cố định dùng đúng giá trị đặt", () => {
    const r = rng(9);
    const mk = (n, amp) => Array.from({ length: n }, (_, i) => {
      const q = 20 + Math.round(r() * 200), up = 300 + Math.round(r() * 100);
      const tv = Math.round(up * q * (1 + (r() < 0.5 ? -1 : 1) * amp * r()) * 100) / 100;
      return ["Vietnam Customs", `2024-0${1 + (i % 9)}-15`, "22221000", "MAGNESIUM SULPHATE", "KOVALIS CHEMIE GMBH", "CONG TY TNHH LAM HONG", "GERMANY", "VIETNAM", tv, up, q, "TNE"];
    });
    const wb = XLSX.utils.book_new();
    const y22 = mk(150, 0.02).map((x) => { x[1] = x[1].replace("2024", "2022"); return x; });
    const y23 = mk(150, 0.15).map((x) => { x[1] = x[1].replace("2024", "2023"); return x; });
    const y24 = mk(8, 0.05);
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([HEADERS, ...y22]), "2022");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([HEADERS, ...y23]), "2023");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([HEADERS, ...y24]), "2024");
    const e = new Engine();
    e.addFiles([{ name: "y.xlsx", buffer: XLSX.write(wb, { type: "array", bookType: "xlsx" }) }]);
    e.confirmSources([]); e.confirmSchema();
    for (const s of ["quality", "identify", "entity", "backfill", "units", "validate"]) e.runStep(s);
    const T = e.results.validate.thresholds;
    expect(T["2023"].threshold).toBeGreaterThan(T["2022"].threshold * 3);
    expect(T["2022"].threshold).toBeGreaterThan(0.015);
    expect(T["2023"].threshold).toBeGreaterThan(0.12);
    expect(T["2024"].how).toBe(TOL_HOW.POOLED);
    expect(e.results.validate.years["2023"].bad).toBe(0);    // lệch tới 15% là bình thường của năm 2023
    e.updateSettings({ valueToleranceMode: "manual", valueTolerance: 0.05 });
    e.runStep("validate");
    const T2 = e.results.validate.thresholds;
    expect(T2["2022"].threshold).toBe(0.05);
    expect(T2["2023"].how).toBe(TOL_HOW.MANUAL);
    expect(e.results.validate.years["2023"].bad).toBeGreaterThan(30);
  });
});

/* ═════════ LỌC FULL → CLEAN (Q1–Q4) ═════════ */
import { compileTargets, sourceTier } from "../src/engine/steps/filter.js";

describe("Lọc Full → Clean theo Q1 → Q4", () => {
  const MGS = { name: "Magie sunfat", include: ["MAGNESIUM SULPHATE", "MGSO4", "SULFATO DE MAGNESIO", "EPSOM SALT"], exclude: ["POTASSIUM MAGNESIUM SULPHATE"] };
  const UREA = { name: "Urea", include: ["UREA"], exclude: [] };
  const R = (src, date, desc, tv, up, q, unit, pur = "CONG TY TNHH AN PHU DEMO") => [src, date, "2222.10.00", desc, "HUAXIN DEMO MINERAL CO LTD", pur, "CHINA", "VIETNAM", tv, up, q, unit];
  const rows = [
    R("Vietnam", "2024-03-02", "MAGNESIUM SULPHATE (MGSO4) 99%", 9000, 300, 30, "TNE"),             // 0 giữ — bản ở nguồn ưu tiên
    R("AsiaTrade", "2024-03-02", "magnesium sulphate (mgso4)  99%", 9000, 300, 30, "TNE"),          // 1 Q4 (m = k = 1; khác hoa/thường, khoảng trắng)
    R("Vietnam", "2024-04-01", "MAGNESIUM SULPHATE", 6000, 300, 20, "TNE"),                         // 2 giữ
    R("AsiaTrade", "2024-04-01", "MAGNESIUM SULPHATE", 6000, 300, 20, "TNE"),                       // 3 nghi trùng (m = 2 ≠ k = 1)
    R("AsiaTrade", "2024-04-01", "MAGNESIUM SULPHATE", 6000, 300, 20, "TNE"),                       // 4 nghi trùng
    R("AsiaTrade", "2024-05-01", "MAGNESIUM SULPHATE", 52300, 0.85, 410000, "KGM"),                 // 5 Q3 (lệch ~566%)
    R("Vietnam", "2024-05-03", "POTASSIUM MAGNESIUM SULPHATE GRANULAR", 5000, 250, 20, "TNE"),       // 6 Q2 (từ khóa loại trừ)
    R("United States", "2024-05-04", "40 PALLETS SHIPPER'S LOAD COUNT AND SEAL", 1850, 0, 0, "PLT"), // 7 Q2 (không có từ khóa nhận diện)
    R("Vietnam", "2024-05-05", "MAGNESIUM SULPHATE", 0, 0, 0, "TNE"),                               // 8 Q1
    R("Vietnam", "2024-05-06", "EPSOM SALT", 412.5, 82.5, 5, "BAG"),                                // 9 giữ, không quy đổi (BAG)
    R("Vietnam", "2024-05-07", "MGSO4 FERTILIZER GRADE", 731250, 0.125, 5850000, "KGM"),            // 10 giữ, quy đổi KGM → TNE
    R("Vietnam", "2024-05-08", "THIOUREA 99%", 3000, 1000, 3, "TNE"),                               // 11 Q2 (UREA khớp theo ranh giới từ)
    R("Vietnam", "2024-05-09", "UREA 46% PRILLED", 3500, 350, 10, "TNE"),                           // 12 giữ — sản phẩm Urea
    R("Vietnam", "2024-05-10", "MAGNESIUM SULPHATE", 0, 0, 720, "TNE"),                             // 13 giữ (Q1 cần cả ba trống)
  ];
  const build = (settings = {}) => {
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([HEADERS, ...rows]), "2024");
    const e = new Engine();
    e.addFiles([{ name: "mgso4.xlsx", buffer: XLSX.write(wb, { type: "array", bookType: "xlsx" }) }]);
    e.confirmSources([]); e.confirmSchema();
    e.updateSettings({ targetProducts: [MGS, UREA], ...settings });
    e.skipStep("keywords");
    e.runAll();
    return e;
  };
  let e, y;
  beforeAll(() => { e = build(); y = e.years[0]; });
  const ER = (i) => y.cols.Exclusion_Reason[i];

  it("so khớp sản phẩm mục tiêu: chuỗi con sau chuẩn hóa, từ khóa ngắn theo ranh giới từ, từ khóa loại trừ", () => {
    const T = compileTargets([MGS, UREA]);
    expect(T.test("Sulfato de magnesio 99%").rule).toBe("");
    expect(T.test("POTASSIUM MAGNESIUM SULPHATE").rule).toBe("Q2");          // nhận diện được, rồi bị loại trừ riêng
    expect(T.test("THIOUREA").rule).toBe("Q0");                              // UREA so theo ranh giới từ
    expect(T.test("UREA, 46%").kept).toEqual(["Urea"]);
    expect(T.test("").rule).toBe("Q0");
    expect(compileTargets([]).test("bất kỳ").rule).toBe("");                 // chưa khai ⇒ Q0, Q2 không áp dụng
  });
  it("nhóm ưu tiên nguồn mặc định: nguồn mang tên quốc gia > nguồn khác > nguồn đuôi (EXP)/(QK)", () => {
    expect(sourceTier("Vietnam")).toBe(1); expect(sourceTier("Peru")).toBe(1);
    expect(sourceTier("AsiaTrade")).toBe(2);
    expect(sourceTier("Vietnam (EXP)")).toBe(3); expect(sourceTier("Peru(QK)")).toBe(3);
  });
  it("áp dụng lần lượt Q1 → Q4, giữ lý do đầu tiên", () => {
    expect(ER(8)).toBe("Q1 - Trống cả ba giá trị gốc");
    expect(ER(13)).toBe("");
    expect(ER(6)).toBe("Q2 - Ngoài phạm vi nghiên cứu");
    expect(ER(7)).toBe("Q0 - Không nhận diện được sản phẩm");
    expect(ER(11)).toBe("Q0 - Không nhận diện được sản phẩm");
    expect(ER(5)).toBe("Q3 - Đơn giá × Lượng không khớp Trị giá");
    expect(ER(1)).toBe("Q4 - Trùng giữa các nguồn");
    expect(y.cols.Cross_Source_Dup[1]).toBe('Trùng với nguồn "Vietnam" (dòng 2)');
    expect(y.cols.Final_Included[0]).toBe("Có");
    const F = e.results.filter.years["2024"];
    expect([F.Q0, F.Q1, F.Q2, F.Q3, F.Q4, F.kept]).toEqual([2, 1, 1, 1, 1, 8]);
  });
  it("Q4: số dòng hai nguồn khác nhau ⇒ giữ, chỉ đánh dấu nghi trùng", () => {
    expect(y.cols.Final_Included[3]).toBe("Có");
    expect(y.cols.Cross_Source_Dup[3]).toMatch(/^Nghi trùng với nguồn "Vietnam" \(2 dòng ≠ 1 dòng\)/);
    expect(e.results.filter.years["2024"].suspect).toBe(2);
  });
  it("Q4: thứ tự ưu tiên nguồn do người dùng đặt", () => {
    const e2 = build({ sourcePriority: ["AsiaTrade"] });
    expect(e2.years[0].cols.Exclusion_Reason[0]).toBe("Q4 - Trùng giữa các nguồn");
    expect(e2.years[0].cols.Final_Included[1]).toBe("Có");
    expect(e2.results.filter.sources[0].name).toBe("AsiaTrade");
  });
  it("4 cột (final): tấn khi quy đổi được, đơn vị gốc khi không; đơn giá = trị giá ÷ lượng", () => {
    expect(y.cols.Quantity_Final[10]).toBeCloseTo(5850, 6);
    expect(y.cols.Unit_Final[10]).toBe("TNE");
    expect(y.cols.UnitPrice_Final[10]).toBeCloseTo(125, 6);
    expect(y.cols.Quantity_Final[9]).toBe(5);
    expect(y.cols.Unit_Final[9]).toBe("BAG");
    expect(y.cols.UnitPrice_Final[9]).toBeCloseTo(82.5, 6);
    expect(Number.isNaN(y.cols.UnitPrice_Final[13])).toBe(true);
    expect(y.cols.Target_Product[12]).toBe("Urea");
  });
  it("các bước sau chỉ dùng dòng Clean: xếp hạng, IQR (theo sản phẩm × phân khúc), chỉ số", () => {
    expect(Number.isNaN(y.cols.Row_Ranking_Value[1])).toBe(true);
    expect(y.cols.Research_Scope_Flag[1]).toMatch(/Đã loại/);
    expect(y.cols.IQR_Check[1]).toBe("");
    expect(Object.keys(e.results.iqr.years["2024"]).some((k) => k.startsWith("Urea › "))).toBe(true);
    const M = e.results.metrics.years["2024"];
    expect(M.rowsClean).toBe(8);
    expect(M.total.rows).toBe(8);
    expect(M.productTotals.map((r) => r.product).sort()).toEqual(["Magie sunfat", "Urea"]);
  });
  it("tệp chi tiết: sheet Full (mọi dòng) & Clean (dòng giữ lại, cột rút gọn)", () => {
    const d = XLSX.read(new Uint8Array(X.buildDetailWorkbook(e, "2024").buffer), { type: "array" });
    expect(d.SheetNames).toEqual(["2024_Full", "2024_Clean"]);
    const full = XLSX.utils.sheet_to_json(d.Sheets["2024_Full"], { header: 1 });
    const clean = XLSX.utils.sheet_to_json(d.Sheets["2024_Clean"], { header: 1 });
    expect(full.length - 1).toBe(rows.length);
    expect(clean.length - 1).toBe(8);
    const fh = full[0], ch = clean[0];
    for (const h of ["Giữ lại sau lọc", "Lý do loại", "Nghi trùng giữa các nguồn"]) expect(fh).toContain(h);
    for (const h of ["Hệ số quy đổi (tấn/đơn vị)", "Phạm vi nghiên cứu (doanh nghiệp mua)", "Giá trị xếp hạng (dòng)", "Doanh nghiệp mua thuộc Top"]) expect(fh).not.toContain(h);
    expect(ch.slice(0, 3)).toEqual(["Data Source", "HS CODE", "Product Description"]);
    for (const h of ["Sản phẩm mục tiêu", "Phân khúc cuối cùng", "Kiểm tra IQR", "Nguồn - Dòng Excel", "Unit Price (final)", "Unit (final)"]) expect(ch).toContain(h);
    for (const h of ["Date", "Unit Price ($)", "Lượng (tấn)", "Giữ lại sau lọc", "Lý do loại", "Nguồn - Tên file"]) expect(ch).not.toContain(h);
    expect(clean[1][1]).toBe("22221000");                   // Mã HS chỉ giữ chữ số
    expect(full[1][fh.indexOf("HS CODE")]).toBe("2222.10.00");
  });
  it("chỉ số: mặc định không dùng dòng có cờ để tính giá; bật tùy chọn để tính trên mọi dòng", () => {
    const e3 = build({ priceBandFactor: 2 });         // khoảng hẹp ⇒ có dòng bị gắn cờ giá/tấn phi lý
    const T = e3.results.metrics.years["2024"].total;
    expect(T.flagInsane).toBeGreaterThan(0);
    expect(T.price.count).toBe(T.priceClean.count);
    e3.updateSettings({ priceStatsIncludeFlagged: true });
    e3.runStep("metrics");
    const T2 = e3.results.metrics.years["2024"].total;
    expect(T2.price.count).toBe(T2.priceAll.count);
    expect(T2.price.count).toBeGreaterThan(T.price.count);
    expect(T2.qty).toBe(T.qty);
  });
  it("hồ sơ lưu & áp dụng lại sản phẩm mục tiêu; hồ sơ cũ ngưỡng 30% chuyển sang ngưỡng tự động", () => {
    const p = e.buildProfile({ name: "Magie sunfat thử" });
    expect(p.formatVersion).toBe(3);
    expect(p.settings.targetProducts.map((x) => x.name)).toEqual(["Magie sunfat", "Urea"]);
    const old = normalizeProfile({ format: "chemseg-profile", formatVersion: 1, name: "Cũ", settings: { valueTolerance: 0.3, inferPackageWeight: true, detectCrossSource: true } });
    expect(old.settings.valueTolerance).toBeUndefined();
    expect(old._warnings.join(" ")).toMatch(/tự động/);
    const own = normalizeProfile({ format: "chemseg-profile", formatVersion: 1, name: "Cũ 2", settings: { valueTolerance: 0.1 } });
    expect(own.settings.valueTolerance).toBe(0.1);
    expect(own.settings.valueToleranceMode).toBe("manual");   // người dùng từng chủ động đặt ngưỡng ⇒ giữ cố định
  });
});

/* ═════════ HỒ SƠ SẢN PHẨM & TÙY BIẾN THEO Ý ĐỒ PHÂN KHÚC ═════════ */
import { readdirSync, readFileSync } from "node:fs";
import { normalizeProfile } from "../src/engine/profile.js";
import { buildKeywordSet, testKeywords } from "../src/engine/steps/keywords.js";

const fresh = () => {
  const e = new Engine();
  e.addFiles([{ name: "TongHop_GiaLap.xlsx", buffer: buildWorkbookA() }, { name: "Data2024.xlsx", buffer: buildWorkbookB() }]);
  e.confirmSources([]); e.confirmSchema();
  return e;
};
const DEF = {
  segments: [
    { name: "Phân bón", include: ["FERTILIZER", "PHAN BON", "AGRICULTURAL"], exclude: ["FEED GRADE"] },
    { name: "Công nghiệp", include: ["INDUSTRIAL", "GALVANIZ*", "TECH GRADE"] },
  ],
  exclusions: ["ZINC SULPHATE", "ZINC"],
};

describe("Hồ sơ sản phẩm", () => {
  it("mọi hồ sơ trong thư viện profiles/ (nếu có) đều hợp lệ và id không trùng", () => {
    const dir = new URL("../profiles/", import.meta.url);
    const files = readdirSync(dir).filter((f) => f.endsWith(".json"));
    const ids = new Set();
    for (const f of files) {
      const p = normalizeProfile(JSON.parse(readFileSync(new URL(f, dir), "utf8")), { origin: "library" });
      expect(ids.has(p.id)).toBe(false); ids.add(p.id);
      expect(p.segments.length).toBeGreaterThan(0);
    }
  });
  it("từ chối file không phải hồ sơ, bỏ thiết lập sai miền giá trị", () => {
    expect(() => normalizeProfile({ foo: 1 })).toThrow();
    expect(() => normalizeProfile({ format: "chemseg-profile", segments: [] })).toThrow(/tên/);
    const p = normalizeProfile({ format: "chemseg-profile", name: "X", settings: { topThreshold: 7, outlierRule: "ZZZ", iqrLog: 1, bogus: 3, priceBandMin: 500, priceBandMax: 100 } });
    expect(p.settings.topThreshold).toBeUndefined();
    expect(p.settings.outlierRule).toBeUndefined(); // tham số đã bỏ ⇒ bỏ qua, không cảnh báo
    expect(p.settings.iqrLog).toBe(true);
    expect(p.settings.priceBandMin).toBeUndefined();
    expect(p._warnings.length).toBe(3);
  });
  it("đọc được file 'Lưu cấu hình' kiểu cũ", () => {
    const p = normalizeProfile({ app: "ChemSeg Analyst", settings: { projectName: "Urea", topThreshold: 0.7 }, keywords: { segments: DEF.segments, exclusions: DEF.exclusions } });
    expect(p.name).toBe("Urea"); expect(p.settings.topThreshold).toBe(0.7); expect(p.segments.length).toBe(2);
  });
  it("áp dụng hồ sơ: thiết lập = mặc định + hồ sơ (không dính hồ sơ trước), nạp phân khúc, làm mới bước bị ảnh hưởng", () => {
    const e = fresh();
    e.applyProfile({ format: "chemseg-profile", name: "A", settings: { topThreshold: 0.6, iqrLog: true }, segments: DEF.segments, exclusions: DEF.exclusions });
    expect(e.settings.topThreshold).toBe(0.6);
    expect(e.stepState("keywords")).toBe("done");
    e.runAll();
    expect(e.stepState("metrics")).toBe("done");
    const r = e.applyProfile({ format: "chemseg-profile", name: "B", settings: { rankingMetric: "volume" }, segments: [{ name: "Tất cả", include: ["MAGNESIUM"] }] });
    expect(e.settings.topThreshold).toBe(0.8);       // về mặc định
    expect(e.settings.iqrLog).toBe(false);
    expect(r.invalidatedFrom).toBe("ranking");       // A, B cùng không khai sản phẩm (LOẠI TRỪ của A không có sản phẩm để gắn); B đổi tiêu chí xếp hạng
    expect(e.stepState("ranking")).toBe("pending");
    expect(e.stepState("validate")).toBe("done");   // các bước trước không bị ảnh hưởng
    expect(e.getState().profile.name).toBe("B");
    expect(e.getState().profile.modified).toBe(false);
    e.updateSettings({ topThreshold: 0.5 });
    expect(e.getState().profile.modified).toBe(true);
    e.updateSettings({ headerLanguage: "en" });      // tùy chọn xuất file không làm "sửa" hồ sơ
  });
  it("đóng gói ⇄ áp dụng lại cho ra cùng cấu hình (gồm từ điển DN & Industry Master)", () => {
    const e = fresh();
    e.updateSettings({ targetProducts: [{ name: "Magie sunfat", include: ["MAGNESIUM SULPHATE"], exclude: [] }] });
    e.setKeywords(DEF);                               // LOẠI TRỪ của bộ phân khúc ⇒ loại trừ riêng của sản phẩm
    e.loadIndustry(buildIndustryV17(), "ind.xlsx");
    e.updateSettings({ priceBandFactor: 20, segmentBasis: "industry_first" });
    const p = e.buildProfile({ name: "Thử nghiệm", product: "MgSO4", hsCodes: ["222210"] });
    expect(p.industry.length).toBeGreaterThan(0);
    const e2 = fresh();
    e2.applyProfile(JSON.parse(JSON.stringify(p)));
    expect(e2.settings.priceBandFactor).toBe(20);
    expect(e2.settings.segmentBasis).toBe("industry_first");
    expect(e2.getKeywords().segments).toEqual(e.getKeywords().segments);
    expect(e2.getKeywords().exclusions).toEqual([]);
    expect(e2.settings.targetProducts).toEqual(e.settings.targetProducts);
    expect(e2.settings.targetProducts[0].exclude).toEqual(["ZINC SULPHATE", "ZINC"]);
    expect(e2.refs.industry.entries.length).toBe(e.refs.industry.entries.length);
    const f = X.exportProject(e);
    const e3 = fresh();
    X.importProject(e3, f.buffer);
    expect(e3.getKeywords().segments.map((s) => s.name)).toEqual(["Phân bón", "Công nghiệp"]);
  });
});

describe("Bộ phân khúc soạn trên giao diện", () => {
  it("chuẩn hóa: bỏ trống/trùng, '-' trong danh sách là loại trừ riêng, báo xung đột", () => {
    const kw = buildKeywordSet({ segments: [{ name: " A ", include: ["X", "x", "", "-Y", "Z\nW"] }, { name: "B", include: ["X"] }] });
    expect(kw.segments[0].name).toBe("A");
    expect(kw.segments[0].include).toEqual(["X", "Z", "W"]);
    expect(kw.segments[0].exclude).toEqual(["Y"]);
    expect(kw.conflicts.length).toBe(1);
    expect(() => buildKeywordSet({ segments: [{ name: "A" }, { name: "a" }] })).toThrow(/trùng/);
  });
  it("thử nhanh một mô tả", () => {
    expect(testKeywords(DEF, "Phân bón MgSO4 16%").segment).toBe("Phân bón");
    expect(testKeywords(DEF, "ZINC SULPHATE MONOHYDRATE").segment).toBe("Ngoài phạm vi sản phẩm");
  });
  it("xem trước độ phủ & gợi ý từ khóa không làm thay đổi kết quả đang có", () => {
    const e = fresh();
    e.setKeywords(DEF);
    e.runAll();
    const before = e.results.classify;
    const pv = e.previewKeywords({ segments: [{ name: "Phân bón", include: ["FERTILIZER"] }] });
    expect(pv.totals.rows).toBe(Object.values(e.results.filter.years).reduce((a, y) => a + y.kept, 0)); // chỉ dòng Clean
    expect(pv.totals.matchedRows + pv.totals.outRows + pv.totals.unRows).toBe(pv.totals.rows);
    expect(Array.isArray(pv.suggestions)).toBe(true);
    for (const s of pv.suggestions) { expect(s.term).not.toMatch(/^(KG|BAG|NET|THE)$/); expect(s.term).not.toBe("FERTILIZER"); }
    expect(e.results.classify).toBe(before);
    expect(e.stepState("metrics")).toBe("done");
  });
});

describe("Tùy biến theo ý đồ phân khúc", () => {
  const segOf = (e, yr, pred) => { const y = e.years.find((x) => x.year === yr); for (let i = 0; i < y.n; i++) if (pred(y, i)) return [y.cols.Final_Segment[i], y.cols.Segment_Method[i]]; return null; };
  it("khớp theo mã HS: từ khóa 2222* chỉ có tác dụng khi chọn 'Mô tả + mã HS'", () => {
    const e = fresh();
    e.setKeywords({ segments: [{ name: "Theo HS 2222", include: ["2222*"] }] });
    e.runAll();
    expect(e.results.classify.years["2023"].keyword).toBe(0);
    e.updateSettings({ keywordFields: "desc_hs" });
    e.runAll();
    expect(e.results.classify.years["2023"].keyword).toBe(e.years.find((y) => y.year === "2023").n);
  });
  it("ưu tiên ngành DN trước từ khóa / chỉ theo từ khóa", () => {
    const e = fresh();
    e.setKeywords(DEF);
    for (const s of ["quality", "identify", "entity", "backfill", "units", "validate", "filter", "ranking"]) e.runStep(s);
    e.loadIndustry(buildIndustryV17(), "ind.xlsx");
    e.runAll();
    const kwFirst = e.results.classify.years["2023"];
    e.updateSettings({ segmentBasis: "industry_first" });
    e.runAll();
    const indFirst = e.results.classify.years["2023"];
    expect(indFirst.industry).toBeGreaterThanOrEqual(kwFirst.industry);
    expect(indFirst.keyword + indFirst.industry).toBe(kwFirst.keyword + kwFirst.industry);
    e.updateSettings({ segmentBasis: "keyword_only" });
    e.runAll();
    expect(e.results.classify.years["2023"].industry).toBe(0);
    e.updateSettings({ segmentBasis: "industry_only" });
    e.runAll();
    const io = e.results.classify.years["2023"];
    expect(io.keyword).toBe(0);
    expect(io.dropped).toBe(kwFirst.dropped);         // dòng loại ở bước 8 (Q2) không phụ thuộc cách phân loại
  });
  it("hệ số khoảng giá k: k nhỏ ⇒ khoảng hẹp hơn, nhiều cờ hơn; k ngoài [2 ; 31] bị từ chối", () => {
    const e = fresh();
    e.setKeywords(DEF);
    e.runAll();
    const k30 = e.results.filter.years["2024"].insane;
    expect(e.results.filter.price.factor).toBe(30);
    e.updateSettings({ priceBandFactor: 2 });
    e.runAll();
    expect(e.results.filter.price.factor).toBe(2);
    expect(e.results.filter.years["2024"].insane).toBeGreaterThan(k30);
    expect(() => e.updateSettings({ priceBandFactor: 40 })).toThrow(/từ 2 đến 31/);
    expect(e.settings.priceBandFactor).toBe(2);
  });
});

/* ═════════ NHIỀU NĂM & NĂM CHƯA TRỌN (vd 2020 – T10/2026) ═════════ */
import { PERIOD, queryRanking } from "../src/engine/views.js";
import { parseDate, detectDateOrder } from "../src/engine/numbers.js";

describe("Nhiều năm trong một sheet & năm chưa trọn", () => {
  let e;
  beforeAll(() => {
    e = new Engine();
    e.addFiles([{ name: "DuLieu_TongHop.xlsx", buffer: buildMultiYearWorkbook() }]);
  });
  it("nhận ra sheet chứa 2020–2026 và đề xuất tách theo cột ngày", () => {
    const s = e.sourceSummary()[0];
    expect(s.year).toBe("__date");
    expect(s.include).toBe(true);
    expect(s.split.years.map((x) => x.year)).toEqual(["2020", "2021", "2022", "2023", "2024", "2025", "2026"]);
    expect(s.split.invalid).toBe(3);
  });
  it("tách đúng số dòng từng năm, báo dòng không đọc được ngày", () => {
    const r = e.confirmSources([]);
    expect(e.years.map((y) => y.year)).toEqual(["2020", "2021", "2022", "2023", "2024", "2025", "2026"]);
    expect(e.years.find((y) => y.year === "2021").n).toBe(72);
    expect(e.years.find((y) => y.year === "2026").n).toBe(60);
    expect(r.dropped[0].rows).toBe(3);
    // số dòng Excel gốc được giữ để truy vết
    expect(e.years[0].rowNum[0]).toBe(2);
  });
  it("nhận biết năm chưa đủ 12 tháng và gắn nhãn", () => {
    e.confirmSchema();
    const st = e.getState();
    expect(st.years.find((y) => y.year === "2026").label).toBe("2026 (T1–T10)");
    expect(st.years.find((y) => y.year === "2025").label).toBe("2025");
    expect(st.years.find((y) => y.year === "2026").coverage.lastMonth).toBe(10);
    expect(st.period).toBe("2020 – T10/2026");
  });
  it("xếp hạng cả giai đoạn & xuất file có sheet cả giai đoạn", () => {
    e.setKeywords({ segments: [{ name: "Phân bón", include: ["FERTILIZER"] }, { name: "Công nghiệp", include: ["TECHNICAL GRADE"] }] });
    e.runAll();
    expect(e.stepState("metrics")).toBe("done");
    const per = e.rankings.period.P_ALL;
    const sumYears = e.years.reduce((a, y) => a + e.rankings.years[y.year].P_ALL.total, 0);
    expect(per.total).toBeCloseTo(sumYears, 6);
    const q = queryRanking(e, { year: PERIOD, scope: "P_ALL" });
    expect(q.rows.length).toBe(4);
    const wb = XLSX.read(new Uint8Array(X.buildResearchWorkbook(e, "P_ALL").buffer), { type: "array" });
    expect(wb.SheetNames).toContain("Cả giai đoạn");
    expect(wb.SheetNames.length).toBe(8);
    const a = XLSX.read(new Uint8Array(X.buildAuditWorkbook(e).buffer), { type: "array" });
    const ov = XLSX.utils.sheet_to_json(a.Sheets["01_Tổng quan"], { header: 1 });
    expect(ov[0]).toContain("2026 (T1–T10)");
    const guide = XLSX.utils.sheet_to_json(a.Sheets["00_Hướng dẫn"], { header: 1 }).map((r) => r.join(" ")).join("\n");
    expect(guide).toMatch(/2020 – T10\/2026/);
  });
});

describe("Đọc ngày & file CSV", () => {
  it("xác định thứ tự ngày/tháng theo cả cột", () => {
    expect(detectDateOrder(["01/13/2024", "02/02/2024"])).toBe("mdy");
    expect(detectDateOrder(["13/01/2024", "02/02/2024"])).toBe("dmy");
    expect(parseDate("02/03/2024", "mdy").toISOString().slice(0, 10)).toBe("2024-02-03");
    expect(parseDate("02/03/2024").toISOString().slice(0, 10)).toBe("2024-03-02");
    expect(parseDate(20240315).toISOString().slice(0, 10)).toBe("2024-03-15");
    expect(parseDate("T10/2026").toISOString().slice(0, 10)).toBe("2026-10-01");
    expect(parseDate(2024)).toBeNull();
  });
  it("CSV ngày kiểu Mỹ (tháng/ngày) vẫn tách năm & tính kỳ đúng", () => {
    const rows = buildMultiYearRows({ from: 2024, toYear: 2025, toMonth: 9, perMonth: 3, dateFormat: "mdy" });
    const csv = "\uFEFF" + [HEADERS, ...rows].map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const e = new Engine();
    e.addFiles([{ name: "export.csv", buffer: new TextEncoder().encode(csv).buffer }]);
    expect(e.sourceSummary()[0].year).toBe("__date");
    e.confirmSources([]); e.confirmSchema();
    expect(e.years.map((y) => y.year)).toEqual(["2024", "2025"]);
    expect(e.getState().years[1].label).toBe("2025 (T1–T9)");
    e.runStep("quality"); e.runStep("identify");
    expect(e.results.quality.years["2025"].date.order).toBe("mdy");
    // số trong CSV giữ dạng chữ nhưng vẫn đọc được
    e.runStep("entity"); e.runStep("backfill");
    expect(e.years[0].cols.TotalValue_Clean[0]).toBeGreaterThan(0);
  });
  it("sheet mang tên năm, chỉ vài dòng ngày lệch năm ⇒ giữ theo tên sheet (không tách)", () => {
    const rows = buildMultiYearRows({ from: 2023, toYear: 2023, toMonth: 12, perMonth: 4 });
    rows[0][1] = "2022-12-30";
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([HEADERS, ...rows]), "2023");
    const e = new Engine();
    e.addFiles([{ name: "x.xlsx", buffer: XLSX.write(wb, { type: "array", bookType: "xlsx" }) }]);
    const s = e.sourceSummary()[0];
    expect(s.year).toBe("2023");
    expect(s.note).toMatch(/tên trang tính/);
  });
});

/* ═════════ LUỒNG LỌC MỚI: BƯỚC 4 NHẬN DIỆN (Q0) · Q2 THEO TỪ KHÓA LOẠI TRỪ RIÊNG · NGƯỠNG LỆCH · GIÁ/TẤN (yêu cầu mục 8) ═════════
   Q2 không đối chiếu mã HS (quyết định của nhóm dự án): dòng dính từ khóa loại trừ của mọi sản phẩm đã nhận diện ⇒ loại.
   Sản phẩm hư cấu (Urê, Magie sunfat), mã HS giả lập. */
import { shortExclusionWarnings } from "../src/engine/steps/targets.js";
import { autoTolerance as autoTol } from "../src/engine/steps/prep.js";

const URE = { name: "Urê", include: ["UREA", "URE"], exclude: ["UREA FORMALDEHYDE", "PHAN NPK"] };
const MGSO4 = { name: "Magie sunfat", include: ["MAGNESIUM SULPHATE", "MGSO4"], exclude: ["THUOC TIEM"] };
let dayNo = 0;
const ROW = (desc, hs, tv = 3500, up = 350, q = 10, unit = "TNE") => {
  dayNo++;
  const d = `2024-${String(1 + (dayNo % 12)).padStart(2, "0")}-${String(1 + (dayNo % 27)).padStart(2, "0")}`;
  return ["Vietnam", d, hs, desc, "NHA CUNG CAP DEMO " + dayNo, "CONG TY TNHH DEMO", "CHINA", "VIETNAM", tv, up, q, unit];
};
const engineOf = (rows, products, settings = {}) => {
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([HEADERS, ...rows]), "2024");
  const e = new Engine();
  e.addFiles([{ name: "luong_moi.xlsx", buffer: XLSX.write(wb, { type: "array", bookType: "xlsx" }) }]);
  e.confirmSources([]); e.confirmSchema();
  e.updateSettings({ targetProducts: products, ...settings });
  e.skipStep("keywords");
  e.runAll();
  return e;
};

describe("Luồng lọc mới — bảng T1–T14", () => {
  const rows = [
    ROW("Urea 46% hạt đục", "11111000"),                          // T1
    ROW("UREA FORMALDEHYDE RESIN", "33331000"),                   // T2
    ROW("UREA FORMALDEHYDE RESIN", "11112000"),                   // T3
    ROW("UREA FORMALDEHYDE RESIN", null),                         // T4
    ROW("UREA FORMALDEHYDE RESIN", "11"),                         // T5
    ROW("Phân NPK có urê", "11111000"),                           // T6
    ROW("UREA FORMALDEHYDE + MGSO4", "22221000"),                 // T7
    ROW("MGSO4 thuốc tiêm", "22221000"),                          // T8
    ROW("Bao bì đóng gói", "11111000"),                           // T9
    ROW(null, "11111000"),                                        // T10 mô tả trống
    ROW("Urea 46%", "11111000", 0, 0, 0),                         // T11
    ROW("Bao bì", null, 0, 0, 0),                                 // T12
    ROW("UREA FORMALDEHYDE", "33331000", 1000, 700, 10),          // T13 lệch 600%
    ROW("PURE WATER", "11111000"),                                // T14
  ];
  let e, y;
  beforeAll(() => { e = engineOf(rows, [URE, MGSO4]); y = e.years[0]; });
  const ER = (t) => y.cols.Exclusion_Reason[t - 1];
  const Q0 = "Q0 - Không nhận diện được sản phẩm", Q1 = "Q1 - Trống cả ba giá trị gốc", Q2 = "Q2 - Ngoài phạm vi nghiên cứu";

  it("bước 4 chạy trước bước 5; dòng Q0 vẫn có mặt và vẫn được xử lý ở bước 5–8", () => {
    expect(STEPS.findIndex((s) => s.id === "identify")).toBeLessThan(STEPS.findIndex((s) => s.id === "entity"));
    expect(y.cols.Product_Identified[8]).toBe("");                       // T9
    expect(y.cols.Purchaser_Standardize[8]).toBeTruthy();                 // bước 5
    expect(y.cols.TotalValue_Clean[8]).toBe(3500);                        // bước 6
    expect(y.cols.Unit_Status[8]).toBe("Đã quy đổi");                     // bước 7
    expect(y.cols.Value_Check[8]).toBeTruthy();                           // bước 8
    expect(y.n).toBe(14);
  });
  it("T1, T7 giữ; sản phẩm mục tiêu lấy theo kết quả Q2", () => {
    expect(ER(1)).toBe(""); expect(y.cols.Target_Product[0]).toBe("Urê");
    expect(ER(7)).toBe(""); expect(y.cols.Target_Product[6]).toBe("Magie sunfat");
    expect(y.cols.Product_Identified[6]).toBe("Urê: UREA; Magie sunfat: MGSO4");
    expect(y.cols.Scope_Note[6]).toBe("");
  });
  it("T2–T6, T8, T13: loại Q2 theo từ khóa loại trừ riêng, không xét mã HS", () => {
    for (const t of [2, 3, 4, 5, 6, 8, 13]) expect(ER(t)).toBe(Q2);
    expect(y.cols.Scope_Note[1]).toBe('Urê: từ khóa "UREA FORMALDEHYDE"');
    expect(y.cols.Scope_Note[2]).toBe(y.cols.Scope_Note[1]);              // T3: mã HS khác nhưng kết quả như T2
    expect(y.cols.Scope_Note[5]).toBe('Urê: từ khóa "PHAN NPK"');
    expect(y.cols.Scope_Note[7]).toBe('Magie sunfat: từ khóa "THUOC TIEM"');
  });
  it("T9, T10, T12, T14: loại Q0 (T12 là Q0, không phải Q1; URE so theo ranh giới từ nên PURE không khớp)", () => {
    for (const t of [9, 10, 12, 14]) expect(ER(t)).toBe(Q0);
    expect(ER(11)).toBe(Q1);
  });
  it("không quy tắc nào ghi đè lý do loại trước đó; Q0/Q2 ⇒ Ngoài phạm vi sản phẩm ở bước phân loại", () => {
    const F = e.results.filter.years["2024"];
    expect([F.Q0, F.Q1, F.Q2, F.Q3, F.Q4, F.kept]).toEqual([4, 1, 7, 0, 0, 2]);
    expect(ER(13)).toBe(Q2);                                              // lệch 600% nhưng Q2 đứng trước Q3
    expect(y.cols.Value_Check[12]).toBe("Lệch vượt ngưỡng");
    for (const t of [2, 9]) expect(y.cols.Final_Segment[t - 1]).toBe("Ngoài phạm vi sản phẩm");
    expect(y.cols.Final_Segment[0]).not.toBe("Ngoài phạm vi sản phẩm");
  });
  it("chưa khai sản phẩm: mọi dòng coi như đã nhận diện, Q0 và Q2 không áp dụng", () => {
    const e0 = engineOf(rows, []);
    const F = e0.results.filter.years["2024"];
    expect([F.Q0, F.Q2]).toEqual([0, 0]);
    expect(e0.results.identify.active).toBe(false);
  });
  it("sửa từ khóa loại trừ chỉ làm mới từ bước 9; sửa từ khóa nhận diện làm mới từ bước 4", () => {
    const e2 = engineOf(rows, [URE, MGSO4]);
    let r = e2.updateSettings({ targetProducts: [{ ...URE, exclude: ["UREA FORMALDEHYDE"] }, MGSO4] });
    expect(r.invalidatedFrom).toBe("filter");
    expect(e2.stepState("entity")).toBe("done");
    r = e2.updateSettings({ targetProducts: [{ ...URE, include: ["UREA"] }, MGSO4] });
    expect(r.invalidatedFrom).toBe("identify");
  });
});

describe("Ngưỡng lệch chỉ ước lượng trên dòng đã nhận diện (4.4)", () => {
  const ure = Array.from({ length: 30 }, (_, k) => { const d = 0.001 * (k + 1), up = 300 + k, q = 10; return ROW("UREA 46% PRILLED", "11111000", (up * q) / (1 + d), up, q); });
  const q0 = Array.from({ length: 30 }, (_, k) => { const d = 0.1 + 0.01 * k, up = 50 + k, q = 20; return ROW("BAO BI DONG GOI", "33331000", (up * q) / (1 + d), up, q); });
  it("ngưỡng của năm bằng đúng ngưỡng tính khi dữ liệu chỉ có 30 dòng Urê", () => {
    const both = engineOf([...ure, ...q0], [URE]), only = engineOf(ure, [URE]);
    const tb = both.results.validate.thresholds["2024"], to = only.results.validate.thresholds["2024"];
    expect(tb.threshold).toBe(to.threshold);
    expect(tb.n).toBe(30);
    expect(both.results.validate.years["2024"].q0Checked).toBe(30);
    // nếu tính cả dòng Q0 thì ngưỡng khác hẳn ⇒ phép thử có ý nghĩa
    const all = [...both.years[0].cols.Value_Check_Diff].filter((d) => d >= 0);
    expect(autoTol(all).threshold).not.toBe(to.threshold);
    expect(both.results.filter.years["2024"].Q0).toBe(30);
  });
});

describe("Giá tham chiếu & cờ giá/tấn phi lý trên Clean, riêng từng sản phẩm (4.6)", () => {
  const test = [0.574, 19, 20, 17000, 17300, 574000];
  const rows = [
    ...Array.from({ length: 6 }, (_, k) => ROW(`UREA 46% PRILLED LOT ${k}`, "11111000", 574 * 2000, 574, 2000)),
    ...test.map((p, k) => ROW(`UREA GRANULAR MAU ${k}`, "11111000", p, p, 1)),
    ROW("UREA 46% BO SUNG", "11111000", null, 5000000, 10),               // trị giá trống ⇒ bổ sung ở bước 6 (trọng số 50 triệu)
    ROW("BAO BI DONG GOI", "33331000", 100000000, 1000000, 100),          // Q0
    ROW("UREA FORMALDEHYDE RESIN", "33331000", 900000000, 9000000, 100),  // Q2
    ROW("UREA 46% 50KG BAG", "11111000", 50, 0.5, 100, "BAG"),            // không quy đổi được ⇒ không kiểm tra
    ...Array.from({ length: 4 }, (_, k) => ROW(`MGSO4 99% LOT ${k}`, "22221000", 3000, 300, 10)),
    ROW("MGSO4 99% BO SUNG", "22221000", null, 3, 10),                    // bổ sung ⇒ Magie sunfat chỉ có 4 dòng đủ điều kiện
  ];
  let e, y;
  beforeAll(() => { e = engineOf(rows, [URE, MGSO4]); y = e.years[0]; });
  const PS = (desc) => { const i = y.rows.findIndex((r) => r[y.map.productDesc] === desc); return y.cols.Price_Sanity[i]; };

  it("giá tham chiếu = 574 (bỏ dòng bổ sung, dòng Q0, Q2); khoảng 19,1333… – 17.220 với k = 30", () => {
    const P = e.results.filter.price.products.find((p) => p.name === "Urê");
    expect(P.ref).toBe(574);
    expect(P.lo).toBeCloseTo(574 / 30, 10);
    expect(P.hi).toBe(17220);
    expect(P.eligible).toBe(12);
    expect(e.results.filter.price.factor).toBe(30);
  });
  it("gắn cờ 0,574; 19; 17.300; 574.000 — không gắn 20; 17.000; dòng bổ sung vẫn bị gắn cờ", () => {
    [0, 1, 4, 5].forEach((k) => expect(PS(`UREA GRANULAR MAU ${k}`)).toMatch(/phi lý/));
    [2, 3].forEach((k) => expect(PS(`UREA GRANULAR MAU ${k}`)).toBe(""));
    expect(PS("UREA 46% BO SUNG")).toMatch(/Cao phi lý/);
    expect(PS("UREA 46% PRILLED LOT 0")).toBe("");
    expect(PS("UREA 46% 50KG BAG")).toBe("");                              // đơn vị BAG không bị kiểm tra
    expect(PS("BAO BI DONG GOI")).toBe("");                                // ngoài Clean
  });
  it("sản phẩm chỉ có 4 dòng đủ điều kiện: không tính giá tham chiếu, không gắn cờ", () => {
    const M = e.results.filter.price.products.find((p) => p.name === "Magie sunfat");
    expect(M.eligible).toBe(4);
    expect(M.ref).toBeNull();
    expect(PS("MGSO4 99% BO SUNG")).toBe("");
  });
  it("cờ giá phi lý không làm đổi tổng trị giá, tổng lượng của Clean", () => {
    const on = e.results.metrics.years["2024"].total;
    expect(on.flagInsane).toBe(5);
    const off = engineOf(rows, [URE, MGSO4], { priceSanityCheck: false }).results.metrics.years["2024"].total;
    expect(off.flagInsane).toBe(0);
    expect(on.value).toBe(off.value);
    expect(on.qty).toBe(off.qty);
  });
  it("priceBandFactor: lưu được 31; từ chối 32 và 1,5", () => {
    e.updateSettings({ priceBandFactor: 31 });
    expect(e.settings.priceBandFactor).toBe(31);
    expect(() => e.updateSettings({ priceBandFactor: 32 })).toThrow();
    expect(() => e.updateSettings({ priceBandFactor: 1.5 })).toThrow();
    expect(e.settings.priceBandFactor).toBe(31);
  });
});

describe("Hồ sơ định dạng 2 → 3 và cảnh báo từ khóa loại trừ ngắn", () => {
  it("loại trừ chung gán cho mọi sản phẩm; bỏ khoảng giá thủ công; priceBandFactor = 30; có cảnh báo", () => {
    const p = normalizeProfile({ format: "chemseg-profile", formatVersion: 2, name: "Cũ v2", settings: {
      targetProducts: [{ name: "Urê", include: ["UREA"], exclude: ["UREA FORMALDEHYDE"] }, { name: "Magie sunfat", include: ["MGSO4"], exclude: [] }],
      targetExclusions: ["BAO BI", "PALLET"], priceBandMin: 50, priceBandMax: 5000 } });
    expect(p.formatVersion).toBe(3);
    expect(p.settings.targetProducts).toEqual([
      { name: "Urê", include: ["UREA"], exclude: ["UREA FORMALDEHYDE", "BAO BI", "PALLET"] },
      { name: "Magie sunfat", include: ["MGSO4"], exclude: ["BAO BI", "PALLET"] },
    ]);
    expect(p.settings.priceBandFactor).toBe(30);
    expect(p.settings.targetExclusions).toBeUndefined();
    expect(p.settings.priceBandMin).toBeUndefined();
    const w = p._warnings.join(" | ");
    expect(w).toMatch(/định dạng cũ/);
    expect(w).toMatch(/loại trừ chung/);
    expect(w).toMatch(/khoảng giá hợp lý thủ công/);
  });
  it("từ khóa loại trừ “khô” có cảnh báo, “dạng khô” thì không", () => {
    const w1 = shortExclusionWarnings([{ name: "Urê", include: ["UREA"], exclude: ["khô"] }]);
    expect(w1.length).toBe(1);
    expect(w1[0].normalized).toBe("KHO");
    expect(shortExclusionWarnings([{ name: "Urê", include: ["UREA"], exclude: ["dạng khô"] }]).length).toBe(0);
  });
});
