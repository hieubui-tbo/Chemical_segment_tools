/* Nội dung hướng dẫn trong công cụ: ngắn gọn ở thẻ, chi tiết trong ngăn "Logic & hướng dẫn". */
const F = ({ children }) => <code className="formula">{children}</code>;

export const GUIDES = {
  upload: {
    tagline: "Chọn hồ sơ sản phẩm, sau đó tải lên dữ liệu xuất nhập khẩu của các năm cần phân tích.",
    purpose: "Chọn đúng hồ sơ sản phẩm để áp dụng cấu hình phù hợp, rồi tập hợp dữ liệu của các năm vào cùng một quy trình xử lý.",
    todo: "Chọn hồ sơ sản phẩm → kéo thả file dữ liệu vào công cụ → kiểm tra cột Năm của từng sheet → chọn Xác nhận.",
    result: "Hiển thị danh sách năm và số dòng dữ liệu tương ứng. Dữ liệu gốc được giữ nguyên trong suốt quá trình xử lý.",
    details: (
      <>
        <h4>Hồ sơ sản phẩm là gì?</h4>
        <p>Mỗi sản phẩm (urê, DAP, axit, muối vô cơ…) có đặc thù riêng: từ khóa nhận diện sản phẩm mục tiêu, hàng nào lẫn vào cần loại, phân khúc theo tiêu chí nào, đơn vị tính lạ, khoảng giá hợp lý, thứ tự ưu tiên nguồn dữ liệu. <b>Hồ sơ sản phẩm</b> lưu toàn bộ các lựa chọn đó thành một gói để dùng lại và chia sẻ.</p>
        <ul>
          <li><b>Mỗi người tự tạo hồ sơ của mình</b>: Quản lý hồ sơ → Tạo hồ sơ trống → khai sản phẩm mục tiêu ở bước 4 (từ khóa nhận diện) và bước 9 (từ khóa loại trừ), soạn phân khúc ở bước 12 → Lưu. Công cụ không kèm sẵn dữ liệu hay bộ từ khóa của dự án nào.</li>
          <li><b>Trên máy này</b>: hồ sơ lưu trong trình duyệt bạn đang dùng — có thể mất khi xóa dữ liệu trình duyệt, nên <b>Xuất tệp hồ sơ</b> (.json) để giữ lâu dài và gửi đồng nghiệp (họ dùng Nhập tệp hồ sơ).</li>
          <li><b>Thư viện chung</b> (tùy chọn): tệp hồ sơ đặt trong thư mục <code>profiles/</code> của mã nguồn sẽ hiện cho cả nhóm sau lần triển khai kế tiếp.</li>
          <li>Công cụ tự mở lại hồ sơ bạn dùng lần trước.</li>
        </ul>
        <h4>Quy tắc nhận diện năm</h4>
        <ul>
          <li>Ưu tiên năm trong <b>tên trang tính</b>: "2023", "2023_Data", "Data2023", "Sheet 2023" đều nhận được.</li>
          <li>Nếu không trang tính nào mang năm, lấy năm trong <b>tên file</b> (ví dụ: <code>Urea_2024.xlsx</code>) cho trang tính có nhiều dòng nhất.</li>
          <li>Nhiều nguồn cùng một năm (ví dụ: tệp Q1, Q2) sẽ được <b>gộp</b> thành một năm.</li>
          <li><b>Một trang tính chứa nhiều năm</b> (ví dụ: 2020 – T10/2026 trong một bảng): công cụ tìm cột Ngày (hoặc cột Năm) và <b>tách từng dòng theo năm của nó</b>. Dòng không đọc được ngày được báo riêng và không đưa vào xử lý.</li>
          <li>Không giới hạn số năm. Năm chưa đủ 12 tháng (ví dụ: 2026 chỉ có T1–T10) được gắn nhãn <b>“2026 (T1–T10)”</b> trên giao diện và báo cáo để tránh so sánh nhầm tổng lượng/trị giá với năm đủ.</li>
          <li>Có thể sửa năm, bật/tắt từng trang tính trước khi xác nhận.</li>
        </ul>
        <h4>Dòng tiêu đề</h4>
        <p>Công cụ dò trong 30 dòng đầu, chọn dòng có nhiều ô chữ và khớp tên cột quen thuộc nhất — tệp có dòng tiêu đề báo cáo phía trên vẫn đọc đúng.</p>
        <h4>Bảo mật & dung lượng</h4>
        <ul>
          <li>Dữ liệu được xử lý <b>ngay trong trình duyệt</b>, không gửi lên máy chủ.</li>
          <li>Tham khảo: khoảng 70.000 dòng đọc trong ~4 giây, xử lý toàn bộ ~10 giây. Với dữ liệu &gt; 500.000 dòng nên dùng Chrome/Edge 64-bit và đóng bớt tab.</li>
        </ul>
      </>
    ),
  },
  schema: {
    tagline: "Ghép các cột trong file dữ liệu với trường tương ứng của công cụ, chẳng hạn Mô tả hàng hóa, Người mua, Trị giá và Đơn vị tính.",
    purpose: "Quy về cùng một hệ thống tên trường để công cụ nhận diện đúng dữ liệu giữa các năm, kể cả khi tên cột trong từng file khác nhau.",
    todo: "Kiểm tra các gợi ý ánh xạ tự động. Cột viền đỏ là trường chưa được ghép. Nếu tên cột thay đổi giữa các năm, hãy điều chỉnh tại bảng của từng năm.",
    result: "Sau khi xác nhận, cấu hình ánh xạ của từng năm sẽ được lưu để sử dụng thống nhất ở các bước tiếp theo.",
    details: (
      <>
        <h4>Trường bắt buộc</h4>
        <p>Mô tả hàng hóa · Nhà cung cấp · Người mua · Nước xuất xứ · Nước nhập khẩu · Đơn giá · Trị giá · Khối lượng/Số lượng · Đơn vị tính.</p>
        <h4>Trường tùy chọn (nên có)</h4>
        <ul>
          <li><b>Nguồn dữ liệu</b> — dùng cho quy tắc Q4 ở bước 9: loại dòng giống hệt dòng ở nguồn ưu tiên hơn (ví dụ: hai nhà cung cấp dữ liệu cùng ghi một lô hàng). Chưa ánh xạ thì công cụ dùng tên tệp làm nguồn.</li>
          <li><b>Ngày</b> — xác định <b>kỳ dữ liệu</b> từng năm (đánh dấu năm chưa đủ 12 tháng, ví dụ: “2026 (T1–T10)”), so trùng giữa các nguồn (Q4 yêu cầu cùng ngày), kiểm tra ngày khác năm của trang tính. Đọc được dd/mm/yyyy, mm/dd/yyyy (tự nhận theo cả cột), yyyy-mm-dd, ngày Excel, 20240315, T10/2026.</li>
          <li><b>Mã HS</b> — giữ lại trong tệp xuất để lọc; có thể dùng làm từ khóa phân khúc (bước 13 → “Mô tả + mã HS”). Nhận diện sản phẩm (bước 4) và quy tắc Q2 không dùng mã HS. Sheet Clean chỉ giữ phần chữ số của mã HS.</li>
        </ul>
        <h4>Gợi ý tự động hoạt động thế nào</h4>
        <p>Chấm điểm từng cặp (trường, cột): trùng tên hoàn toàn &gt; bắt đầu/kết thúc bằng tên quen thuộc &gt; chứa tên quen thuộc. Cột điểm cao được gán trước, mỗi cột chỉ dùng cho một trường ⇒ "Unit Price" không bị nhận nhầm là "Unit".</p>
      </>
    ),
  },
  quality: {
    tagline: "Kiểm tra chất lượng dữ liệu trước khi bắt đầu xử lý.",
    purpose: "Công cụ rà soát các vấn đề thường gặp như ô trống, số được lưu dưới dạng văn bản, giá trị thay thế, đơn vị tính hoặc quốc gia chưa nhận diện và dòng trùng lặp; đồng thời xác định kỳ dữ liệu của từng năm.",
    todo: "Chọn Chạy để xem kết quả kiểm tra và các cảnh báo. Bạn không cần chỉnh sửa file gốc; những vấn đề có thể xử lý sẽ được xử lý ở các bước tiếp theo.",
    result: "Kết quả gồm chất lượng dữ liệu theo từng năm; tình trạng đủ hoặc thiếu 12 tháng; danh sách đơn vị tính và quốc gia cần kiểm tra; cùng thông tin về các dòng trùng lặp.",
    details: (
      <>
        <h4>Đọc số "chịu lỗi"</h4>
        <p>Công cụ đọc được: <code>1,234.56</code> · <code>1.234,56</code> · <code>12 500</code> · <code>$1,200</code> · <code>1200 USD</code> · <code>(123)</code> = −123. Ô chữ như "N/A" được đếm là <b>Chữ</b>.</p>
        <h4>Dòng đủ dữ liệu cốt lõi</h4>
        <p>Có người mua + mô tả + giá trị tính được (Trị giá, hoặc Đơn giá × Lượng) + lượng &gt; 0 + đơn vị.</p>
        <h4>Ngày giao dịch & kỳ dữ liệu</h4>
        <p>Thứ tự <b>ngày/tháng</b> được xác định theo cả cột (có ô 25/03 ⇒ cột là dd/mm; mọi ô ≤ 12 ⇒ mặc định dd/mm). Kỳ dữ liệu = ngày đầu → ngày cuối của từng năm. Năm không đủ tháng 1 → 12 được gắn nhãn, ví dụ: <b>“2026 (T1–T10)”</b>: tổng lượng/trị giá của năm đó không so sánh trực tiếp với năm đủ.</p>
        <p>“Khác năm của trang tính” = dòng có ngày thuộc năm khác năm của trang tính (ví dụ: trang tính 2023 lẫn vài dòng cuối 12/2022) — dòng vẫn được tính vào năm của trang tính; muốn tách, quay lại bước 1 chọn “Tách theo cột Ngày”.</p>
        <h4>Dòng trùng lặp</h4>
        <p>Giống hệt một dòng trước đó (cùng năm) trên <b>mọi trường đã ánh xạ</b>. Chỉ gắn cờ, không bị loại ở bước nào — không có số tờ khai để phân biệt dòng lặp với lô hàng thật (nhiều lô giống nhau trong cùng tháng là bình thường).</p>
      </>
    ),
  },
  identify: {
    tagline: "Nhận diện sản phẩm nghiên cứu theo mô tả hàng hóa — trước khi làm sạch dữ liệu.",
    purpose: "Tách sớm các dòng không thuộc sản phẩm nghiên cứu (Q0) để các phép tính phía sau — ngưỡng lệch ở bước 8, giá tham chiếu ở bước 9 — không bị lẫn hàng khác.",
    todo: "Khai sản phẩm mục tiêu: tên và từ khóa nhận diện (nên gồm các cách viết đa ngôn ngữ). Xem trước độ phủ, lưu rồi chọn Chạy. Từ khóa loại trừ khai ở bước 9.",
    result: "Cột Sản phẩm nhận diện (sản phẩm và từ khóa khớp đầu tiên); số dòng, trị giá nhận diện được và bị Q0 theo năm; bảng mô tả bị Q0 theo trị giá.",
    details: (
      <>
        <h4>Cách xác định</h4>
        <ul>
          <li>Với từng sản phẩm mục tiêu: dòng khớp khi <b>mô tả hàng hóa</b> chứa ít nhất một từ khóa nhận diện của sản phẩm đó. Một dòng có thể khớp nhiều sản phẩm.</li>
          <li>Bước này <b>không</b> xét từ khóa loại trừ (việc của Q2 ở bước 9) và <b>không</b> dùng mã HS.</li>
          <li>So khớp chuỗi con sau khi chuyển chữ hoa, bỏ dấu, gộp khoảng trắng. Từ khóa ngắn (≤ 4 chữ/số, vd URE, UREA) so theo ranh giới từ ⇒ “URE” không khớp “PURE”, “UREA” không khớp “THIOUREA”.</li>
        </ul>
        <h4>Q0 — Không nhận diện được sản phẩm</h4>
        <p>Không khớp sản phẩm nào, kể cả khi mô tả trống ⇒ Giữ lại sau lọc = Không, Lý do loại = “Q0 - Không nhận diện được sản phẩm”. Dòng Q0 vẫn đi qua bước 5–8 (chuẩn hóa doanh nghiệp, bổ sung số liệu, quy đổi đơn vị, đối chiếu) để sheet Full đầy đủ, nhưng không dùng để ước lượng ngưỡng lệch.</p>
        <p>Chưa khai sản phẩm nào ⇒ mọi dòng coi như đã nhận diện; Q0 và Q2 không áp dụng.</p>
      </>
    ),
  },
  backfill: {
    tagline: "Tự tính giá trị còn thiếu khi có đủ hai trong ba trường: Đơn giá, Trị giá và Lượng.",
    purpose: "Giúp tận dụng dữ liệu hiện có: một dòng vẫn có thể được sử dụng nếu thiếu một trong ba trường Đơn giá, Trị giá hoặc Lượng.",
    todo: "Chọn Chạy để bổ sung dữ liệu. Không cần thiết lập thêm thông số.",
    result: "Kết quả gồm ba cột đã được bổ sung khi có thể: Đơn giá (sạch), Trị giá (sạch), Lượng (sạch), kèm thông tin về trường được tính bổ sung.",
    details: (
      <>
        <h4>Công thức</h4>
        <F>{"Thiếu Đơn giá  →  Đơn giá = Trị giá / Lượng\nThiếu Trị giá  →  Trị giá = Đơn giá × Lượng\nThiếu Lượng    →  Lượng   = Trị giá / Đơn giá"}</F>
        <ul>
          <li>Chỉ bổ sung khi thiếu <b>đúng một</b> trường và hai trường kia &gt; 0.</li>
          <li>Ô trống, bằng 0, số âm, chữ đều coi là "thiếu".</li>
          <li><b>Dữ liệu gốc giữ nguyên</b> (bản cũ ghi đè lên cột gốc — đã sửa).</li>
        </ul>
      </>
    ),
  },
  validate: {
    tagline: "Đối chiếu số liệu sau khi đã làm sạch: Đơn giá × Lượng với Trị giá, với ngưỡng lệch tính theo chính dữ liệu của từng năm.",
    purpose: "Đánh dấu các dòng có số liệu tự mâu thuẫn (nhập sai giá trị, đơn giá ghi theo tiền tệ hoặc đơn vị khác, ánh xạ nhầm cột). Bước 9 loại các dòng này theo quy tắc Q3.",
    todo: "Giữ cách đặt ngưỡng Tự động (khuyến nghị) hoặc chọn một ngưỡng cố định, chọn Chạy, rồi xem bảng ngưỡng và biểu đồ phân bố độ lệch của từng năm.",
    result: "Trạng thái đối chiếu từng dòng (Hợp lệ / Lệch vượt ngưỡng / Thiếu dữ liệu / Đã bổ sung), tỷ lệ lệch, ngưỡng áp dụng cho từng năm và đơn giá gốc quy đổi về USD/tấn.",
    details: (
      <>
        <h4>Công thức</h4>
        <F>{"Tỷ lệ lệch = |Đơn giá × Lượng − Trị giá| / Trị giá   (giá trị gốc, chưa đổi đơn vị)\nLệch > ngưỡng của năm  ⇒  \"Lệch vượt ngưỡng\"  ⇒  bị loại ở bước 9 (Q3)\nĐơn giá gốc quy đổi (USD/tấn) = Đơn giá ÷ Hệ số quy đổi  ↔  Đơn giá (USD/tấn) = Trị giá / Lượng (tấn)"}</F>
        <h4>Ngưỡng tự động — tính từ phân bố độ lệch của từng năm</h4>
        <p>Không có một con số đúng cho mọi bộ dữ liệu: nguồn ghi đơn giá chính xác thì lệch chỉ vài phần nghìn, nguồn làm tròn đơn giá hoặc ghi giá bình quân thì lệch thông thường có thể tới 10–20%. Vì vậy mỗi năm có ngưỡng riêng:</p>
        <ol>
          <li>Tính độ lệch của mọi dòng đủ ba giá trị gốc trong năm. Tập dùng để ước lượng ngưỡng chỉ gồm dòng <b>đã nhận diện được sản phẩm</b> (không Q0) và không phải dòng bổ sung — hàng khác lẫn trong dữ liệu không làm lệch ngưỡng.</li>
          <li>Dòng lệch từ 50% trở lên (Đơn giá × Lượng gấp rưỡi hoặc chưa bằng nửa Trị giá — sai tiền tệ, sai đơn vị) chắc chắn là lỗi ⇒ không dùng để đo mức lệch thông thường.</li>
          <li><b>Mức lệch thông thường</b> = Q1, trung vị, Q3 của các dòng có lệch. Ngưỡng sơ bộ = Q3 + 1,5 × IQR (rào IQR, như bước 14). Không dùng trung bình: chỉ một dòng ghi đơn giá theo đồng Việt Nam (lệch hàng triệu %) đã kéo trung bình lên rất cao, làm ngưỡng mất ý nghĩa.</li>
          <li>Không cắt ngang một cụm dòng: từ ngưỡng sơ bộ đi lên tới <b>khoảng trống tự nhiên</b> đầu tiên (hai dòng liền nhau cách nhau ≥ 15%) và đặt ngưỡng ngay trên cụm lệch thông thường. Ví dụ: các dòng lệch dày đặc tới 4,25% rồi bỏ trống tới 5,6% ⇒ ngưỡng ≈ 4,9%.</li>
          <li>Ngưỡng luôn trong khoảng 1% (lệch dưới mức này luôn coi là làm tròn) – 50%. Năm có dưới 20 dòng có lệch dùng ngưỡng tính chung mọi năm; vẫn không đủ thì dùng ngưỡng cố định.</li>
        </ol>
        <p>Bảng kết quả ghi rõ từng năm: số dòng dùng ước lượng, số dòng Q0 không dùng, trung vị, Q1–Q3, rào IQR, khoảng trống, ngưỡng áp dụng và cách xác định; biểu đồ phân bố (chỉ dòng đã nhận diện) tô đỏ phần bị loại. Cột Đối chiếu giá trị vẫn tính cho mọi dòng. Muốn dùng một mức chung đã thống nhất, chọn <b>Cố định</b>.</p>
        <h4>Lưu ý</h4>
        <ul>
          <li>Dòng vừa được bổ sung ở bước 6 luôn khớp theo cấu trúc ⇒ ghi "Đã bổ sung (không kiểm được)" thay vì "Hợp lệ"; quy tắc Q3 giữ các dòng này. Dòng thiếu một trong ba giá trị ⇒ "Thiếu dữ liệu", Q3 cũng giữ.</li>
          <li>Đơn giá gốc quy đổi chênh nhiều lần so với Đơn giá (USD/tấn) ⇒ cột Đơn giá gốc hoặc đơn vị không tin cậy; Đơn giá (USD/tấn) tính từ Trị giá / Lượng (tấn) nên không bị ảnh hưởng.</li>
        </ul>
      </>
    ),
  },
  filter: {
    tagline: "Lọc Full → Clean theo Q0 → Q4, rồi kiểm tra giá/tấn trên Clean.",
    purpose: "Tạo bộ dữ liệu Clean dùng cho mọi phân tích phía sau (xếp hạng, phân loại, IQR, chỉ số). Mọi dòng vẫn nằm ở sheet Full kèm cột Giữ lại sau lọc, Lý do loại và Ghi chú phạm vi để truy vết.",
    todo: "Khai từ khóa loại trừ riêng của từng sản phẩm, kiểm tra thứ tự ưu tiên nguồn và hệ số khoảng giá k, xem trước rồi chọn Chạy.",
    result: "Cột Giữ lại sau lọc (Có/Không), Lý do loại, Ghi chú phạm vi, Nghi trùng giữa các nguồn, Sản phẩm mục tiêu, Kiểm tra giá/tấn và 4 cột (final): Unit Price, Total Value, Quantity, Unit; giá tham chiếu và khoảng hợp lý từng sản phẩm.",
    details: (
      <>
        <h4>Thứ tự áp dụng</h4>
        <p>Mọi dòng khởi đầu là “Có”. Thứ tự: Q0 (bước 4) → Q1 → Q2 → Q3 → Q4; mỗi quy tắc chỉ xét dòng còn “Có”, dòng đã bị loại giữ nguyên lý do đầu tiên. Dòng thiếu dữ liệu để kiểm tra một quy tắc thì quy tắc đó giữ dòng (trừ Q0, Q1 — hai quy tắc xét chính việc thiếu). Kiểm tra từng dòng riêng lẻ (Q0–Q3) trước, so nhiều dòng với nhau (Q4) sau cùng — để không loại nhầm bản tốt của một giao dịch khi bản kia sẽ bị loại ở bước trước.</p>
        <F>{"Q0 - Không nhận diện được sản phẩm (bước 4)\nQ1 - Trống cả ba giá trị gốc: Đơn giá, Trị giá, Lượng đều trống (ô trống hoặc bằng 0)\nQ2 - Ngoài phạm vi nghiên cứu: mọi sản phẩm dòng đã nhận diện đều bị gạt vì mô tả có từ khóa loại trừ riêng của sản phẩm đó\nQ3 - Đơn giá × Lượng không khớp Trị giá: đủ ba giá trị gốc và lệch > ngưỡng của năm (bước 8)\nQ4 - Trùng giữa các nguồn: giống hệt mọi cột gốc (trừ cột Nguồn) với dòng ở nguồn ưu tiên hơn"}</F>
        <h4>Q2 — Ngoài phạm vi nghiên cứu</h4>
        <ul>
          <li>Xét riêng từng sản phẩm dòng đã nhận diện ở bước 4: mô tả có từ khóa loại trừ của sản phẩm nào thì sản phẩm đó bị gạt. Còn ít nhất một sản phẩm ⇒ giữ dòng, “Sản phẩm mục tiêu” = các sản phẩm còn lại. Bị gạt hết ⇒ loại, cột Ghi chú phạm vi ghi sản phẩm và từ khóa đã khớp, vd <code>Urê: từ khóa "UREA FORMALDEHYDE"</code>.</li>
          <li>Không dùng mã HS. Q2 không xét từ khóa nhận diện (đã xét ở bước 4).</li>
          <li>Cảnh báo (không chặn): từ khóa loại trừ là một từ đơn ≤ 4 ký tự sau khi bỏ dấu dễ trùng từ khác (vd “khô” → KHO trùng “kho”) — nên dùng cụm từ (“dạng khô”).</li>
        </ul>
        <h4>Trùng giữa các nguồn (Q4)</h4>
        <ul>
          <li>Hai dòng chỉ là trùng khi giống hệt mọi cột gốc trừ cột Nguồn: chữ so sau chuẩn hóa, số làm tròn 4 chữ số thập phân, ngày phải cùng ngày. Khác một thông tin dù nhỏ ⇒ không trùng.</li>
          <li>Trong mỗi nhóm giống hệt, nguồn ưu tiên cao nhất (B) được giữ. Nguồn khác (A) có số dòng bằng số dòng của B ⇒ loại, ghi “Trùng với nguồn "B" (dòng N)”. Khác số dòng ⇒ giữ, chỉ ghi “Nghi trùng…” để rà soát (nếu mỗi nguồn có 2 dòng giống hệt thì đó là 2 lô, không phải 4 dòng).</li>
          <li>Thứ tự ưu tiên mặc định: nguồn mang tên quốc gia (số liệu hải quan của chính nước đó) → nguồn khác → nguồn đuôi (EXP), (QK). Đổi được trên giao diện, lưu trong hồ sơ.</li>
        </ul>
        <h4>Kiểm tra giá/tấn trên Clean (sau Q1–Q4)</h4>
        <F>{"Giá tham chiếu của P = trung vị có trọng số trị giá của Unit Price (final), gộp mọi năm\n  trên dòng Clean: Sản phẩm mục tiêu chỉ gồm đúng P, Unit (final) = TNE, trị giá & lượng > 0, không có giá trị bổ sung (≥ 5 dòng)\nKhoảng hợp lý = giá tham chiếu ÷ k  đến  × k   (k mặc định 30; 2 ≤ k ≤ 31)\nGắn cờ: mọi dòng Clean TNE ngoài khoảng (kể cả dòng bổ sung); dòng nhiều sản phẩm: ngoài khoảng của mọi sản phẩm có giá tham chiếu"}</F>
        <p>Giới hạn trên của k là 31: với k² &lt; 1.000, mọi lỗi nhầm kg/tấn (giá lệch đúng 1.000 lần) đều rơi ra ngoài khoảng. Sản phẩm có dưới 5 dòng đủ điều kiện: không tính giá tham chiếu, không gắn cờ. Dòng gắn cờ vẫn ở Clean, vẫn cộng trị giá và lượng, không đưa vào mẫu IQR và không dùng tính giá ở bước 15. Ví dụ: lượng ghi 500.000 với đơn vị “TNE” nhưng thực chất là kg ⇒ giá chỉ ~0,1 USD/tấn — vẫn “khớp” Đơn giá × Lượng nên Q3 không loại; cần rà soát (bước 17) và sửa hệ số ở bước 7 nếu xác định được đơn vị đúng.</p>
        <h4>Không loại ở bước này</h4>
        <p>Dòng trùng lặp trong cùng nguồn, nghi trùng giữa các nguồn, giá/tấn phi lý và ngoại lai IQR vẫn nằm trong Clean (chỉ gắn cờ).</p>
        <h4>4 cột (final)</h4>
        <F>{"Quantity (final) = Lượng (tấn) nếu Trạng thái quy đổi = Đã quy đổi, còn lại = Lượng (sạch)\nUnit (final) = TNE nếu quy đổi được, còn lại = Đơn vị (chuẩn hóa)\nTotal Value (final) = Trị giá (sạch)\nUnit Price (final) = Total Value (final) ÷ Quantity (final)   (phân tích giá: lọc Unit (final) = TNE)"}</F>
      </>
    ),
  },
  units: {
    tagline: "Quy đổi lượng hàng về cùng đơn vị tấn (MT) và tính đơn giá theo USD/tấn.",
    purpose: "Đưa các đơn vị khối lượng khác nhau như KGM, TNE, LBS về cùng một cơ sở để có thể so sánh giá giữa các nguồn dữ liệu. Chỉ quy đổi khi đơn vị là đơn vị khối lượng cụ thể — không suy luận khối lượng từ mô tả.",
    todo: "Chọn Chạy để xem danh sách đơn vị tính. Nhập hệ số quy đổi cho những đơn vị chưa có (ví dụ: TND = 1), sau đó chạy lại để áp dụng.",
    result: "Kết quả bổ sung các trường Lượng (tấn), Đơn giá (USD/tấn), Hệ số quy đổi và Trạng thái quy đổi cho từng dòng dữ liệu.",
    details: (
      <>
        <h4>Từ điển đơn vị có sẵn</h4>
        <ul>
          <li>Tấn: TNE, MT, MTS, TONNE, METRIC TON(S), TONELADA METRICA, TẤN… (hệ số 1)</li>
          <li>Kilogram: KGM, KG, KGS, KGL, KILOGRAMO… (0,001) · Gram: GRM, G, GR (0,000001) · Pound: LBS, LBR (0,000453…)</li>
          <li>Short ton (0,907) · Long ton (1,016) · Tạ/Decitonne DTN (0,1)</li>
          <li><b>TON / TONS / T</b> là <b>mơ hồ</b> (metric? short? long?) ⇒ mặc định không quy đổi; bạn tự quyết định hệ số.</li>
        </ul>
        <h4>Giá theo từng lựa chọn hệ số & gợi ý</h4>
        <p>Với đơn vị mơ hồ hoặc chưa có trong từ điển, bảng “Giá USD/tấn theo từng lựa chọn hệ số” cho thấy giá mà mỗi lựa chọn (tấn, kg, short ton, bao 50 kg…) tạo ra cho các dòng mang đơn vị đó — trung vị có trọng số trị giá — đặt cạnh <b>mốc so sánh</b>: trung vị của các dòng cùng sản phẩm, đã nhận diện được (bước 4), có đơn vị khối lượng rõ ràng. Cột “Gợi ý theo giá” chọn lựa chọn gần mốc nhất, chỉ khi lệch &lt; 4 lần. Chỉ để tham khảo — hệ số chỉ có hiệu lực khi bạn chọn áp dụng.</p>
        <h4>Đơn vị đóng gói (BAG, BTL, PCS, UNT…)</h4>
        <p>Không quy đổi, kể cả khi mô tả ghi “25 KG BAG”: dòng giữ nguyên lượng và đơn vị gốc (Quantity (final), Unit (final) = BAG…), vẫn được cộng trị giá nhưng không có trong tổng lượng (tấn) và giá USD/tấn. Khi chắc chắn quy cách áp dụng cho cả đơn vị, có thể tự đặt hệ số (ví dụ BAG = 0,05).</p>
        <F>{"Lượng (tấn) = Lượng (sạch) × Hệ số\nĐơn giá (USD/tấn) = Trị giá (sạch) / Lượng (tấn)"}</F>
        <p>Sản phẩm lỏng tính theo lít/m³: chọn <b>Tùy chỉnh…</b> và nhập hệ số = khối lượng riêng (tấn/m³) ÷ 1.000 cho lít (ví dụ: dung dịch 1,2 t/m³ ⇒ LTR = 0,0012). Hệ số được lưu trong hồ sơ sản phẩm.</p>
        <h4>Giá tham chiếu & cờ giá/tấn phi lý</h4>
        <p>Không tính ở bước này — tính ở bước 9, trên dữ liệu Clean, riêng từng sản phẩm.</p>
      </>
    ),
  },
  entity: {
    tagline: "Gộp các tên gọi khác nhau nhưng cùng chỉ một doanh nghiệp, áp dụng thống nhất cho dữ liệu của tất cả các năm.",
    purpose: "Một doanh nghiệp có thể xuất hiện dưới nhiều tên do khác biệt về ngôn ngữ, cách viết tắt hoặc lỗi chính tả. Chuẩn hóa và gộp đúng tên giúp kết quả thống kê, xếp hạng chính xác hơn.",
    todo: "Bạn có thể giữ nguyên thiết lập mặc định và chọn Chạy. Sau đó, lọc các trường hợp Cần rà soát để kiểm tra; nếu cần, cập nhật kết quả bằng file từ điển.",
    result: "Kết quả gồm từ điển tên doanh nghiệp mua và bán, với mã nhóm, tên chuẩn hóa, độ tin cậy và cảnh báo rủi ro — dùng cho xếp hạng (bước 10) và các bước phân tích phía sau.",
    details: (
      <>
        <h4>Các tầng so khớp</h4>
        <ol>
          <li><b>Placeholder</b>: TO ORDER, NONE, N/A, ô trống, "THEO LỆNH"… ⇒ [Không xác định], không tạo doanh nghiệp.</li>
          <li><b>Từ điển người dùng</b> (nếu tải lên) — ưu tiên tuyệt đối.</li>
          <li><b>Khóa lõi</b>: bỏ dấu, chuyển chữ Kirin sang Latin, bỏ hình thức pháp lý (CO LTD, JSC, TNHH, CTCP, MTV, PT, SDN BHD, OOO…), dịch cụm tiếng Việt sang tiếng Anh (THƯƠNG MẠI→TRADING, PHÂN BÓN→FERTILIZER…), chuẩn đồng nghĩa (CHEMICALS→CHEMICAL…). Từ chung được sắp xếp, <b>phần tên riêng giữ nguyên thứ tự</b> ⇒ "Phân bón Phú Bình" ≡ "Phu Binh Fertilizer" nhưng "Phú Hưng" ≠ "Hưng Phú". Độ tin cậy: <b>Chính xác / Cao</b>.</li>
          <li><b>Trùng phần tên riêng</b> (bỏ từ chung): "Lam Hong Co., Ltd." ≡ "Lam Hong Trading Company". Chặn tên riêng quá phổ biến (&gt; 6 biến thể). Độ tin cậy <b>Trung bình</b> ⇒ Cần rà soát.</li>
          <li><b>Lỗi chính tả</b>: khoảng cách Levenshtein trên phần tên riêng ≥ 10 ký tự, tối đa 1 lỗi (10–19 ký tự) hoặc 2 lỗi (≥ 20 ký tự). Độ tin cậy <b>Thấp/Trung bình</b> ⇒ Cần rà soát.</li>
        </ol>
        <h4>Quy tắc nhóm theo quốc gia</h4>
        <ul>
          <li>Doanh nghiệp mua: luôn nhóm theo tên + nước nhập khẩu.</li>
          <li>Doanh nghiệp bán: mặc định nhóm <b>chỉ theo tên</b> vì "Nước xuất xứ" là xuất xứ HÀNG HÓA, không phải trụ sở người bán (một trader Singapore bán hàng xuất xứ Trung Quốc và Nga). Có thể bật lại kiểu cũ.</li>
        </ul>
        <h4>Tên hiển thị</h4>
        <p>Chọn từ một biến thể <b>có thật</b> trong dữ liệu (ưu tiên tên tiếng Anh, giá trị lớn, không bị cắt cụt), chỉ làm sạch hậu tố pháp lý và kiểu chữ — không ghép/dịch ra tên không tồn tại.</p>
        <h4>Vì sao làm đầu tiên</h4>
        <p>Chuẩn hóa tên là bước đầu của giai đoạn làm sạch: mã nhóm doanh nghiệp thống nhất mọi năm sẵn sàng trước khi lọc Full → Clean (bước 9) và xếp hạng trên dữ liệu Clean (bước 10). Tên gốc vẫn giữ nguyên ở sheet Full để đối chiếu.</p>
        <h4>Sửa kết quả gộp</h4>
        <p>Xuất "Tệp rà soát tên doanh nghiệp" → điền cột <b>Tên chuẩn hóa (sửa)</b> (cùng tên ⇒ gộp; tên khác ⇒ tách; <code>#LOAI</code> ⇒ coi là không xác định) → tải lại → Chạy lại. Tệp này dùng lại được cho các lần cập nhật dữ liệu sau.</p>
      </>
    ),
  },
  ranking: {
    tagline: "Xác định các doanh nghiệp đóng góp phần lớn tổng trị giá hoặc lượng hàng để lập danh sách ưu tiên nghiên cứu.",
    purpose: "Xác định các doanh nghiệp quan trọng theo từng năm và toàn giai đoạn, với nhiều phạm vi phân tích: toàn cầu, Việt Nam hoặc từng châu lục.",
    todo: "Chọn ngưỡng tỷ trọng (mặc định 80%) và chỉ tiêu phân tích (trị giá hoặc lượng), sau đó chọn Chạy và tải file danh sách doanh nghiệp cần nghiên cứu.",
    result: "Kết quả gồm bảng xếp hạng, biểu đồ Pareto, danh sách Top doanh nghiệp theo từng phạm vi và danh sách doanh nghiệp cần nghiên cứu sâu hơn.",
    details: (
      <>
        <h4>Từng năm & cả giai đoạn</h4>
        <p>Mỗi năm xếp hạng riêng. Khi có từ 2 năm, thẻ <b>Cả giai đoạn</b> cộng dồn giá trị mọi năm của từng doanh nghiệp (mã nhóm doanh nghiệp thống nhất giữa các năm) — trả lời câu hỏi “ai lớn nhất trong cả giai đoạn 2020 – T10/2026”. Tệp nghiên cứu có thêm trang tính “Cả giai đoạn”.</p>
        <h4>Cách tính</h4>
        <F>{"Giá trị doanh nghiệp (năm, phạm vi) = Σ Trị giá (sạch) các dòng của doanh nghiệp\nTỷ trọng = Giá trị doanh nghiệp / Tổng giá trị doanh nghiệp xác định được trong phạm vi\nThuộc Top ⇔ lũy kế TRƯỚC doanh nghiệp đó < ngưỡng"}</F>
        <ul>
          <li>Gộp theo <b>mã nhóm doanh nghiệp</b> từ bước 5 (bản cũ gộp theo chuỗi tên + chuỗi quốc gia ⇒ "Viet Nam" và "VIETNAM" bị tách).</li>
          <li>Placeholder bị loại khỏi mẫu số; tỷ trọng giá trị "không xác định" được báo riêng để bạn biết độ phủ.</li>
          <li>Chỉ tính dòng Clean (đã qua Q0–Q4 ở bước 4 và 9) ⇒ thứ hạng Top được tính lại mỗi khi Clean thay đổi.</li>
          <li>Phạm vi: Nhập khẩu (toàn cầu, Việt Nam, từng châu lục) · Xuất khẩu (toàn cầu, bán vào Việt Nam, từng châu lục xuất xứ).</li>
          <li>Xếp hạng theo <b>khối lượng</b> hữu ích khi nhiều nguồn vận đơn (BL) không có trị giá, nhưng lưu ý dữ liệu BL có thể trùng với hải quan.</li>
        </ul>
      </>
    ),
  },
  industry: {
    tagline: "Bổ sung thông tin ngành và phân khúc ngành cho doanh nghiệp dựa trên kết quả nghiên cứu.",
    purpose: "Khi mô tả hàng hóa chưa đủ thông tin để phân loại, có thể sử dụng ngành hoạt động của doanh nghiệp mua làm căn cứ bổ sung.",
    todo: "Tải danh sách doanh nghiệp cần nghiên cứu ở Bước 10, điền thông tin Ngành và Phân khúc ngành, rồi tải file lên công cụ và chọn Áp dụng. Nếu không có dữ liệu bổ sung, chọn Bỏ qua.",
    result: "Kết quả bổ sung các cột Ngành, Phân khúc ngành và Cách khớp cho từng dòng; đồng thời hiển thị danh sách doanh nghiệp thuộc nhóm Top còn thiếu thông tin ngành.",
    details: (
      <>
        <ul>
          <li>Đọc <b>mọi trang tính</b> của <b>mọi file</b> (bản cũ chỉ đọc trang tính đầu ⇒ mất dữ liệu các năm sau).</li>
          <li>Nhận cả tiêu đề tiếng Anh của bản cũ (<code>Purchaser_Standardize | Purchasing Country | Industry | Industry Segment</code>) lẫn tiếng Việt.</li>
          <li>So khớp theo <b>khóa lõi</b> của tên + quốc gia ⇒ tệp nghiên cứu cũ của bản cũ vẫn dùng được dù tên hiển thị đã thay đổi.</li>
          <li>Ngành là thuộc tính của doanh nghiệp ⇒ mặc định gán cho mọi dòng của doanh nghiệp (bản cũ chỉ gán cho dòng thuộc Top năm đó). Có tùy chọn quay về kiểu cũ.</li>
          <li>Cùng doanh nghiệp có nhiều ngành khác nhau giữa các tệp ⇒ dùng dòng tải sau, ghi vào danh sách xung đột.</li>
        </ul>
      </>
    ),
  },
  keywords: {
    tagline: "Tạo bộ phân khúc và từ khóa ngay trong công cụ, đồng thời xem trước phạm vi dữ liệu được nhận diện trước khi chạy phân loại.",
    purpose: "Xây dựng định nghĩa phân khúc theo mục tiêu nghiên cứu, chẳng hạn mục đích sử dụng, cấp chất lượng hoặc mã HS. Bạn có thể chủ động điều chỉnh tiêu chí phân loại.",
    todo: "Tại thẻ Soạn, cập nhật phân khúc và từ khóa → xem trước kết quả nhận diện và các gợi ý → bổ sung từ khóa phù hợp → chọn Áp dụng → lưu vào hồ sơ.",
    result: "Kết quả gồm bộ phân khúc dùng cho bước Phân loại, tỷ trọng trị giá đã được phân loại và danh sách từ khóa chưa khớp với dòng dữ liệu nào.",
    details: (
      <>
        <h4>Cách soạn</h4>
        <ul>
          <li>Mỗi thẻ là một phân khúc: tên + danh sách từ khóa (mỗi dòng một từ/cụm từ) + từ khóa loại trừ riêng.</li>
          <li><code>GALVANIZ*</code> — khớp mọi từ bắt đầu bằng GALVANIZ (GALVANIZING, GALVANIZED…).</li>
          <li>Loại trừ riêng: mô tả có “FEED GRADE” thì không xếp vào phân khúc Phân bón dù có chữ FERTILIZER.</li>
          <li>Hàng ngoài phạm vi (muối khác gốc, hợp chất cùng họ lẫn vào dữ liệu vận đơn) khai ở <b>bước 9 – Lọc dữ liệu</b> (từ khóa loại trừ riêng của từng sản phẩm mục tiêu): dòng khớp bị loại khỏi Clean theo Q2 trước khi phân loại. Dòng không nhận diện được sản phẩm bị loại theo Q0 ở bước 4.</li>
          <li>Thứ tự thẻ dùng để phân xử khi hai phân khúc hòa — dùng mũi tên để sắp xếp.</li>
        </ul>
        <h4>Xem trước độ phủ & gợi ý từ khóa</h4>
        <p>Chạy bộ phân khúc đang soạn trên dữ liệu Clean (không đổi kết quả hiện có): tỷ lệ trị giá được phân loại, từng phân khúc chiếm bao nhiêu, mô tả chưa phân loại lớn nhất. <b>Gợi ý</b> là các từ/cụm 2 từ xuất hiện nhiều (theo trị giá) trong mô tả chưa phân loại, đã bỏ từ chung chung (bao bì, đơn vị, số…) và từ có ở hơn một nửa số mô tả (thường là tên sản phẩm). Chọn phân khúc ở cột “Thêm vào” để thêm ngay.</p>
        <h4>Nhập / xuất Excel</h4>
        <p>Vẫn dùng được tệp kiểu cũ: <b>STT | Phân khúc 1 | Phân khúc 2 | …</b>, từ khóa liệt kê dưới mỗi cột, <code>-</code> ở đầu là loại trừ riêng. Cột <b>LOẠI TRỪ</b> (nếu có) được tự thêm vào từ khóa loại trừ của mọi sản phẩm mục tiêu (Q2, bước 9) — cần khai sản phẩm ở bước 4 trước khi nạp. Bộ đang soạn cũng xuất được ra Excel theo đúng định dạng này.</p>
      </>
    ),
  },
  classify: {
    tagline: "Phân loại từng giao dịch vào phân khúc phù hợp.",
    purpose: "Tạo trường Phân khúc cuối cùng để làm cơ sở cho các phân tích tiếp theo về giá và thị phần.",
    todo: "Chọn phương pháp phân loại phù hợp với mục tiêu nghiên cứu, sau đó chọn Chạy. Kiểm tra mục Mô tả chưa phân loại để bổ sung từ khóa tại Bước 12 nếu cần.",
    result: "Kết quả gồm các trường Phân khúc cuối cùng, Cách phân loại và Chi tiết từ khóa khớp, cùng thống kê về mức độ khớp của từng từ khóa.",
    details: (
      <>
        <h4>Cách xác định phân khúc (theo ý đồ nghiên cứu)</h4>
        <ul>
          <li><b>Từ khóa trước, ngành doanh nghiệp dự phòng</b> (mặc định): phân khúc theo mô tả hàng hóa; dòng không khớp thì lấy ngành của doanh nghiệp mua.</li>
          <li><b>Ngành doanh nghiệp trước, từ khóa dự phòng</b>: khi câu hỏi là “ai mua, dùng vào ngành nào” và đã có Industry Master.</li>
          <li><b>Chỉ theo từ khóa</b> hoặc <b>Chỉ theo ngành của doanh nghiệp mua</b>: tách bạch hoàn toàn hai cách tiếp cận.</li>
          <li>Dòng không nhận diện được (Q0, bước 4) và hàng ngoài phạm vi (Q2, bước 9) đã bị loại khỏi Clean — các dòng này được ghi Phân khúc cuối cùng = “Ngoài phạm vi sản phẩm” ở sheet Full. Thống kê phân loại chỉ tính dòng Clean.</li>
        </ul>
        <F>{"Mặc định:\n1. Khớp từ khóa phân khúc → Phân khúc theo từ khóa\n2. Không khớp, doanh nghiệp có ngành → Phân khúc ngành (dự phòng)\n3. Còn lại → Chưa phân loại"}</F>
        <h4>Khớp theo mã HS</h4>
        <p>Chọn “Mô tả + mã HS” để nối mã HS (chỉ phần chữ số) vào mô tả khi so khớp ⇒ dùng được từ khóa như <code>111120*</code> để tách phân khúc theo mã HS chi tiết.</p>
        <h4>Khi mô tả khớp nhiều phân khúc</h4>
        <p>Chọn phân khúc có <b>nhiều từ khóa khớp nhất</b>; hòa ⇒ phân khúc có từ khóa <b>dài/cụ thể hơn</b>; hòa nữa ⇒ theo thứ tự cột. Hai trường hợp hòa được đánh dấu "nên rà soát".</p>
        <h4>Khớp theo từ nguyên vẹn (mặc định)</h4>
        <p>"UREA" không khớp "THIOUREA", "SA" không khớp "SALT". Không phân biệt hoa/thường, có dấu/không dấu. Chế độ "chứa chuỗi" giữ hành vi bản cũ.</p>
        <h4>Đối chiếu từ khóa – ngành</h4>
        <p>Khi dòng có cả phân khúc từ khóa và phân khúc ngành mà hai giá trị khác nhau ⇒ cột "Đối chiếu từ khóa – ngành" = Khác nhau (nên rà soát).</p>
      </>
    ),
  },
  iqr: {
    tagline: "Phát hiện các mức giá bất thường trong từng phân khúc theo từng năm.",
    purpose: "Hỗ trợ nhận diện những mức giá có thể phát sinh do sai đơn vị tính hoặc lỗi nhập liệu, để phân biệt với biến động giá của thị trường.",
    todo: "Giữ thiết lập mặc định (k = 1,5), hoặc chọn tính toán trên log(giá) nếu khoảng giá trong phân khúc chênh lệch lớn, sau đó chọn Chạy.",
    result: "Kết quả gồm cột Kiểm tra IQR, ngưỡng giá dưới và trên, bảng thống kê và biểu đồ hộp theo từng phân khúc.",
    details: (
      <>
        <F>{"Chỉ dòng Clean; nhóm = Năm × Phân khúc cuối cùng (thêm Sản phẩm mục tiêu khi khai từ 2 sản phẩm)\nGiá = Đơn giá (USD/tấn) > 0, không gồm dòng có cờ giá/tấn phi lý (bước 9)\nQ1, Q3 tính như Excel QUARTILE.INC (nội suy tuyến tính)\nNgưỡng dưới = Q1 − k × IQR; Ngưỡng trên = Q3 + k × IQR"}</F>
        <ul>
          <li>Dòng ngoại lai chỉ gắn cờ, vẫn nằm trong Clean; bước 15 mặc định không dùng các dòng này để tính giá.</li>
          <li>Bản cũ lấy tứ phân vị bằng <code>sorted[floor(n × 0,25)]</code> — với n nhỏ Q3 có thể bằng giá trị lớn nhất ⇒ không bao giờ phát hiện được giá trị ngoại lai phía trên. Đã thay bằng chuẩn Excel để kết quả kiểm tra lại được trên Excel.</li>
          <li>Nhóm có ít hơn số giá tối thiểu ⇒ "Không đủ dữ liệu" (không kết luận).</li>
          <li>Phân phối giá lệch phải (giá thuốc thử gấp 100 lần giá phân bón) ⇒ ngưỡng dưới âm, chỉ lọc được phía trên. Tùy chọn <b>logarit của giá</b> xử lý tốt hơn.</li>
        </ul>
      </>
    ),
  },
  metrics: {
    tagline: "Tổng hợp số dòng, lượng, trị giá và giá bình quân của từng phân khúc trên dữ liệu Clean.",
    purpose: "Cung cấp số liệu tổng hợp phục vụ báo cáo, gồm quy mô và mặt bằng giá của từng phân khúc qua các năm.",
    todo: "Giữ mặc định (không dùng dòng có cờ để tính giá) hoặc bật tính giá trên mọi dòng để so sánh, sau đó chọn Chạy.",
    result: "Kết quả gồm bảng chỉ số theo phân khúc, biểu đồ so sánh giá khi bỏ/giữ dòng có cờ, bảng tổng hợp nhiều năm.",
    details: (
      <>
        <F>{"Chỉ dòng Clean (Giữ lại sau lọc = Có)\nSố dòng, Trị giá: mọi dòng Clean của phân khúc\nLượng (tấn): mọi dòng quy đổi được về tấn (Unit (final) = TNE), kể cả dòng có cờ\nGiá bình quân = Σ Trị giá / Σ Lượng (tấn)   (bình quân gia quyền theo lượng)"}</F>
        <h4>Dòng có cờ</h4>
        <ul>
          <li>Dòng <b>ngoại lai IQR</b> và dòng <b>giá/tấn phi lý</b> vẫn được cộng vào số dòng, trị giá và lượng, nhưng mặc định không dùng để tính giá bình quân, trung vị, P25, P75.</li>
          <li>Bật “Tính giá trên cả dòng có cờ” để xem giá thay đổi bao nhiêu; bảng chỉ số luôn kèm cột giá khi tính cả dòng có cờ để so sánh.</li>
          <li>Khai từ 2 sản phẩm mục tiêu trở lên ⇒ chỉ số tách theo Sản phẩm × Phân khúc, kèm dòng tổng của từng sản phẩm.</li>
        </ul>
      </>
    ),
  },
  export: {
    tagline: "Xuất báo cáo kiểm tra và dữ liệu chi tiết sang Excel.",
    purpose: "Bàn giao kết quả có thể kiểm tra và đối chiếu: mỗi chỉ tiêu đều đi kèm thông tin về cột dữ liệu và nhật ký xử lý liên quan.",
    todo: "Chọn ngôn ngữ hiển thị tiêu đề cột, sau đó tải Báo cáo kiểm tra và file dữ liệu chi tiết của từng năm.",
    result: "Báo cáo gồm 19 sheet, bao gồm từ điển cột và cấu hình xử lý; dữ liệu chi tiết mỗi năm một file, gồm sheet Full và sheet Clean.",
    details: (
      <>
        <ul>
          <li><b>Báo cáo kiểm toán</b>: tổng quan, chất lượng, bổ sung/đối chiếu, đơn vị, từ điển doanh nghiệp, biến thể tên để sửa, giá trị thay thế, nhận diện sản phẩm (Q0), lọc Full → Clean (Q0–Q4, giá tham chiếu theo sản phẩm), nhóm doanh nghiệp Top, ngành, từ khóa, phân loại, IQR, chỉ số, tổng hợp nhiều năm, từ điển cột, cấu hình.</li>
          <li><b>Sheet Full</b>: mọi dòng; mọi cột gốc + cột tính toán (bỏ cột xếp hạng và Hệ số quy đổi) + Sản phẩm nhận diện, Giữ lại sau lọc, Lý do loại, Ghi chú phạm vi + 4 cột (final) ở cuối.</li>
          <li><b>Sheet Clean</b>: chỉ dòng Giữ lại sau lọc = Có; cột rút gọn: Nguồn dữ liệu, Mã HS (chỉ chữ số), Mô tả, cột gốc chưa ánh xạ (vd SITC), tên & mã doanh nghiệp, quốc gia, châu lục, độ tin cậy, cờ rủi ro, phân khúc, các cờ kiểm tra, Ngày (chuẩn hóa), Nguồn - Dòng Excel và 4 cột (final).</li>
          <li>Nguồn - Dòng Excel có ở cả hai sheet để tra ngược từ Clean về Full; Clean thêm Tên tệp / Tên trang tính khi một năm gộp nhiều nguồn.</li>
          <li>Tiêu đề tiếng Anh dùng khi cần tương thích công thức/pivot cũ.</li>
        </ul>
      </>
    ),
  },
  review: {
    tagline: "Hướng dẫn rà soát bộ dữ liệu đã xử lý: dòng nào đã bị loại khỏi Clean, dòng nào chỉ gắn cờ, cột nào cần đối chiếu chéo.",
    purpose: "Giúp nhóm kiểm tra kết quả lọc Full → Clean và thống nhất cách xử lý các dòng có cờ, để bộ dữ liệu dùng cho báo cáo chỉ gồm giao dịch đúng sản phẩm, không trùng và có số liệu tin cậy.",
    todo: "Xem các trường hợp và số dòng phát sinh, tải Tệp rà soát dữ liệu, điền cột Quyết định cho từng dòng, sửa tại gốc những lỗi sửa được trong công cụ rồi chạy lại.",
    result: "Bảng trường hợp cần rà soát theo ba mức xử lý, các cặp cột cần đối chiếu chéo và tệp Excel rà soát (mỗi trường hợp một trang tính, có cột Quyết định & Ghi chú).",
    details: (
      <>
        <h4>Ba mức xử lý</h4>
        <ul>
          <li><b>Đã loại khỏi Clean</b> (bước 4 và 9): Q0 không nhận diện được sản phẩm, Q1 trống cả ba giá trị gốc, Q2 ngoài phạm vi nghiên cứu, Q3 đơn giá × lượng không khớp trị giá, Q4 trùng giữa các nguồn. Chỉ cần kiểm tra quy tắc không loại nhầm.</li>
          <li><b>Trong Clean, không dùng tính giá</b>: giá/tấn phi lý, ngoại lai IQR, không quy đổi được về tấn, thiếu trị giá.</li>
          <li><b>Trong Clean, ghi chú</b>: nghi trùng giữa các nguồn chưa loại, dòng trùng lặp trong cùng nguồn, xuất xứ trùng nước nhập khẩu, doanh nghiệp không xác định, người mua là đơn vị giao nhận, gộp tên cần rà soát, phân khúc từ khóa khác phân khúc ngành, chưa phân loại, ngày khác năm của trang tính.</li>
        </ul>
        <h4>Nguyên tắc</h4>
        <ul>
          <li>Sửa tại gốc trước khi xóa dòng: từ khóa nhận diện (bước 4), từ khóa loại trừ và thứ tự nguồn (bước 9), ngưỡng lệch (bước 8), hệ số đơn vị (bước 7), từ điển doanh nghiệp (bước 5) — rồi chạy lại để mọi số liệu nhất quán.</li>
          <li>Dòng quyết định bỏ thêm: tra theo Nguồn - Dòng Excel trong sheet Clean; sheet Full vẫn giữ để truy vết.</li>
          <li>Một dòng có thể thuộc nhiều trường hợp — xử lý theo mức nặng nhất.</li>
          <li>Ghi vào báo cáo số dòng và trị giá bị loại theo Q0–Q4 và số dòng có cờ.</li>
        </ul>
      </>
    ),
  },
};
