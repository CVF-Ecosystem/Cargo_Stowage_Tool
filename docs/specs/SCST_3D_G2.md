# SCST 3D — đặc tả phát lại minh họa G2

Status: APPROVED

Cargo_Stowage_Tool · 07/12/2026 · Local Root / SPEC_AUTHOR · R2 · baseline `940c81d2b6e1218a2e006f63de1ff1819e3034a0`.

B1 và mục 2 của bản chốt LAW `../local-agent-workspace/roadmap/ROADMAP_3D_VA_CAPABILITY_CHOT_2026-12-07.md` (SHA-256 `631222fb57cff2c309f6fc56b4af7b4b581653bea55b2d2d356e808bfcb17574`, Claude và Codex đồng ý ngày 07/12) là căn cứ. Quyền thi công của lần này chỉ chọn G2-01 qua work order. G1 cung cấp bằng chứng đóng gói trong `docs/reviews/SCST_3D_G1_EVIDENCE`. Áp dụng SCST-DA01–DA05 tại `docs/project/SCST_CVF_DEVELOPMENT_ADOPTION.md`. M3b cần số đo hầm, ca thật và dữ liệu tải. Chủ dự án giữ quyền nghiệm thu nghiệp vụ.

## INTAKE và DESIGN

Câu hỏi cho người xem là “Bó nào hiện có cảnh báo hình học, ở đâu và vì sao?”. Hai đầu ra là xem theo bước trong viewer và một HTML tương tác cùng snapshot để mở ngoài app. Báo cáo giữ nhãn chất lượng đầu vào, hầm ước tính và giới hạn đã ghi trong `docs/SCST_MVP_HANDOFF.md` dòng 39–49. Trình tự mang nhãn **trình tự minh họa suy từ phương án**, dựa trên dữ liệu tư thế cuối và quan hệ đỡ. Phần xếp dỡ ngoài hiện trường, tải sàn, tải chồng, chằng buộc, tính ổn định và sức bền thuộc phần chưa kiểm.

D1. Dùng `Plan`, `Placement`, kiểm tra và viewer sẵn có. Mỗi bó xuất hiện một lần. Mỗi bó đỡ hợp lệ đi trước bó được đỡ. Trong các bước có thể chọn ở cùng thời điểm, sắp theo `layer, z_mm, y_mm, x_mm, unit_id`. Nếu quan hệ thiếu/sai hoặc không lập được thứ tự, hiển thị vấn đề, giữ mặt bằng phương án và cho người xem xác định các bó liên quan. Ở vùng dữ liệu đó, không suy thành các bước hợp lệ. Dùng lỗi từ Cargo, giữ riêng `SUPPORT_MISSING`, `LAYER_UNSUPPORTED`, `OUT_OF_BOUNDS` và cảnh báo chỉ có khối bao. Căn cứ `services/backend/app/domain/model/__init__.py` dòng 73–80, 114–126 và `services/backend/app/domain/rules/__init__.py` dòng 47–67, 139–147.

D2. Viewer thêm phát/tạm dừng, bước trước/sau, về đầu, chỉ số bước và tốc độ 0.5×/1×/2×. Khi giảm chuyển động, giữ thao tác từng bước và bỏ chuyển động không cần thiết. Mặt bằng 2D hiển thị cùng snapshot và cảnh báo khi WebGL lỗi. Ý tưởng nhìn theo bước và tốc độ từ demo SATESCO. Giao diện, dữ liệu và code của Cargo được tái dùng tại đúng phần đang sở hữu.

D3. HTML lấy từ snapshot đã lưu và projection báo cáo M2d. Gắn ID snapshot, revision, ID bó, tổng, cảnh báo và giới hạn nghiệp vụ. Giữ provenance/revision và cách cảnh báo của M2d. Không nhúng DB, đường dẫn máy, thông tin tài khoản, các snapshot khác hay dữ liệu ngoài màn hình được duyệt cho bản xuất. Dữ liệu JSON nhúng tách khỏi JS và làm an toàn với ký tự kết thúc thẻ. Hiện nhãn bằng `textContent`. Không cần mạng, lưu browser hoặc cài gì ở máy nhận.

D4. Dùng Vite 6.4.5 đã khai trực tiếp, với library build IIFE, một chunk và inline dynamic imports. Không dựa vào việc gọi trực tiếp esbuild gián tiếp. Nhúng bundle và văn bản MIT của three 0.187.0, tách JSON đã escape khỏi mã. SHA-256 và danh mục module nằm trong bằng chứng mẫu.

Bản xuất G3 mặc định dùng khối bao hoặc bó giản lược. Giới hạn 5.000.000 byte cho cả HTML. Đo từ mở file đến khi scene hoặc mặt bằng sẵn sàng trên snapshot lớn nhất được phép sử dụng, ghi kích thước, số bó, thời gian đo và cấu hình máy. Chế độ chi tiết chỉ xét nếu có bằng chứng riêng về kích thước và khả năng tương tác. Giữ trong phạm vi G3.

## Tiêu chí nghiệm thu theo mốc

| ID | Điều kiện đo được | Bằng chứng cần nộp |
|---|---|---|
| G1-01 | Trên mẫu tổng hợp, 1 file tự chứa, 0 import ngoài, license hiện diện, nhãn có ký tự kết thúc script hiển thị như chữ và không sinh phần tử HTML | `SYNTHETIC_OFFLINE.html` và `PACKAGING_EVIDENCE.json`. Đã kiểm nguyên mẫu 2 bó tổng hợp, với Chrome tại viewport 1000px và 390px, ở chế độ offline. |
| G2-01 | Cùng snapshot cho cùng thứ tự, quan hệ đỡ trước bó được đỡ. Điều khiển bước, tạm dừng, tốc độ và giảm chuyển động hoạt động. Ca thiếu đỡ/vượt biên giữ đúng mã và định vị bó | Một spec Playwright với fixture tổng hợp cho ca đúng và ca lỗi (bao gồm vòng hoặc ID đỡ thiếu), kiểm thuần trong phạm vi cho phép, ảnh desktop/màn hẹp, hồi quy backend và browser của Cargo. |
| G3-01 | Bản xuất nghiệp vụ từ cùng snapshot khớp revision, tập ID, tổng và cảnh báo với model báo cáo/XLSX. Mở file trực tiếp, 0 request ngoài, 0 lưu browser của bản xuất, SVG khi không có WebGL, tối đa 5.000.000 byte, đo thời gian mở trên snapshot lớn nhất có quyền dùng | So HTML/XLSX/projection trên cùng snapshot tổng hợp đã lưu, kiểm Chrome offline với hai chế độ renderer, kiểm đầu vào nhãn và ảnh desktop/màn hẹp. |
| G4-01 | Reviewer độc lập kiểm đúng revision; có bản giao và hướng dẫn ngắn; ghi phần nghiệm thu owner và trạng thái FREEZE theo quy trình Cargo | Review và hồ sơ giao/đóng. Nếu G3 hết trần, chỉ ghi G2 đã được review theo phạm vi thực tế. |

## Kết quả G1 và phạm vi G2

G1 kiểm trên hai bó tổng hợp. HTML 517.468 byte, SHA-256 `30e6c704475655e67c23796ea688614126a49c8bb282de3f1d7564c5d73210b0`, chạy Chrome offline ở 1000 px WebGL và 390 px SVG. G2 áp dụng D1–D2 cho viewer hiện có, giữ nhãn hầm ước tính và đọc cảnh báo phần kiểm tra Cargo. D3–D4 mô tả đích G3, chờ lệnh riêng. G2 sử dụng dữ liệu kiểm thử tổng hợp. Bằng chứng G1 chỉ chứng minh đường đóng gói kỹ thuật.
