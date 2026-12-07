# SCST G5 — khảo sát phương án xếp hầm

## Intake và thiết kế

Chủ Cargo mở G5 ngày 07/12/2026 theo B1 trên main 23a9649. Người đọc cần xem phần hàng dưới một cao độ tầng, hiểu quan hệ đỡ và định hướng cùng một phương án trong ứng dụng hoặc HTML đã lưu. Trần 150 phút bao gồm sửa sau review. Codex Local Root thi công trên nhánh riêng, Claude review độc lập trước FREEZE. Chủ dự án quyết định nghiệm thu nghiệp vụ, merge và push.

## G5 acceptance

| ID | Tiêu chí và bằng chứng |
|---|---|
| G5-01 | Cả hai viewer hiện “Đang hiện X/Y bó”, Y là tổng bó đã đặt. Có ít nhất hai tầng khác nhau mới cho chọn Tất cả hoặc Tầng 1 (sàn) hoặc Đến tầng k theo số hiển thị của bảng, bắt đầu từ 1. X là giao của layer ≤ k − 1 và các bó đã đến bước trong trình tự đầy đủ. Đổi tầng giữ bước, phát lại giữ bộ lọc. SVG vẽ bó cao nhất còn thấy của mỗi cột. |
| G5-02 | Theo snapshot đầy đủ, từ mã chọn lấy supported_by trực tiếp và duyệt ngược bắc cầu tới mọi bó cần nhấc trước. Tách ba màu cho đang chọn, đỡ trực tiếp, cần nhấc trước; làm mờ bó khác. Hiện chú giải và danh sách mã bằng chữ cả khi lọc ẩn. Thiếu dữ liệu, mã tham chiếu hỏng, chu trình hoặc cảnh báo đỡ thì ghi “chưa xác định được” và bỏ tô quan hệ. |
| G5-03 | Nhìn trên, Nhìn mạn, Nhìn đầu hầm (dọc X) và Vừa khung theo khối bao hàng ở cả hai viewer. Nếu cảnh trống dùng khung hầm làm dự phòng. |
| G5-04 | Kiểm trên bố trí tổng hợp 15 bó, ở tầng 0 còn 8. P04 có P05 phía trên, B03 có B02 đỡ trực tiếp. Kiểm camera và SVG hai bản, ảnh desktop và 390 px. Pytest, build, Playwright đầy đủ. HTML offline giữ CSP hash, MIT, ≤5 MB, 0 truy cập mạng/lưu trình duyệt. |

Chỉ frontend, test và hồ sơ. DA01 giữ projection và mã bó; DA02 dùng SCST_DATA_DIR tạm; DA03 chỉ thể hiện quan hệ hình học; DA04 dùng lại three, trình tự G2 và bộ xuất G3; DA05 kiểm trên bản tải thực tế. Không mở DB nghiệp vụ, cài thêm dependency, merge hay push.
