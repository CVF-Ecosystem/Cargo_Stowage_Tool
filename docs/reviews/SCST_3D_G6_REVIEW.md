# Cargo G6 — tiếp nhận kiểm lại và FREEZE

Status: REVIEWED_TECHNICAL
Risk: R2
Worker: Codex Local
Reviewer: Claude Local independent reviewer

Ngày 09/12/2026, Local Root Cargo tiếp nhận kết luận **ĐẠT** ở LAW `c52125e:roadmap/RECHECK_CLAUDE_G6_SCST_3D_2026-12-09.md`, SHA-256 blob Git `4cfc01c56194a61e14a91f52ed1e94c9d32bb24a9014ed9e2169163c6f3c9e27`. Claude kiểm bản bàn giao `8607b86` trên nhánh `codex/g6-3d-presentation`, mã cuối `1dc5402`. S1–S6 và N1 đã đóng.

Claude chạy lại pytest **909/909**, build đạt và Playwright **77/77**, gồm cả ca sup03 budget. Claude xác nhận DB chủ dự án giữ mã băm `7797da30…`, manifest khớp 51/51 tệp và cả năm bản HTML dưới 5 MB, có CSP ghim hash và giấy phép MIT của three. [Ảnh, bản xuất và hướng dẫn](SCST_3D_G6_EVIDENCE/worker-return.md).

## Tồn đọng khi PARKED

- **R-N1.** Ảnh ghép của ứng dụng dùng lại chú giải trên màn hình (`Viewer.tsx:220-233`, truyền vào ở `:277`).
  - Khi có bó đang chọn, chú giải luôn thêm "Bó đỡ trực tiếp", "Bó phía trên cần nhấc trước" và "Bó khác", kể cả khi không khung nào có màu đó. Ví dụ: SVG ứng dụng không bao giờ vẽ màu làm mờ trong ảnh ghép.
  - Offline đã lọc đúng (`viewer.ts:856-862`), nên hai bản ảnh ghép lệch nhau ở chú giải.
  - Màu "Tô theo" vẫn đúng, chỉ dư mục chú giải. Khi mở lại thì dùng chung bộ lọc của offline.
- **R-N2.** Bài kiểm chưa thật sự kiểm việc khôi phục màu instance sau khi chụp ở WebGL offline. `data-unit-colors` chỉ được ghi trong `draw`. Mã hiện đúng. Có thể bổ sung bằng cách đọc pixel canvas trước và sau khi chụp.
- **R-N3.** Mã packing lạ, không có trong bảng `presentation.ts:72-79`, nay chỉ hiện mã mà mất câu từ API. Trước đây ứng dụng hiện `reason.message`.
- **R-N4.** Trong WebGL offline, bó đỡ hoặc bó phía trên mà có cảnh báo thì hiện màu cảnh báo, không hiện màu quan hệ. Chú giải nhất quán với điều này. Viền chọn chỉ dày 1 px, nên khó thấy trong khung toàn phương án 720 × 420.
- **R-N5.** Mục S4 của review độc lập: bài kiểm OVERWEIGHT gắn lỗi vào bó bằng fixture.
- **Còn từ review trước:**
  - N2: WebGL offline không có SVG dự phòng khi PNG lỗi.
  - N3: `mass_g` không hữu hạn.
  - N4: thẻ và bảng làm tròn kích thước khác nhau.
  - N5: bài đo hover còn lỏng.
  - N8: ảnh ghép offline còn liệt kê màu chọn và màu quan hệ khi chưa chọn bó.
  - N9: khi phát lại mà chuột đứng yên, thẻ trong ứng dụng có thể vẫn hiện bó vừa rê qua.
  - Màu ống cũ `#927f59`.
  - Cặp màu nhóm `#8172ad` và `#866782`, ΔE 12. Hai màu này có từ trước, khá gần nhau nhưng không trùng màu cảnh báo.
- **Đã đóng:** G4-N1 và G5-N9.

Các ghi chú G5-N4 đến G5-N7 còn được theo dõi trong [biên bản G5](SCST_3D_G5_REVIEW.md). Các giới hạn đối chiếu XLSX và kiểm CSP từ G4 được ghi tại [biên bản G4](SCST_3D_G4_REVIEW.md).

## Quyết định

WO G6 đóng kỹ thuật. Phiên Cargo chuyển sang **FREEZE**. Mảng 3D **PARKED** đến khi dùng Cargo với sản phẩm thật. Khi mở lại, xử lý R-N1 trước và dùng nhóm 2, mục 5 và 6 của LAW `roadmap/DE_XUAT_CLAUDE_3D_TIEP_THEO_2026-12-08.md`. Nghiệm thu nghiệp vụ, gộp nhánh và push lên remote công khai là các quyết định của chủ dự án.
