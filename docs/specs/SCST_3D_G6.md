# Cargo G6 — trình bày phương án xếp hàng

Chủ dự án mở cả ba mục ngày 08/12 theo B1. Nền main 0c2fe02. Dùng projection và trình tự hiện có, một bộ quy tắc màu, thông tin và ghép ảnh cho ứng dụng và file tải thật. Claude kiểm độc lập sau bàn giao. Trần 180 phút gồm sửa sau review.

## G6 acceptance

| ID | Yêu cầu và phép kiểm |
|---|---|
| G6-01 | Tô theo loại hàng (mặc định), khối lượng, thứ tự đầy đủ hoặc nhóm nguồn. Nhóm xếp theo số bó giảm dần rồi mã tăng dần, lấy bảy nhóm đầu, tách nhóm khác và thiếu nguồn. Hiện min/max tấn hoặc bước 1/N. Vô hiệu thứ tự khi trình tự lỗi, có lý do. Đổi cách tô giữ nguyên lựa chọn, camera, bước và lọc tầng. Kiểm màu lỗi ở bốn cách tô và cả bốn renderer khi chọn. |
| G6-02 | Rê chuột có giới hạn tần suất, chạm để chọn và mở thẻ, focus SVG bằng phím. Thẻ ghi mã/tên, loại, tấn, kích thước như bảng, tầng từ 1, đỡ trực tiếp, nhóm Excel và mã/chữ cảnh báo. Dựng chữ bằng textContent, kiểm cả notices và tên/thông điệp có ký tự HTML. Thẻ nằm ngoài nhóm điều khiển, vừa màn 390 px. Đo độ trễ trên 2.000 bó tổng hợp. |
| G6-03 | Giữ nút chụp đơn. Chụp bộ ảnh xem trước và tải PNG 2 × 2 với góc trên/mạn/đầu hầm/bó chọn hoặc vừa khung. File offline có nút tải PNG. SVG dùng mặt bằng; trường hợp thực sự không mã hóa PNG được ghi lý do khi xuất SVG. Ghi tên, mã snapshot, giờ +07, cách tô, tầng, chú giải, miễn trừ. Khôi phục camera và trạng thái sau chụp. WebGL vẽ và sao chép ngay trong cùng tác vụ. |

## Màu và thứ tự thể hiện

Giữ màu theo loại hiện có. Thang khối lượng xanh lá từ #d6f4d2 đến #17613c; thang bước tím từ #eee5fa đến #593b79. Chọn hai thang đơn sắc để độ đậm tăng cùng đại lượng. Bảy sắc nhóm #147d68, #8172ad, #99b14e, #537c99, #a58252, #658850, #866782; nhóm khác #858982, thiếu nguồn #e4e0d8. Tách bảng thuộc tính khỏi đỏ/cam cảnh báo và bộ màu quan hệ G5. Chọn, đỡ trực tiếp, phải nhấc trước và mờ theo G5. Giữ dấu lỗi riêng trên bó liên quan bằng viền hoặc màu cảnh báo ưu tiên ở renderer thiếu viền.

Chỉ dùng DB tạm. HTML giữ CSP ghim hash, MIT three, ≤5 MB, 0 lưu trữ, 0 mạng, 0 innerHTML. Bằng chứng chỉ dùng fixture tổng hợp. Ghi hash, số đo ca 2.000 bó, ảnh desktop/390, hai ảnh ghép và file HTML thật. Chạy pytest, build và Playwright toàn bộ.
