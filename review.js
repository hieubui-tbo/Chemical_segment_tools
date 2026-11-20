/* ═══════════════════════════════════════════════════════════════
   BƯỚC 16 — RÀ SOÁT DỮ LIỆU SAU XỬ LÝ
   Hướng dẫn nhóm nghiên cứu rà soát bộ dữ liệu đã xử lý theo thiết kế Full → Clean:
     · dòng công cụ đã loại khỏi Clean ở bước 8 (Q1–Q4) — kiểm tra quy tắc không loại nhầm;
     · dòng vẫn ở Clean nhưng không dùng tính giá (cờ giá phi lý, ngoại lai IQR, không quy đổi được về tấn…);
     · dòng ở Clean cần ghi chú hoặc rà soát thêm; các cặp cột cần đối chiếu chéo.
   Mỗi trường hợp có hàm nhận diện trên từng dòng ⇒ thống kê số dòng/trị giá và xuất tệp rà soát.
   ═══════════════════════════════════════════════════════════════ */
import { LABELS } from "./constants.js";
import { UNCLASSIFIED, IQ } from "./steps/price.js";
import { SEG_CONSIST } from "./steps/classify.js";
import { ruleOf, SUSPECT_PREFIX, UNIT_FINAL_TON } from "./steps/filter.js";
import { normText } from "./text.js";

/** Ba mức xử lý. */
export const REVIEW_TIERS = {
  DROP: { id: "DROP", label: "Đã loại khỏi Clean", tone: "bad", desc: "Công cụ đã loại ở bước 8 theo quy tắc Q1–Q4. Dòng vẫn nằm ở sheet Full (Giữ lại sau lọc = Không, kèm Lý do loại) để truy vết. Chỉ cần kiểm tra quy tắc không loại nhầm." },
  PARTIAL: { id: "PARTIAL", label: "Trong Clean, không dùng tính giá", tone: "warn", desc: "Dòng vẫn nằm trong Clean và được cộng vào số dòng, trị giá (và lượng nếu quy đổi được). Không dùng tính giá bình quân, trung vị — hoặc không có lượng tấn." },
  NOTE: { id: "NOTE", label: "Trong Clean, ghi chú hoặc rà soát thêm", tone: "info", desc: "Dữ liệu dùng được. Chỉ cần xác minh thông tin hoặc ghi chú hạn chế trong báo cáo." },
};

/** Cách công cụ xử lý trường hợp đó. */
export const REVIEW_MODE = { AUTO: "Công cụ đã tự loại", FLAG: "Công cụ gắn cờ", DECIDE: "Nhóm cần quyết định", NOTE: "Chỉ ghi chú" };

const ACC = (y, k) => y.cols[k];
const T = (v) => (v === null || v === undefined ? "" : String(v));
const kept = (c, i) => !c.FI || c.FI[i] === LABELS.YES;

/** Danh sách trường hợp — thứ tự = thứ tự ưu tiên rà soát. */
export const REVIEW_CASES = [
  {
    id: "R01", tier: "DROP", mode: "AUTO", short: "Q1 Trong gia tri",
    title: "Q1 — Trống cả ba giá trị gốc",
    filter: "Lý do loại = “Q1 - Trống cả ba giá trị gốc”",
    check: "Đơn giá · Trị giá · Lượng (cột gốc) · Nguồn dữ liệu",
    action: "Dòng không có thông tin giá trị nào ⇒ giữ quyết định loại. Nhiều dòng của cùng một nguồn rơi vào đây ⇒ kiểm tra lại ánh xạ cột số ở bước 2.",
    test: (c, i) => ruleOf(c.ER?.[i]) === "Q1",
  },
  {
    id: "R02", tier: "DROP", mode: "AUTO", short: "Q2 Ngoai san pham",
    title: "Q2 — Không phải sản phẩm mục tiêu",
    filter: "Lý do loại = “Q2 - Không phải sản phẩm mục tiêu”",
    check: "Mô tả hàng hóa · từ khóa nhận diện và loại trừ của sản phẩm mục tiêu (bước 8)",
    action: "Đọc nhanh các mô tả trị giá lớn. Là sản phẩm mục tiêu bị bỏ sót (cách viết khác, ngôn ngữ khác) ⇒ thêm từ khóa nhận diện ở bước 8. Bị loại do từ khóa loại trừ bắt nhầm ⇒ sửa từ khóa loại trừ rồi chạy lại.",
    test: (c, i) => ruleOf(c.ER?.[i]) === "Q2",
  },
  {
    id: "R03", tier: "DROP", mode: "AUTO", short: "Q3 Lech gia tri",
    title: "Q3 — Đơn giá × Lượng không khớp Trị giá",
    filter: "Lý do loại = “Q3 - Đơn giá × Lượng không khớp Trị giá”",
    check: "Đơn giá · Lượng · Trị giá (cột gốc) · Tỷ lệ lệch giá trị · Đơn vị · Nguồn dữ liệu",
    action: "Tỷ số (Đơn giá × Lượng) ÷ Trị giá khoảng 7 thường là đơn giá ghi theo nhân dân tệ; trên 1.000 thường là lệch đơn vị. Số liệu tự mâu thuẫn ⇒ giữ quyết định loại. Ngưỡng của mỗi năm tự tính từ phân bố độ lệch (bước 7) — xem bảng ngưỡng và biểu đồ ở bước 7 nếu thấy loại quá nhiều hoặc quá ít.",
    test: (c, i) => ruleOf(c.ER?.[i]) === "Q3",
  },
  {
    id: "R04", tier: "DROP", mode: "AUTO", short: "Q4 Trung nguon",
    title: "Q4 — Trùng giữa các nguồn",
    filter: "Lý do loại = “Q4 - Trùng giữa các nguồn”",
    check: "Nguồn dữ liệu · Nghi trùng giữa các nguồn (tên nguồn và số dòng được giữ) · Nguồn - Dòng Excel",
    action: "Mở dòng được giữ để so. Hai dòng giống hệt mọi cột gốc nên gần như chắc chắn là một giao dịch. Nguồn được giữ chưa đúng ⇒ đổi thứ tự ưu tiên nguồn ở bước 8.",
    test: (c, i) => ruleOf(c.ER?.[i]) === "Q4",
  },
  {
    id: "R05", tier: "PARTIAL", mode: "FLAG", short: "Gia phi ly",
    title: "Giá/tấn phi lý — nghi sai đơn vị",
    filter: "Giữ lại sau lọc = Có và Kiểm tra giá/tấn ≠ trống",
    check: "Đơn vị gốc · Lượng (sạch) · Lượng (tấn) · Đơn giá (USD/tấn) · Đơn giá gốc quy đổi (USD/tấn) · Mô tả hàng hóa",
    action: "Không dùng tính giá; lượng vẫn cộng vào tổng — kiểm tra kỹ vì lượng sai đơn vị làm tổng lượng lệch lớn. Xác định được đơn vị đúng (vd “TNE” thực chất là kg) ⇒ sửa hệ số ở bước 6 rồi chạy lại.",
    test: (c, i) => kept(c, i) && !!c.PS?.[i],
  },
  {
    id: "R06", tier: "PARTIAL", mode: "FLAG", short: "Ngoai lai IQR",
    title: "Giá trị ngoại lai IQR",
    filter: "Giữ lại sau lọc = Có và Kiểm tra IQR = “Ngoại lai IQR”",
    check: "Đơn giá (USD/tấn) · Ngưỡng dưới/trên IQR · Phân khúc cuối cùng · Mô tả hàng hóa",
    action: "Không dùng tính giá (mặc định ở bước 14). Mô tả cho thấy hàng cấp khác (tinh khiết, đóng gói nhỏ) ⇒ cân nhắc tách phân khúc thay vì bỏ qua.",
    test: (c, i) => kept(c, i) && c.IQR?.[i] === IQ.OUT,
  },
  {
    id: "R07", tier: "PARTIAL", mode: "AUTO", short: "Khong quy doi tan",
    title: "Không quy đổi được về tấn",
    filter: "Giữ lại sau lọc = Có và Unit (final) ≠ TNE",
    check: "Unit (final) · Đơn vị gốc · Trạng thái quy đổi · Mô tả hàng hóa",
    action: "Vẫn cộng trị giá và số giao dịch; không có trong tổng lượng (tấn) và giá USD/tấn. Đơn vị là khối lượng cụ thể nhưng chưa có hệ số ⇒ đặt hệ số ở bước 6. Đơn vị đóng gói (BAG, PCS…) ⇒ công cụ không suy luận khối lượng từ mô tả.",
    test: (c, i) => kept(c, i) && c.UF && c.UF[i] !== UNIT_FINAL_TON,
  },
  {
    id: "R08", tier: "PARTIAL", mode: "AUTO", short: "Thieu tri gia",
    title: "Thiếu trị giá",
    filter: "Giữ lại sau lọc = Có và Total Value (final) trống",
    check: "Nguồn dữ liệu · Trị giá gốc · Đơn giá gốc",
    action: "Thường là nguồn vận đơn không ghi trị giá ⇒ giữ cho số giao dịch và lượng; không vào xếp hạng theo trị giá và giá bình quân. Muốn xếp hạng các nguồn này ⇒ dùng tiêu chí Khối lượng (tấn) ở bước 9.",
    test: (c, i) => kept(c, i) && c.TV && !(c.TV[i] > 0),
  },
  {
    id: "R09", tier: "NOTE", mode: "DECIDE", short: "Nghi trung nguon",
    title: "Nghi trùng giữa các nguồn — chưa loại",
    filter: "Giữ lại sau lọc = Có và Nghi trùng giữa các nguồn bắt đầu bằng “Nghi trùng”",
    check: "Nguồn dữ liệu · Ngày · Mô tả hàng hóa · Doanh nghiệp mua/bán · Lượng · Trị giá",
    action: "Giống hệt dòng ở nguồn ưu tiên nhưng số dòng hai nguồn khác nhau nên công cụ không tự loại (có thể là các lô thật). Xác định được là cùng lô ⇒ ghi chú và bỏ khi làm báo cáo; là các lô thật ⇒ giữ.",
    test: (c, i) => kept(c, i) && T(c.XD?.[i]).startsWith(SUSPECT_PREFIX),
  },
  {
    id: "R10", tier: "NOTE", mode: "DECIDE", short: "Trung lap cung nguon",
    title: "Dòng trùng lặp trong cùng nguồn",
    filter: "Giữ lại sau lọc = Có và Dòng trùng lặp = “Trùng lặp”",
    check: "Mọi cột gốc · Nguồn dữ liệu · Ngày",
    action: "Không có số tờ khai để phân biệt dòng lặp với lô thật ⇒ công cụ chỉ gắn cờ, không loại. Chỉ bỏ khi có bằng chứng nhập trùng; ghi số dòng này vào hạn chế của báo cáo.",
    test: (c, i) => kept(c, i) && !!c.DUP?.[i],
  },
  {
    id: "R11", tier: "NOTE", mode: "DECIDE", short: "Xuat xu = nhap khau",
    title: "Nước xuất xứ trùng nước nhập khẩu",
    filter: "Nước nhập khẩu (chuẩn hóa) = Nước xuất xứ (chuẩn hóa)",
    check: "Nước xuất xứ · Nước nhập khẩu · Nguồn dữ liệu · Mô tả hàng hóa",
    action: "Có thể là hàng tái nhập, hàng sản xuất trong nước hoặc ghi nhầm cột. Không phải giao dịch xuất nhập khẩu ⇒ bỏ khi làm báo cáo; ghi nhầm cột ⇒ giữ và ghi chú.",
    test: (c, i) => { if (!kept(c, i)) return false; const a = T(c.PC?.[i]), b = T(c.SC?.[i]); return !!a && a === b && !c.unknownCountry.has(a); },
  },
  {
    id: "R12", tier: "NOTE", mode: "DECIDE", short: "Ma HS ngoai ho so",
    title: "Mã HS ngoài danh sách mã HS của hồ sơ",
    filter: "Cột Mã HS không bắt đầu bằng mã HS đã khai trong hồ sơ sản phẩm",
    check: "Mã HS · Mô tả hàng hóa · Sản phẩm mục tiêu",
    action: "Q2 không dùng mã HS — dòng vẫn ở Clean vì mô tả khớp sản phẩm mục tiêu. Mô tả đúng sản phẩm ⇒ giữ, bổ sung mã HS vào hồ sơ. Mô tả là hàng khác ⇒ thêm từ khóa loại trừ ở bước 8.",
    test: (c, i) => {
      if (!kept(c, i) || !c.hsList.length || !c.hsRaw) return false;
      const h = T(c.hsRaw(i)).replace(/\D/g, "");
      return !!h && !c.hsList.some((p) => h.startsWith(p));
    },
  },
  {
    id: "R13", tier: "NOTE", mode: "NOTE", short: "DN mua khong xac dinh",
    title: "Doanh nghiệp mua không xác định",
    filter: "Doanh nghiệp mua - Tên chuẩn hóa = “[Không xác định]”",
    check: "Người mua (cột gốc) · Nguồn dữ liệu",
    action: "Giữ cho tổng thị trường; không có trong xếp hạng doanh nghiệp. Tỷ trọng trị giá trên 10% ⇒ ghi chú hạn chế trong báo cáo.",
    test: (c, i) => kept(c, i) && c.PSTD?.[i] === LABELS.UNIDENTIFIED,
  },
  {
    id: "R14", tier: "NOTE", mode: "DECIDE", short: "Nghi forwarder",
    title: "Người mua có thể là đơn vị giao nhận",
    filter: "Doanh nghiệp mua - Cờ rủi ro chứa “logistics/giao nhận”",
    check: "Doanh nghiệp mua - Tên chuẩn hóa · Người mua (cột gốc)",
    action: "Xác minh. Đúng là forwarder, hãng tàu ⇒ điền #LOAI trong tệp rà soát tên doanh nghiệp (bước 4) để bỏ khỏi xếp hạng — không xóa dòng.",
    test: (c, i) => kept(c, i) && /logistics|giao nhận/i.test(T(c.PRISK?.[i])),
  },
  {
    id: "R15", tier: "NOTE", mode: "DECIDE", short: "Gop ten can ra soat",
    title: "Gộp tên cần rà soát (doanh nghiệp thuộc Top)",
    filter: "Doanh nghiệp mua - Trạng thái rà soát = “Cần rà soát” và thuộc Top",
    check: "Người mua (cột gốc) ↔ Doanh nghiệp mua - Tên chuẩn hóa · Cách gộp · Độ tin cậy",
    action: "Gộp sai ⇒ sửa trong tệp rà soát tên doanh nghiệp (bước 4) rồi chạy lại. Gộp đúng ⇒ điền cùng tên để lần sau thành “Đã xác nhận”.",
    test: (c, i) => kept(c, i) && c.PREV?.[i] === LABELS.REVIEW.REVIEW && /Thuộc Top/.test(T(c.PTOP?.[i])),
  },
  {
    id: "R16", tier: "NOTE", mode: "DECIDE", short: "Tu khoa vs nganh",
    title: "Phân khúc theo từ khóa khác phân khúc theo ngành",
    filter: "Đối chiếu từ khóa – ngành = “Khác nhau (nên rà soát)”",
    check: "Mô tả hàng hóa · Phân khúc theo từ khóa · Phân khúc ngành · Phân khúc cuối cùng",
    action: "Quyết định theo ý đồ phân khúc (bước 12): hàng hóa ghi rõ mục đích ⇒ theo từ khóa; mô tả chung chung ⇒ theo ngành của doanh nghiệp mua.",
    test: (c, i) => kept(c, i) && c.SCON?.[i] === SEG_CONSIST.DIFF,
  },
  {
    id: "R17", tier: "NOTE", mode: "NOTE", short: "Chua phan loai",
    title: "Chưa phân loại phân khúc",
    filter: "Phân khúc cuối cùng = “Chưa phân loại”",
    check: "Mô tả hàng hóa · Ngành của doanh nghiệp mua",
    action: "Giữ. Mô tả có thông tin ⇒ bổ sung từ khóa ở bước 11; còn lại ghi tỷ trọng chưa phân loại trong báo cáo.",
    test: (c, i) => kept(c, i) && c.FS?.[i] === UNCLASSIFIED,
  },
  {
    id: "R18", tier: "NOTE", mode: "DECIDE", short: "Ngay khac nam",
    title: "Ngày giao dịch khác năm của trang tính",
    filter: "Năm của Ngày (chuẩn hóa) ≠ năm của trang tính",
    check: "Ngày (chuẩn hóa) · Nguồn - Tên trang tính",
    action: "Vài dòng sát giao thừa ⇒ giữ. Nhiều dòng ⇒ quay lại bước 1, chọn “Tách theo cột Ngày” để mỗi dòng vào đúng năm.",
    test: (c, i) => { if (!kept(c, i)) return false; const d = c.D?.[i]; return d instanceof Date && String(d.getUTCFullYear()) !== c.year; },
  },
];

/** Các cặp cột cần đối chiếu chéo sau khi xử lý. */
export const CROSS_CHECKS = [
  { a: "Đơn giá × Lượng (cột gốc)", b: "Trị giá (cột gốc)", signal: "Tỷ lệ lệch giá trị > ngưỡng của năm (tự tính từ phân bố độ lệch ở bước 7)", meaning: "Số liệu tự mâu thuẫn — đã loại theo Q3 (xem sheet Full, cột Lý do loại)" },
  { a: "Unit Price (final) × Quantity (final)", b: "Total Value (final)", signal: "Không khớp", meaning: "Không được xảy ra ở Clean — báo lại nếu thấy" },
  { a: "Đơn giá gốc quy đổi (USD/tấn)", b: "Đơn giá (USD/tấn)", signal: "Chênh nhau nhiều lần", meaning: "Cột Đơn giá gốc hoặc đơn vị tính không tin cậy — tin Đơn giá (USD/tấn) nếu nằm trong khoảng giá hợp lý" },
  { a: "Unit Price (final) khi Unit (final) = TNE", b: "Khoảng giá hợp lý · ngưỡng IQR của phân khúc (bước 13)", signal: "Ngoài khoảng / ngoại lai IQR", meaning: "Đã gắn cờ ở cột Kiểm tra giá/tấn, Kiểm tra IQR — không dùng tính giá" },
  { a: "Unit (final) ≠ TNE", b: "Đơn vị gốc · Mô tả hàng hóa", signal: "Đơn vị là khối lượng nhưng chưa quy đổi", meaning: "Đặt hệ số ở bước 6; đơn vị đóng gói (BAG, PCS…) không quy đổi" },
  { a: "Mô tả hàng hóa", b: "Sản phẩm mục tiêu · Phân khúc cuối cùng", signal: "Mô tả thuộc mặt hàng khác mà vẫn ở Clean", meaning: "Thêm từ khóa loại trừ ở bước 8" },
  { a: "Phân khúc theo từ khóa", b: "Phân khúc ngành", signal: "Đối chiếu từ khóa – ngành = Khác nhau", meaning: "Chọn lại cách xác định phân khúc ở bước 12 hoặc sửa từ khóa" },
  { a: "Tên gốc (người mua/người bán)", b: "Tên chuẩn hóa · Độ tin cậy · Cách gộp", signal: "Độ tin cậy Trung bình/Thấp, tên khác hẳn nhau", meaning: "Gộp nhầm — sửa bằng tệp rà soát tên (bước 4)" },
  { a: "Nguồn dữ liệu", b: "Nghi trùng giữa các nguồn", signal: "Có nội dung", meaning: "“Trùng với nguồn …” ⇒ đã loại (Q4); “Nghi trùng …” ⇒ vẫn ở Clean, cần xem" },
  { a: "Nước xuất xứ", b: "Nước nhập khẩu", signal: "Trùng nhau", meaning: "Tái nhập, hàng nội địa hoặc ghi nhầm cột" },
  { a: "Ngày (chuẩn hóa)", b: "Năm của trang tính", signal: "Khác năm", meaning: "Dòng có thể nằm nhầm năm — cân nhắc tách theo cột Ngày" },
];

/** Quy trình rà soát gợi ý. */
export const REVIEW_STEPS = [
  "Tải “Tệp rà soát dữ liệu” ở bước này: mỗi trường hợp một trang tính, có sẵn cột cần đối chiếu và cột “Quyết định”.",
  "Bắt đầu với nhóm “Đã loại khỏi Clean” (Q1–Q4): đọc nhanh các dòng trị giá lớn để chắc quy tắc không loại nhầm.",
  "Tiếp theo là nhóm “Trong Clean, không dùng tính giá” và các ghi chú. Ưu tiên dòng có trị giá lớn.",
  "Điền cột “Quyết định” (Giữ / Loại / Sửa) và “Ghi chú” cho từng dòng cần xử lý.",
  "Lỗi sửa được trong công cụ thì sửa tại gốc rồi chạy lại: từ khóa sản phẩm mục tiêu, thứ tự nguồn (bước 8), ngưỡng lệch (bước 7), hệ số đơn vị (bước 6), từ điển doanh nghiệp (bước 4).",
  "Dòng quyết định bỏ thêm: tra theo Nguồn - Dòng Excel trong sheet Clean rồi bỏ khỏi bộ dữ liệu báo cáo (sheet Full vẫn giữ để truy vết).",
  "Ghi vào báo cáo: số dòng và trị giá bị loại theo Q1–Q4, dòng có cờ, tỷ trọng doanh nghiệp không xác định, tỷ trọng chưa phân loại.",
];

/** Ngữ cảnh truy cập cột của một năm. */
function ctxOf(engine, y) {
  const hsList = (engine.profile?.hsCodes || []).map((h) => String(h).replace(/\D/g, "")).filter(Boolean);
  return {
    year: y.year,
    FI: ACC(y, "Final_Included"), ER: ACC(y, "Exclusion_Reason"), UF: ACC(y, "Unit_Final"),
    FS: ACC(y, "Final_Segment"), XD: ACC(y, "Cross_Source_Dup"), DUP: ACC(y, "Duplicate_Flag"), PS: ACC(y, "Price_Sanity"),
    UST: ACC(y, "Unit_Status"), TV: ACC(y, "TotalValue_Clean"), VCK: ACC(y, "Value_Check"), IQR: ACC(y, "IQR_Check"),
    PSTD: ACC(y, "Purchaser_Standardize"), PRISK: ACC(y, "Purchaser_Risk_Flag"), PREV: ACC(y, "Purchaser_Review_Status"), PTOP: ACC(y, "Purchaser_Top_Flag"),
    SCON: ACC(y, "Segment_Consistency"), D: ACC(y, "Date_Clean"), PC: ACC(y, "Purchaser_Country_Std"), SC: ACC(y, "Supplier_Country_Std"),
    hsList, hsRaw: y.map.hsCode >= 0 ? (i) => y.rows[i][y.map.hsCode] : null,
    unknownCountry: new Set(["", "Không xác định", normText("Không xác định")]),
  };
}

/** Thống kê số dòng & trị giá theo từng trường hợp (và theo năm). */
export function computeReview(engine) {
  const years = engine.years.map((y) => y.year);
  const stats = Object.fromEntries(REVIEW_CASES.map((c) => [c.id, { id: c.id, rows: 0, value: 0, years: {} }]));
  let finalExcl = { rows: 0, value: 0 }, totalRows = 0, totalValue = 0, keptRows = 0, keptValue = 0;
  for (const y of engine.years) {
    const c = ctxOf(engine, y);
    const FI = y.cols.Final_Included;
    for (const k of REVIEW_CASES) stats[k.id].years[y.year] = { rows: 0, value: 0 };
    for (let i = 0; i < y.n; i++) {
      const v = c.TV && c.TV[i] > 0 ? c.TV[i] : 0;
      totalRows++; totalValue += v;
      if (FI && FI[i] === LABELS.NO) { finalExcl.rows++; finalExcl.value += v; } else { keptRows++; keptValue += v; }
      for (const k of REVIEW_CASES) {
        if (!k.test(c, i)) continue;
        const s = stats[k.id]; s.rows++; s.value += v; s.years[y.year].rows++; s.years[y.year].value += v;
      }
    }
  }
  return {
    ready: engine.status.metrics === "done", filtered: engine.status.filter === "done",
    years, totalRows, totalValue, finalExcluded: finalExcl, kept: { rows: keptRows, value: keptValue },
    hsCodes: (engine.profile?.hsCodes || []).length,
    cases: REVIEW_CASES.map((k) => ({ ...stats[k.id], tier: k.tier, mode: k.mode })),
  };
}

/** Cột hiển thị cho mỗi dòng trong tệp rà soát. */
export function reviewRowColumns(engine, headerLabel) {
  const raw = (f) => (y, i) => (y.map[f] >= 0 ? y.rows[i][y.map[f]] : null);
  const col = (k) => (y, i) => { const a = y.cols[k]; if (!a) return null; const v = a[i]; return typeof v === "number" ? (Number.isFinite(v) ? v : null) : v instanceof Date ? v.toISOString().slice(0, 10) : v === "" ? null : v; };
  const L = (k) => headerLabel(k, "vi");
  return [
    ["Năm", (y) => y.year], [L("_Source_File"), (y, i) => y.srcNames?.[y.srcIdx?.[i]]?.file ?? null],
    [L("_Source_Sheet"), (y, i) => y.srcNames?.[y.srcIdx?.[i]]?.sheet ?? null], [L("_Source_Row"), (y, i) => y.rowNum[i]],
    ["Nguồn dữ liệu", raw("dataSource")], [L("Date_Clean"), col("Date_Clean")], ["Mã HS", raw("hsCode")], ["Mô tả hàng hóa", raw("productDesc")],
    ["Người mua (gốc)", raw("purchaser")], [L("Purchaser_Standardize"), col("Purchaser_Standardize")], [L("Purchaser_Entity_ID"), col("Purchaser_Entity_ID")], [L("Purchaser_Country_Std"), col("Purchaser_Country_Std")],
    ["Người bán (gốc)", raw("supplier")], [L("Supplier_Standardize"), col("Supplier_Standardize")], [L("Supplier_Country_Std"), col("Supplier_Country_Std")],
    ["Đơn vị (gốc)", raw("unit")], [L("Quantity_Clean"), col("Quantity_Clean")], [L("UnitPrice_Clean"), col("UnitPrice_Clean")], [L("TotalValue_Clean"), col("TotalValue_Clean")],
    [L("Quantity_MT"), col("Quantity_MT")], [L("UnitPrice_per_MT"), col("UnitPrice_per_MT")], [L("UnitPrice_Orig_per_MT"), col("UnitPrice_Orig_per_MT")],
    [L("Value_Check"), col("Value_Check")], [L("Value_Check_Diff"), col("Value_Check_Diff")], [L("Unit_Status"), col("Unit_Status")], [L("Price_Sanity"), col("Price_Sanity")],
    [L("Target_Product"), col("Target_Product")], [L("Final_Segment"), col("Final_Segment")], [L("Segment_Method"), col("Segment_Method")], [L("Keyword_Match_Detail"), col("Keyword_Match_Detail")], [L("Segment_Consistency"), col("Segment_Consistency")],
    [L("IQR_Check"), col("IQR_Check")], [L("Cross_Source_Dup"), col("Cross_Source_Dup")], [L("Duplicate_Flag"), col("Duplicate_Flag")],
    [L("Final_Included"), col("Final_Included")], [L("Exclusion_Reason"), col("Exclusion_Reason")],
    [L("UnitPrice_Final"), col("UnitPrice_Final")], [L("TotalValue_Final"), col("TotalValue_Final")], [L("Quantity_Final"), col("Quantity_Final")], [L("Unit_Final"), col("Unit_Final")],
    ["Quyết định (Giữ / Loại / Sửa)", () => null], ["Ghi chú", () => null],
  ];
}

/** Duyệt mọi dòng thuộc trường hợp `id` (tối đa `limit` dòng, ưu tiên theo thứ tự năm). */
export function rowsOfCase(engine, id, limit = 30000) {
  const k = REVIEW_CASES.find((x) => x.id === id);
  const out = [];
  for (const y of engine.years) {
    const c = ctxOf(engine, y);
    for (let i = 0; i < y.n && out.length < limit; i++) if (k.test(c, i)) out.push([y, i]);
  }
  return out;
}
