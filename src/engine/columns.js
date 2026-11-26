/* ═══════════════════════════════════════════════════════════════
   TỪ ĐIỂN CỘT KẾT QUẢ — mỗi cột tính toán có: khóa nội bộ (= tên tiếng Anh),
   nhãn tiếng Việt, bước tạo ra và mô tả cách tính. Dùng cho:
   - xuất Excel (đổi tiêu đề theo ngôn ngữ chọn)
   - sheet "Từ điển cột" trong báo cáo kiểm toán
   - dọn cột khi một bước bị chạy lại (invalidation)
   ═══════════════════════════════════════════════════════════════ */

const C = (key, vi, step, desc, type = "text") => ({ key, vi, en: key, step, desc, type });

function entityCols(P, viP, countryVi) {
  return [
    C(`${P}_Standardize`, `${viP} - Tên chuẩn hóa`, "entity", `Tên hiển thị của nhóm doanh nghiệp: chọn từ biến thể THẬT có giá trị lớn nhất (ưu tiên tên tiếng Anh), làm sạch hậu tố pháp lý. "[Không xác định]" = giá trị thay thế.`),
    C(`${P}_Entity_ID`, `${viP} - Mã nhóm doanh nghiệp`, "entity", "Mã nhóm thống nhất cho tất cả các năm; đánh số theo tổng giá trị giảm dần (…0001 = doanh nghiệp lớn nhất)."),
    C(`${P}_Match_Method`, `${viP} - Cách gộp`, "entity", "Cách các biến thể được gộp: Trùng khớp sau chuẩn hóa / Bí danh Việt–Anh / Trùng phần tên riêng / Gần đúng ký tự / Từ điển người dùng / Placeholder."),
    C(`${P}_Confidence`, `${viP} - Độ tin cậy`, "entity", "Chính xác > Cao > Trung bình > Thấp. Trung bình/Thấp luôn được đánh dấu Cần rà soát."),
    C(`${P}_Review_Status`, `${viP} - Trạng thái rà soát`, "entity", "Tự động chấp nhận / Cần rà soát / Đã xác nhận (từ điển) / Loại trừ (không xác định)."),
    C(`${P}_Risk_Flag`, `${viP} - Cờ rủi ro`, "entity", "Cảnh báo: nhiều doanh nghiệp trong một ô, tên quá ngắn, chi nhánh, có thể là doanh nghiệp logistics, gộp gần đúng…"),
    C(`${P}_Country_Std`, `${countryVi} (chuẩn hóa)`, "entity", "Tên quốc gia chuẩn (tiếng Anh) nhận diện từ tên/mã ISO2/ISO3/tên tiếng Việt."),
    C(`${P}_Continent`, `${viP} - Châu lục`, "entity", "Châu lục của quốc gia chuẩn hóa."),
    C(`${P}_Is_SEA`, `${viP} - Thuộc Đông Nam Á`, "entity", "Có / Không (11 nước ASEAN + Timor-Leste)."),
  ];
}

export const COLUMN_DEFS = [
  C("_Source_File", "Nguồn - Tên file", "upload", "Tệp gốc chứa dòng dữ liệu."),
  C("_Source_Sheet", "Nguồn - Tên trang tính", "upload", "Sheet gốc chứa dòng dữ liệu."),
  C("_Source_Row", "Nguồn - Dòng Excel", "upload", "Số dòng trong tệp Excel gốc — dùng để truy vết.", "int"),

  C("Date_Clean", "Ngày (chuẩn hóa)", "quality", "Ngày giao dịch đọc được: ngày Excel, dd/mm/yyyy hoặc mm/dd/yyyy (tự nhận theo cả cột), yyyy-mm-dd, yyyymmdd, mm/yyyy, T10/2026.", "date"),
  C("Duplicate_Flag", "Dòng trùng lặp", "quality", "\"Trùng lặp\" nếu dòng giống hệt một dòng trước đó trên mọi trường đã ánh xạ (cùng năm)."),

  C("Product_Identified", "Sản phẩm nhận diện", "identify", "Bước 4: các sản phẩm mục tiêu có từ khóa nhận diện xuất hiện trong mô tả hàng hóa, kèm từ khóa khớp đầu tiên (vd \"Urê: UREA\"). Trống ⇒ Q0 - Không nhận diện được sản phẩm. Không xét từ khóa loại trừ, không dùng mã HS."),

  C("UnitPrice_Clean", "Đơn giá (sạch)", "backfill", "Đơn giá đọc được (> 0); nếu thiếu và có Trị giá + Lượng thì = Trị giá / Lượng.", "num"),
  C("TotalValue_Clean", "Trị giá (sạch)", "backfill", "Trị giá đọc được (> 0); nếu thiếu và có Đơn giá + Lượng thì = Đơn giá × Lượng.", "num"),
  C("Quantity_Clean", "Lượng (sạch)", "backfill", "Lượng đọc được (> 0); nếu thiếu và có Trị giá + Đơn giá thì = Trị giá / Đơn giá.", "num"),
  C("Backfill_Field", "Trường được bổ sung", "backfill", "Trường được tính bổ sung (chỉ khi thiếu đúng 1 trong 3 trường)."),

  C("Value_Check", "Đối chiếu giá trị", "validate", "Hợp lệ / Lệch vượt ngưỡng / Thiếu dữ liệu / Đã bổ sung (không kiểm được). Lệch = |Đơn giá × Lượng − Trị giá| / Trị giá, tính trên giá trị gốc. Ngưỡng của năm ước lượng trên các dòng đã nhận diện được sản phẩm. Dòng lệch vượt ngưỡng bị loại ở bước 9 (Q3)."),
  C("Value_Check_Diff", "Tỷ lệ lệch giá trị", "validate", "|Đơn giá × Lượng − Trị giá| / Trị giá.", "pct"),
  C("UnitPrice_Orig_per_MT", "Đơn giá gốc quy đổi (USD/tấn)", "validate", "= Đơn giá (sạch) ÷ Hệ số quy đổi — so trực tiếp với Đơn giá (USD/tấn) = Trị giá / Lượng (tấn); chênh nhau nhiều ⇒ cột Đơn giá gốc hoặc đơn vị không tin cậy.", "num"),

  C("Unit_Std", "Đơn vị (chuẩn hóa)", "units", "Mã đơn vị sau chuẩn hóa (bỏ dấu chấm, khoảng trắng thừa…)."),
  C("Unit_Status", "Trạng thái quy đổi", "units", "Đã quy đổi / Mơ hồ – chưa quy đổi / Không phải khối lượng / Chưa có hệ số / Thiếu đơn vị / Thiếu lượng / Người dùng chọn không quy đổi. Chỉ quy đổi khi đơn vị là đơn vị khối lượng cụ thể — không suy luận từ mô tả."),
  C("Conversion_Factor", "Hệ số quy đổi (tấn/đơn vị)", "units", "Số tấn tương ứng 1 đơn vị gốc (từ từ điển đơn vị hoặc người dùng đặt).", "num"),
  C("Quantity_MT", "Lượng (tấn)", "units", "= Lượng (sạch) × Hệ số quy đổi.", "num"),
  C("UnitPrice_per_MT", "Đơn giá (USD/tấn)", "units", "= Trị giá (sạch) / Lượng (tấn); nếu thiếu trị giá thì = Đơn giá (sạch) / Hệ số.", "num"),

  ...entityCols("Purchaser", "Doanh nghiệp mua", "Nước nhập khẩu"),
  ...entityCols("Supplier", "Doanh nghiệp bán", "Nước xuất xứ"),
  C("Cross_Source_Dup", "Nghi trùng giữa các nguồn", "filter", "Quy tắc Q4 (bước 9): dòng giống hệt mọi cột gốc (trừ cột Nguồn) với dòng ở nguồn ưu tiên hơn. Số dòng hai nguồn bằng nhau ⇒ dòng bị loại, ghi Trùng với nguồn \"B\" (dòng N). Khác nhau ⇒ giữ, ghi Nghi trùng… – chưa loại."),

  C("Row_Ranking_Value", "Giá trị xếp hạng (dòng)", "ranking", "= Trị giá (sạch) (hoặc Lượng tấn nếu chọn xếp hạng theo khối lượng); chỉ dòng Clean — dòng bị loại ở bước 4 và 9 không được tính.", "num"),
  C("Research_Scope_Flag", "Phạm vi nghiên cứu (doanh nghiệp mua)", "ranking", "Vị trí của doanh nghiệp mua trong xếp hạng toàn cầu của năm: Thuộc Top / Ngoài Top / doanh nghiệp không xác định / Không tính được giá trị."),
  C("Purchaser_Top_Flag", "Doanh nghiệp mua thuộc Top", "ranking", "Có nếu doanh nghiệp mua thuộc nhóm Top X% giá trị toàn cầu của năm."),
  C("Supplier_Top_Flag", "Doanh nghiệp bán thuộc Top", "ranking", "Có nếu doanh nghiệp bán thuộc nhóm Top X% giá trị toàn cầu của năm."),

  C("Industry", "Ngành", "industry", "Ngành của doanh nghiệp mua lấy từ tệp Industry Master."),
  C("Industry_Segment", "Phân khúc ngành", "industry", "Phân khúc ngành của doanh nghiệp mua lấy từ tệp Industry Master (dùng làm phương án dự phòng khi phân loại)."),
  C("Industry_Match", "Cách khớp ngành", "industry", "Khớp theo tên chuẩn hóa / Khớp theo tên lõi / Không khớp."),

  C("Keyword_Segment", "Phân khúc theo từ khóa", "classify", "Phân khúc có nhiều từ khóa khớp nhất trong mô tả hàng hóa."),
  C("Keyword_Match_Detail", "Chi tiết từ khóa khớp", "classify", "Danh sách phân khúc(từ khóa) tìm thấy trong mô tả."),
  C("Keyword_Confidence", "Độ rõ ràng từ khóa", "classify", "Một phân khúc / Nhiều phân khúc – rõ ràng / Hòa – chọn từ khóa dài hơn / Hòa – chọn theo thứ tự cột."),
  C("Final_Segment", "Phân khúc cuối cùng", "classify", "Ưu tiên phân khúc từ khóa; nếu không có thì dùng Phân khúc ngành; nếu không có nữa thì \"Chưa phân loại\"."),
  C("Segment_Method", "Cách phân loại", "classify", "Từ khóa / Ngành (dự phòng) / Chưa phân loại."),
  C("Segment_Consistency", "Đối chiếu từ khóa – ngành", "classify", "Khi có cả hai: Khớp / Khác nhau (nên rà soát)."),

  C("IQR_Check", "Kiểm tra IQR", "iqr", "Chỉ dòng Clean: Trong ngưỡng / Ngoại lai IQR / Không đủ dữ liệu / Không có giá / Giá phi lý (không đưa vào IQR). Dòng ngoại lai vẫn ở Clean (chỉ gắn cờ) và không dùng tính giá."),
  C("IQR_Lower", "Ngưỡng dưới IQR", "iqr", "Q1 − k × IQR của nhóm (Năm × Phân khúc; thêm Sản phẩm mục tiêu khi có từ 2 sản phẩm). Tứ phân vị tính như Excel QUARTILE.INC.", "num"),
  C("IQR_Upper", "Ngưỡng trên IQR", "iqr", "Q3 + k × IQR của nhóm.", "num"),

  C("Target_Product", "Sản phẩm mục tiêu", "filter", "Sau Q2 (bước 9): các sản phẩm nhận diện được ở bước 4 mà mô tả không có từ khóa loại trừ riêng của sản phẩm đó; nhiều sản phẩm nối bằng \"; \"."),
  C("Final_Included", "Giữ lại sau lọc", "filter", "Có / Không — kết quả lọc Full → Clean: Q0 (bước 4), rồi Q1 → Q4 (bước 9). Sheet Clean chỉ gồm dòng Có."),
  C("Exclusion_Reason", "Lý do loại", "filter", "Quy tắc đầu tiên loại dòng: Q0 - Không nhận diện được sản phẩm / Q1 - Trống cả ba giá trị gốc / Q2 - Ngoài phạm vi nghiên cứu / Q3 - Đơn giá × Lượng không khớp Trị giá / Q4 - Trùng giữa các nguồn."),
  C("Scope_Note", "Ghi chú phạm vi", "filter", "Dòng bị loại theo Q2: sản phẩm và từ khóa loại trừ đã khớp, vd Urê: từ khóa \"UREA FORMALDEHYDE\" (nhiều sản phẩm nối bằng \"; \")."),
  C("Price_Sanity", "Kiểm tra giá/tấn", "filter", "Bước 9, chỉ dòng Clean có Unit (final) = TNE: giá/tấn ngoài khoảng hợp lý của sản phẩm (giá tham chiếu ÷ k đến × k; giá tham chiếu = trung vị có trọng số trị giá trên Clean của riêng sản phẩm đó) ⇒ phi lý, nghi sai đơn vị (ví dụ: lượng KG nhưng ghi TNE). Dòng vẫn ở Clean (chỉ gắn cờ), vẫn cộng trị giá và lượng; không đưa vào IQR và không dùng tính giá."),
  C("UnitPrice_Final", "Unit Price (final)", "filter", "= Total Value (final) ÷ Quantity (final): USD/tấn khi Unit (final) = TNE, USD/đơn vị gốc khi không. Trống nếu thiếu trị giá hoặc lượng. Phân tích giá phải lọc Unit (final) = TNE.", "num"),
  C("TotalValue_Final", "Total Value (final)", "filter", "= Trị giá (sạch), USD.", "num"),
  C("Quantity_Final", "Quantity (final)", "filter", "= Lượng (tấn) nếu Trạng thái quy đổi = Đã quy đổi; còn lại = Lượng (sạch) theo đơn vị gốc. Giữ đủ chữ số thập phân.", "num"),
  C("Unit_Final", "Unit (final)", "filter", "TNE nếu quy đổi được về tấn; còn lại = Đơn vị (chuẩn hóa)."),
];

COLUMN_DEFS.forEach((c) => { if (c.key.endsWith("_Final")) c.en = c.vi; }); // 4 cột cuối giữ tên tiếng Anh như thiết kế

export const COLUMN_MAP = Object.fromEntries(COLUMN_DEFS.map((c) => [c.key, c]));
export const COLUMNS_BY_STEP = COLUMN_DEFS.reduce((acc, c) => { (acc[c.step] ||= []).push(c.key); return acc; }, {});

export function headerLabel(key, lang = "vi") {
  const d = COLUMN_MAP[key];
  if (!d) return key;
  return lang === "en" ? d.en : d.vi;
}

/** Thứ tự cột tính toán trong file chi tiết. */
export const DETAIL_COMPUTED_ORDER = [
  "Purchaser_Standardize", "Purchaser_Entity_ID", "Purchaser_Country_Std", "Purchaser_Continent", "Purchaser_Is_SEA",
  "Purchaser_Confidence", "Purchaser_Review_Status", "Purchaser_Risk_Flag", "Purchaser_Match_Method",
  "Supplier_Standardize", "Supplier_Entity_ID", "Supplier_Country_Std", "Supplier_Continent", "Supplier_Is_SEA",
  "Supplier_Confidence", "Supplier_Review_Status", "Supplier_Risk_Flag", "Supplier_Match_Method",
  "Research_Scope_Flag", "Purchaser_Top_Flag", "Supplier_Top_Flag", "Row_Ranking_Value",
  "Industry", "Industry_Segment", "Industry_Match",
  "Product_Identified", "Target_Product", "Final_Segment", "Segment_Method", "Keyword_Segment", "Keyword_Match_Detail", "Keyword_Confidence", "Segment_Consistency",
  "UnitPrice_Clean", "TotalValue_Clean", "Quantity_Clean", "Backfill_Field", "Value_Check", "Value_Check_Diff",
  "Unit_Std", "Unit_Status", "Conversion_Factor", "Quantity_MT", "UnitPrice_per_MT", "UnitPrice_Orig_per_MT", "Price_Sanity",
  "IQR_Check", "IQR_Lower", "IQR_Upper",
  "Duplicate_Flag", "Cross_Source_Dup", "Date_Clean",
  "Final_Included", "Exclusion_Reason", "Scope_Note",
  "_Source_File", "_Source_Sheet", "_Source_Row",
  "UnitPrice_Final", "TotalValue_Final", "Quantity_Final", "Unit_Final",
];

/* ═════════ TỆP DỮ LIỆU CHI TIẾT: SHEET FULL & CLEAN ═════════
   Full  = mọi cột gốc + cột tính toán theo DETAIL_COMPUTED_ORDER, BỎ các cột xếp hạng (tính lại sau khi Clean chốt)
           và Hệ số quy đổi (suy ra được bằng Lượng (tấn) ÷ Lượng (sạch)); 4 cột (final) ở cuối.
   Clean = chỉ dòng Giữ lại sau lọc = Có; cột gốc: Nguồn dữ liệu, Mã HS (chỉ giữ chữ số), Mô tả hàng hóa và các cột gốc
           chưa ánh xạ (vd SITC); cột tính toán theo CLEAN_COMPUTED. Tên tệp / Tên trang tính chỉ thêm khi năm gộp nhiều nguồn. */
export const FULL_DROP = new Set(["Research_Scope_Flag", "Purchaser_Top_Flag", "Supplier_Top_Flag", "Row_Ranking_Value", "Conversion_Factor"]);
export const CLEAN_RAW_FIELDS = ["dataSource", "hsCode", "productDesc"];
export const CLEAN_COMPUTED = [
  "Purchaser_Standardize", "Purchaser_Entity_ID", "Purchaser_Country_Std", "Purchaser_Continent", "Purchaser_Is_SEA", "Purchaser_Confidence", "Purchaser_Risk_Flag",
  "Supplier_Standardize", "Supplier_Entity_ID", "Supplier_Country_Std", "Supplier_Continent", "Supplier_Is_SEA", "Supplier_Confidence", "Supplier_Risk_Flag",
  "Target_Product", "Final_Segment", "Value_Check", "Price_Sanity", "IQR_Check", "Duplicate_Flag", "Date_Clean",
  "_Source_File", "_Source_Sheet", "_Source_Row",
  "UnitPrice_Final", "TotalValue_Final", "Quantity_Final", "Unit_Final",
];

