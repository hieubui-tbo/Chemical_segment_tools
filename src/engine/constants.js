/* ═══════════════════════════════════════════════════════════════
   HẰNG SỐ & CẤU HÌNH MẶC ĐỊNH CỦA QUY TRÌNH
   ═══════════════════════════════════════════════════════════════ */

/** Hướng dẫn sử dụng đầy đủ (file Word trong public/, tải trực tiếp từ công cụ). */
export const GUIDE_URL = "/Huong_dan_su_dung_ChemSeg.docx";

/** Các giai đoạn của quy trình (dùng cho giao diện). */
export const PHASES = [
  { id: "A", label: "Chuẩn bị dữ liệu", color: "#2F5BEA" },
  { id: "B", label: "Làm sạch & chuẩn hóa dữ liệu", color: "#7B3FE4" },
  { id: "C", label: "Doanh nghiệp & thị trường", color: "#D6336C" },
  { id: "D", label: "Phân khúc & giá", color: "#E8590C" },
  { id: "E", label: "Xuất & rà soát kết quả", color: "#0B8A61" },
];

/**
 * 17 bước. Bước 4 nhận diện sản phẩm (Q0) trước khâu làm sạch; giai đoạn B làm sạch (tên doanh nghiệp → số liệu → đơn vị),
 * đối chiếu, rồi lọc Full → Clean theo Q1–Q4 và kiểm tra giá/tấn trên Clean. Các bước phân tích (xếp hạng, phân loại,
 * IQR, chỉ số) chỉ dùng dòng Clean.
 * optional: bước có thể bỏ qua.  noRun: bước không cần chạy (xem/tải kết quả).
 */
export const STEPS = [
  { id: "upload",   no: 1,  phase: "A", label: "Tải dữ liệu",               short: "Tải dữ liệu" },
  { id: "schema",   no: 2,  phase: "A", label: "Ánh xạ cột",                short: "Ánh xạ cột" },
  { id: "quality",  no: 3,  phase: "A", label: "Kiểm tra chất lượng",       short: "Chất lượng" },
  { id: "identify", no: 4,  phase: "A", label: "Nhận diện sản phẩm",        short: "Nhận diện sản phẩm" },
  { id: "entity",   no: 5,  phase: "B", label: "Chuẩn hóa doanh nghiệp",    short: "Chuẩn hóa doanh nghiệp" },
  { id: "backfill", no: 6,  phase: "B", label: "Bổ sung số liệu thiếu",     short: "Bổ sung số liệu" },
  { id: "units",    no: 7,  phase: "B", label: "Quy đổi đơn vị về tấn",     short: "Quy đổi đơn vị" },
  { id: "validate", no: 8,  phase: "B", label: "Đối chiếu giá trị",         short: "Đối chiếu giá trị" },
  { id: "filter",   no: 9,  phase: "B", label: "Lọc dữ liệu (Full → Clean) và kiểm tra giá/tấn", short: "Lọc dữ liệu" },
  { id: "ranking",  no: 10, phase: "C", label: "Xếp hạng nhóm doanh nghiệp Top", short: "Xếp hạng Top" },
  { id: "industry", no: 11, phase: "C", label: "Gán ngành (Industry Master)", short: "Gán ngành", optional: true },
  { id: "keywords", no: 12, phase: "D", label: "Bộ từ khóa phân khúc",      short: "Bộ từ khóa", optional: true },
  { id: "classify", no: 13, phase: "D", label: "Phân loại phân khúc",       short: "Phân loại" },
  { id: "iqr",      no: 14, phase: "D", label: "Lọc giá trị ngoại lai IQR",          short: "Ngoại lai IQR" },
  { id: "metrics",  no: 15, phase: "D", label: "Chỉ số phân khúc",          short: "Chỉ số phân khúc" },
  { id: "export",   no: 16, phase: "E", label: "Xuất kết quả",              short: "Xuất kết quả", noRun: true },
  { id: "review",   no: 17, phase: "E", label: "Rà soát dữ liệu sau xử lý", short: "Rà soát sau xử lý", noRun: true },
];
export const STEP_INDEX = Object.fromEntries(STEPS.map((s, i) => [s.id, i]));

/** Trường dữ liệu cần ánh xạ. */
export const SCHEMA_FIELDS = [
  { key: "dataSource",    label: "Nguồn dữ liệu",         optional: true,
    aliases: ["data source", "source", "nguon du lieu", "nguon", "data provider", "database"] },
  { key: "hsCode",        label: "Mã HS",                 optional: true,
    aliases: ["hs code", "hscode", "hs", "ma hs", "hs code 8", "tariff code", "commodity code"] },
  { key: "date",          label: "Ngày giao dịch",        optional: true,
    aliases: ["date", "ngay", "ngay thang", "transaction date", "shipment date", "arrival date", "declaration date", "invoice date", "bill date", "ngay dang ky", "ngay to khai"] },
  { key: "productDesc",   label: "Mô tả hàng hóa",
    aliases: ["product description", "product desc", "goods description", "description of goods", "commodity description", "description", "mo ta hang hoa", "mo ta", "ten hang", "hang hoa", "product", "product name", "commodity"] },
  { key: "supplier",      label: "Nhà cung cấp (bên bán)",
    aliases: ["supplier", "exporter", "shipper", "seller", "vendor", "nha cung cap", "doanh nghiep xuat khau", "ben ban", "nguoi xuat khau", "supplier name", "exporter name", "shipper name"] },
  { key: "purchaser",     label: "Người mua (bên mua)",
    aliases: ["purchaser", "importer", "buyer", "consignee", "nguoi mua", "doanh nghiep nhap khau", "ben mua", "nguoi nhap khau", "importer name", "buyer name", "consignee name", "purchaser name"] },
  { key: "countryOrigin", label: "Nước xuất xứ",
    aliases: ["country of origin", "origin country", "nuoc xuat xu", "xuat xu", "country origin", "origin", "exporting country", "export country", "supplier country", "shipper country"] },
  { key: "purchCountry",  label: "Nước nhập khẩu (bên mua)",
    aliases: ["purchasing country", "importing country", "import country", "destination country", "country of destination", "buyer country", "importer country", "consignee country", "nuoc nhap khau", "destination"] },
  { key: "unitPrice",     label: "Đơn giá",
    aliases: ["unit price", "price per unit", "unit price usd", "don gia", "gia don vi", "unit value", "price"] },
  { key: "totalValue",    label: "Trị giá",
    aliases: ["total value", "value usd", "total value usd", "total amount", "tri gia", "tong tri gia", "tri gia usd", "amount usd", "value", "amount", "cif value", "fob value"] },
  { key: "quantity",      label: "Khối lượng / Số lượng",
    aliases: ["quantity", "qty", "volume", "khoi luong", "so luong", "luong", "net weight", "weight"] },
  { key: "unit",          label: "Đơn vị tính",
    aliases: ["unit", "uom", "unit of measure", "unit of measurement", "quantity unit", "qty unit", "don vi tinh", "don vi", "dvt"] },
];
export const REQUIRED_FIELDS = SCHEMA_FIELDS.filter((f) => !f.optional).map((f) => f.key);

/** Cấu hình mặc định — mọi tham số logic đều điều chỉnh được trên giao diện. */
export const DEFAULT_SETTINGS = {
  projectName: "Du_an",
  // Bước 4 — Nhận diện sản phẩm (tên + từ khóa nhận diện) · bước 9 — Q2 (từ khóa loại trừ riêng của từng sản phẩm)
  targetProducts: [],        // [{ name, include: [từ khóa nhận diện], exclude: [từ khóa loại trừ] }]
  // Bước 5
  supplierGroupByCountry: false,
  fuzzyEnabled: true,
  fuzzyThreshold: 0.90,
  customPlaceholders: [],
  nameCase: "title",
  // Bước 7 — chỉ quy đổi khi đơn vị là đơn vị khối lượng cụ thể (từ điển hoặc người dùng đặt hệ số), không suy luận từ mô tả
  unitFactors: {},           // { "TON": 1, "LTR": 0.0012, ... } ghi đè theo đơn vị chuẩn hóa; null = không quy đổi
  // Bước 8 (dùng cho quy tắc Q3 ở bước 9)
  valueToleranceMode: "auto", // "auto" = ngưỡng lệch tính từ phân bố độ lệch của từng năm · "manual" = dùng valueTolerance cho mọi năm
  valueTolerance: 0.05,       // ngưỡng cố định khi chọn "manual" (và khi dữ liệu quá ít để tự tính)
  // Bước 9 — Lọc dữ liệu (Full → Clean) và kiểm tra giá/tấn
  sourcePriority: [],        // thứ tự ưu tiên nguồn dữ liệu cho Q4 (nguồn chưa liệt kê xếp theo mặc định)
  q4IgnoreColumns: [],       // cột gốc bỏ qua khi so trùng Q4 (mặc định so mọi cột gốc trừ cột Nguồn)
  priceSanityCheck: true,    // gắn cờ giá/tấn phi lý (nghi sai đơn vị) trên Clean: dòng vẫn ở Clean, không dùng tính giá
  priceBandFactor: 30,       // k: khoảng giá hợp lý = giá tham chiếu ÷ k đến × k (2 ≤ k ≤ 31)
  // Bước 10
  topThreshold: 0.80,
  rankingMetric: "value",    // "value" (USD) | "volume" (tấn)
  // Bước 11
  industryApplyScope: "all", // "all" | "top"
  // Bước 13
  keywordMatchMode: "word",  // "word" | "substring"
  keywordFields: "desc",     // "desc" (mô tả) | "desc_hs" (mô tả + mã HS — dùng được từ khóa dạng 1111*)
  segmentBasis: "keyword_first", // "keyword_first" | "industry_first" | "keyword_only" | "industry_only"
  // Bước 14
  iqrMinN: 4,
  iqrMultiplier: 1.5,
  iqrLog: false,
  // Bước 15
  priceStatsIncludeFlagged: false, // false = dòng ngoại lai IQR / giá phi lý không dùng tính giá (vẫn cộng lượng & trị giá)
  // Bước 16
  headerLanguage: "vi",      // "vi" | "en"
  exportFullSheet: true,     // kèm trang tính Full (mọi dòng) bên cạnh Clean
  exportAllOriginalColumns: true,
};

/** Tham số đã bỏ — hồ sơ cũ có các khóa này thì bỏ qua (khoảng giá thủ công và loại trừ chung được báo khi đọc hồ sơ). */
export const LEGACY_SETTINGS = new Set(["inferPackageWeight", "detectCrossSource", "excludeCrossSourceDup", "outlierRule", "excludeDuplicates", "exportAfterSheet", "priceBandMin", "priceBandMax", "targetExclusions"]);

/** Tham số nào thuộc bước nào — đổi tham số sẽ làm các bước từ đó trở đi cần chạy lại.
 *  targetProducts: đổi tên/từ khóa nhận diện ⇒ từ bước 4; chỉ đổi từ khóa loại trừ ⇒ từ bước 9 (xử lý trong Engine.updateSettings). */
export const SETTING_STEP = {
  targetProducts: "identify",
  supplierGroupByCountry: "entity", fuzzyEnabled: "entity", fuzzyThreshold: "entity", customPlaceholders: "entity", nameCase: "entity",
  unitFactors: "units",
  valueTolerance: "validate", valueToleranceMode: "validate",
  sourcePriority: "filter", q4IgnoreColumns: "filter", priceSanityCheck: "filter", priceBandFactor: "filter",
  topThreshold: "ranking", rankingMetric: "ranking",
  industryApplyScope: "industry",
  keywordMatchMode: "classify", keywordFields: "classify", segmentBasis: "classify",
  iqrMinN: "iqr", iqrMultiplier: "iqr", iqrLog: "iqr",
  priceStatsIncludeFlagged: "metrics",
  headerLanguage: null, exportFullSheet: null, exportAllOriginalColumns: null, projectName: null,
};

/** Thiết lập KHÔNG thuộc hồ sơ sản phẩm (tùy chọn hiển thị/xuất file của từng người). */
export const NON_PROFILE_SETTINGS = new Set(["headerLanguage", "exportFullSheet", "exportAllOriginalColumns"]);

/** Cách xác định phân khúc cuối cùng (bước 13) — theo ý đồ phân khúc của người nghiên cứu. */
export const SEGMENT_BASIS = {
  keyword_first: { label: "Từ khóa trước, ngành doanh nghiệp dự phòng", order: "Từ khóa → Ngành của doanh nghiệp → Chưa phân loại" },
  industry_first: { label: "Ngành doanh nghiệp trước, từ khóa dự phòng", order: "Ngành của doanh nghiệp → Từ khóa → Chưa phân loại" },
  keyword_only: { label: "Chỉ theo từ khóa (mô tả hàng hóa)", order: "Từ khóa → Chưa phân loại" },
  industry_only: { label: "Chỉ theo ngành của doanh nghiệp mua", order: "Ngành của doanh nghiệp → Chưa phân loại" },
};

export const LABELS = {
  YES: "Có", NO: "Không",
  UNIDENTIFIED: "[Không xác định]",
  CONF: { EXACT: "Chính xác", HIGH: "Cao", MEDIUM: "Trung bình", LOW: "Thấp", NA: "—" },
  REVIEW: { AUTO: "Tự động chấp nhận", REVIEW: "Cần rà soát", CONFIRMED: "Đã xác nhận (từ điển)", EXCLUDED: "Loại trừ (không xác định)" },
};

export const CONF_RANK = { "Chính xác": 4, "Cao": 3, "Trung bình": 2, "Thấp": 1 };

/** Cách xác định ngưỡng lệch ở bước 8 (quy tắc Q3). */
export const TOL_HOW = { GAP: "Khoảng trống tự nhiên", FENCE: "Rào IQR (Q3 + 1,5 × IQR)", FLOOR: "Tối thiểu (làm tròn)", CAP: "Tối đa", POOLED: "Dùng chung mọi năm (năm ít dữ liệu)", MANUAL: "Cố định (người dùng đặt)", FALLBACK: "Cố định (không đủ dữ liệu để tự tính)" };
