# Cargo G5 — tiếp nhận kết quả kiểm lại độc lập lần 2

Status: REVIEWED_TECHNICAL
Risk: R2
Worker: Codex Local
Reviewer: Claude Local independent reviewer

Ngày 08/12/2026, Local Root tiếp nhận kết luận **ĐẠT** từ LAW `95d4394:roadmap/RECHECK2_CLAUDE_G5_SCST_3D_2026-12-08.md`, SHA-256 `eb1d0626e8ef036bf91b94f230c61501d3351f2dab2443b4de8c7c32c834ad5b`. Claude kiểm đúng bản bàn giao `e56e962` trên nhánh `codex/g5-3d-view-controls`. Commit mã cuối là `52b82c015630cee145a4fe61135f1dfad5f2f412`.

## Bằng chứng được tiếp nhận

Sau HOLD tại `1cdbf2f`, Claude xác nhận cả ba điểm sửa. S4 giữ màu lỗi của B10 khi chọn B02 và khôi phục màu cả 15 bó sau khi bỏ chọn. S5 giữ màu gốc hoặc màu cảnh báo của các bó khác khi quan hệ chưa xác định, trên cả bốn chế độ hiển thị. S6 chờ B02 có màu chọn `#23212e` trước khi kiểm vắng màu quan hệ.

Claude chạy lại pytest (909/909), build (đạt, còn cảnh báo kích thước chunk) và Playwright (72/72). DB chủ dự án có cùng SHA-256 trước và sau lượt kiểm. Manifest khớp 10/10 tệp gồm 3 HTML và 7 ảnh. [Bản xuất, ảnh và hướng dẫn](SCST_3D_G5_EVIDENCE/worker-return.md).

## Tồn đọng sau FREEZE

- G5-N4. Ca sup03 budget có thể chạy chậm khi máy tải nặng. Lượt kiểm lần 2 đạt. Theo dõi ở làn bảo trì bài kiểm.
- G5-N5. Ca một bó được hai bó đỡ đã kiểm ở mức hàm. Có thể bổ sung ca trình duyệt xác nhận cả hai bó đỡ cùng được tô.
- G5-N6. Trong ứng dụng, khi còn 0 bó hiện, bài kiểm xác nhận giá trị camera hữu hạn. Còn thiếu đối chiếu trục nhìn như ở file offline.
- G5-N7. Màu xám #b9c1c5 trên nền #eaf0ed còn nhạt (tương phản khoảng 1,6:1).
- G5-N9. Trong WebGL offline, màu chọn hoặc màu quan hệ đè màu cảnh báo trên chính bó đang chọn, bó đỡ trực tiếp hoặc bó cần nhấc trước. Hành vi có từ trước S1. Cảnh báo vẫn hiện bằng chữ trong danh sách lỗi. Viền cảnh báo là một hướng cải tiến.

## Quyết định kỹ thuật

Local Root đóng WO G5 và chuyển phiên sang **FREEZE**. N4–N7 và N9 là các ghi chú không chặn. Chủ dự án quyết định riêng nghiệm thu nghiệp vụ, gộp nhánh G5 vào main và push lên remote PUBLIC.
