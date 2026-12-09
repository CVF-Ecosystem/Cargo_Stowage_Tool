# Cargo G6 — bàn giao cho Claude review

Status: WORKER_RETURN
Risk: R2
Worker: Codex Local
Reviewer: Claude Local (pending independent review)

**Commit mã cuối cùng** `c657b3406d2c280641ac8a843f9bdda6650baa2c` trên `codex/g6-3d-presentation`, từ `main@0c2fe02`. SPEC/WO ở `c5fcd47`. G6 đang ở REVIEW. [SPEC](../../specs/SCST_3D_G6.md) · [WO](../../work_orders/SCST_3D_G6.md).

## Cách dùng cho chủ dự án

1. Mở một phương án. Trong **Tô theo**, chọn loại hàng, khối lượng, thứ tự xếp hoặc nhóm nguồn Excel. Đọc chú giải cạnh cảnh. Thang đậm dần theo khối lượng hoặc bước xếp. Nhóm nguồn đông nhất có màu riêng cho tối đa bảy nhóm. Nếu trình tự chưa hợp lệ, viewer hiện lý do ngay trên trang.
2. Rê chuột hoặc chạm vào bó để đọc thẻ. Trong mặt bằng, dùng Tab để chuyển giữa các bó. Thẻ ghi tầng từ 1 và các mã bó đỡ trực tiếp. Khi chọn một bó, chú ý cả dấu cảnh báo và thông tin bằng chữ.
3. Mở **Báo cáo** của bản đã lưu. Bấm **Chụp bộ ảnh** để xem bốn góc, rồi **Tải ảnh PNG**. Muốn khung cuối tập trung vào một bó, hãy chọn bó đó trước. Nút **Chụp ảnh 3D** vẫn chụp một ảnh. Trong HTML offline, **Tải ảnh PNG** tạo bộ ảnh ngay trên máy. Khi trình duyệt không mã hóa PNG từ mặt bằng được, viewer thông báo và tải SVG.

## Kết quả tự kiểm

| Mốc | Đối chiếu |
|---|---|
| G6-01 | Đã đối chiếu bốn cách tô, thang tấn và bước, bảy nhóm/dư nhóm/thiếu nguồn. Đổi màu giữ góc nhìn, bó chọn, bộ lọc và bước phát lại. Cảnh báo khối bao vẫn nhận ra ở cả bốn renderer; ca lỗi hình học khóa cách tô thứ tự kèm lý do. G5-N9 đã xử lý: WebGL offline ưu tiên màu lỗi/cảnh báo ngay cả trên bó liên quan. |
| G6-02 | Thẻ hiển thị dữ liệu của bó sau hover, chạm hoặc focus SVG. Đã kiểm mã, tên, khối lượng, kích thước, tầng, bó đỡ, nguồn và cảnh báo. Kiểm ký tự giống thẻ HTML trong tên, lỗi và thông điệp notices hiển thị nguyên văn, không sinh phần tử. Ca notices bổ sung bằng chứng cho G4-N1. |
| G6-03 | Chụp đơn vẫn hoạt động. Đã kiểm PNG 2 × 2 từ trang báo cáo và HTML tải thật trong WebGL/SVG. Bốn khung có hình; ảnh có tên phương án, ID, giờ +07, cách tô, mức tầng, chú giải và miễn trừ. Việc chụp giữ trạng thái đang xem. |

Ở lượt hồi quy đầu trên `6567cf7`, 67/75 bài Playwright đạt. Tám bài cùng gặp nhãn mơ hồ giữa bộ lọc nhóm và ô tô theo thuộc tính. Commit mã cuối gán tên truy cập “Tô theo” cho ô mới; các bài hồi quy lọc nhóm giữ nguyên.

Pytest **909/909**, TypeScript/Vite **đạt**, Playwright **75/75**. Đã chạy bằng môi trường Cargo cục bộ, Playwright khởi động API với `SCST_DATA_DIR` tạm. Docker Desktop Linux engine không sẵn sàng. Pytest có cảnh báo deprecation TestClient/httpx, build có cảnh báo kích thước chunk three. Workspace doctor kế thừa độ lệch S3 **26/29**. Không mở DB nghiệp vụ; `7797da30…` là mốc đã ghi trước đây.

## Dữ liệu, đo hiệu năng và file bàn giao

Fixture hoàn toàn tổng hợp, gồm phương án minh họa 20 bó đã đặt, một mẫu loại trừ, hai tầng, chín nhóm giả lập và một biến thể lỗi. Playwright lưu phương án tổng hợp bằng API trên DB tạm. Ở biên API trình duyệt, fixture bổ sung dữ liệu nguồn Excel, packing, thông điệp thử và projection 2.000 bó. Enum tên dataset cũ trong fixture là yêu cầu kiểu dữ liệu. Bằng chứng không chứa bản ghi Excel, hàng hóa hoặc tàu thực. SHA-256 nguồn fixture (LF) `b75bc2b79e4ff0df25097f254142ca0897680d7e5f48da03738985df9d970c91`. [Dữ liệu ca](synthetic-case.json) · [Mã fixture](../../../tests/browser/fixtures/g6-presentation.ts).

Trên Chromium 156.0.8078.4, máy 12th Gen Intel(R) Core(TM) i5-1240P, HTML tải thật 2.000 bó nặng **1,440,060 byte**. Từ điều hướng đến WebGL sẵn sàng **386.3 ms**. Từ chuyển chuột đến nội dung thẻ **61.9 ms** ở ứng dụng và **102.6 ms** ở offline. Với 150 sự kiện liên tiếp, số lần raycast lần lượt là 1 và 1. Trong phép đo xen kẽ cùng một payload 2.000 bó, trung vị của bốn lượt sau làm nóng là **413.1 ms** ở G5 và **414.8 ms** ở G6. Kết quả chỉ áp dụng cho máy thử. [Số đo lượt chạy](g6-2000-metrics.json) · [Đối chiếu G5/G6](performance-comparison.json).

[HTML phương án mẫu](g6-synthetic.html) có 601,155 byte. [HTML ca 2.000 bó](g6-2000.html). [HTML kiểm văn bản](g6-literal-markup.html) chứa các chuỗi thử vô hại trong tên bó, thông điệp và notices. [Bộ ảnh SVG dự phòng](offline-svg-encoding-fallback.svg) được tải khi phép thử mô phỏng trình duyệt không mã hóa được PNG. Các file tải giữ CSP ghim hash, nguyên văn giấy phép three, dưới 5.000.000 byte. Trình duyệt thử ở chế độ offline, không ghi storage hoặc gọi mạng. [Ảnh ghép ứng dụng](app-report-composite.png) · [Ảnh ghép WebGL offline](offline-webgl-report-composite.png) · [Ảnh ghép SVG offline](offline-svg-report-composite.png) · [Màu khối lượng 390 px](app-webgl-mass-390.png) · [Thẻ 390 px](offline-svg-card-390.png). [Mã băm tất cả đầu ra](OUTPUTS.sha256).

Thời gian Codex làm việc khoảng **33/180 phút**, tính hai phiên ngày 08 và 09/12, trừ quãng nghỉ giữa hai phiên. Claude giữ một lượt review độc lập cuối. Nghiệm thu nghiệp vụ, merge và push thuộc chủ dự án.
