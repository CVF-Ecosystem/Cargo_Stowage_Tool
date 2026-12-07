# G3 · Bàn giao bản HTML tương tác offline

Status: WORKER_RETURN
Risk: R2
Worker: Codex Local
Reviewer: Claude Local (chờ review độc lập)

Commit thi công **`c8bf448c310b8af72c83304e1c034b800947e910`**, trên nhánh cục bộ `codex/g2-sequence-playback`. Commit phát hành WO là `a8a84a7`. G3 bắt đầu lúc 17:47 ngày 07/12/2026. Lượt hồi quy cuối hoàn tất lúc 18:16, khoảng 29 phút từ khi bắt đầu trong trần 80 phút.

## Cách dùng cho chủ dự án

1. Lưu phương án. Chọn bản đã lưu trong danh sách rồi chọn **Xuất báo cáo** của bản đó. Phát lại chỉ có trên snapshot đã lưu. Muốn phát ngay trong viewer của Cargo, mở lại snapshot.
2. Trên thanh công cụ cạnh **Tải XLSX**, chọn **Tải HTML tương tác**. Chép riêng file HTML tới máy nhận, rồi mở bằng trình duyệt. Kiểm tên, mã snapshot và revision ở đầu trang.
3. Dùng **Phát**, **Tạm dừng** hoặc các nút bước để xem thứ tự minh họa. Kéo để xoay cảnh 3D, cuộn để thu phóng. Khi thiếu WebGL, file tự mở mặt bằng SVG. Phương án có lỗi hình học sẽ hiện toàn cảnh cùng mã cảnh báo. Kết quả này dành cho xem phương án, còn tải sàn, chằng buộc và ổn định cần thẩm định nghiệp vụ.

## File đã kiểm

| File tải qua giao diện | Kết quả |
|---|---|
| [Snapshot mẫu](g3-small.html) | Cùng một file mở ở chế độ offline trên WebGL desktop và SVG 390 px. Tên có dấu đóng thẻ script và ký tự HTML hiển thị nguyên văn. Phát và bước tay thay đổi số bó đang vẽ. |
| [Snapshot cảnh báo](g3-warning.html) | Mã `OUT_OF_BOUNDS`, thông điệp và ID bó khớp projection M2d của snapshot. |
| [Snapshot 2.000 bó](g3-2000.html) | Revision thử có 1.076 bó từ fixture Baltimore của Cargo và 924 bó bổ sung trong DB tạm. 2.000/2.000 bó được đặt, chạm giới hạn số bó của model. File **1.752.359 byte**, dưới trần 5.000.000 byte. Thời gian từ mở file đến khung hình sẵn sàng **459 ms** trong lượt lấy bằng chứng, trên Chromium 156.0.8078.4, Windows 10.0.26300, i5-1240P. [Số đo gốc](g3-2000-metrics.json) |

Ảnh [3D desktop 1440 × 1000](g3-desktop.png), [nhãn HTML ở 390 × 844](g3-390.png) và [mặt bằng SVG ở 390 × 844](g3-390-scene.png) lấy từ chính snapshot mẫu ở trên. Hai ảnh đầu do bài Playwright tạo. Ảnh mặt bằng chụp lại sau khi cuộn đến phần trình tự ở bước 2.

## Kiểm kỹ thuật

- Backend pytest **909 đạt, 0 trượt**. TypeScript và Vite build đạt. Có cảnh báo deprecation Starlette và kích thước chunk Vite.
- Cargo Playwright: **67 đạt, 0 trượt** (65 ca có từ G2 và 2 ca G3). Hai ca riêng G3 đạt cả lượt tập trung và lượt hồi quy. Bài so sánh toàn bộ projection M2d cùng snapshot, trừ timestamp tạo mới của lần đọc lại. Kiểm thêm ID bản lưu, revision có áp dụng, tập bó, các tổng và mã thông báo trong XLSX.
- Mở đúng file tải xuống qua `file://` khi ngắt mạng. Số yêu cầu HTTP(S)/WebSocket, vi phạm CSP, lỗi trang và lần ghi storage quan sát được đều bằng 0. Sau thao tác, localStorage, sessionStorage và IndexedDB của file đều rỗng.
- Vite 6.4.5 tạo một chunk IIFE từ `three/build/three.core.js`, `three/build/three.module.js`, `three/examples/jsm/controls/OrbitControls.js` và `src/offline/viewer.ts`. File mang nguyên văn MIT của three 0.187.0. JSON nằm trong thẻ dữ liệu riêng, các ký tự phân cách markup đã escape. CSP chỉ cho phép script có SHA-256 khớp.
- SHA-256 nguyên byte của ba HTML theo thứ tự trong bảng là `80bb37f36ad12e0389ef34d0da0688bb1c931313db4c95b583a90e15b124be79`, `24ae7b91a216e3bc22a0a0a2204202b94acd67e5384a7a05de82b8f20f97825a`, `aac9fbdd56576660b65f3f9f44462c95bc380dc12ecef3800265b38987bbc76e`.

## Độ lệch và phạm vi bàn giao

Lượt kiểm đầu dừng ở khâu tìm cổng máy chủ Uvicorn thử. Trong lúc chẩn đoán, một tiến trình Uvicorn ngắn đã chạy thiếu `SCST_DATA_DIR` rồi được dừng. Kiểm metadata sau đó thấy thư mục mặc định `runtime-data/` chỉ có `scst.sqlite3` 12.288 byte với mtime 31/10/2026, không thấy file backup mới. Không có hash trước sự việc để đối chiếu nguyên byte. Các ca tạo snapshot trong kiểm G3 dùng DB tạm riêng. Lượt đạt chạy với log Uvicorn không màu, lấy cổng do hệ điều hành cấp.

Doctor vẫn đạt 26/29 với `BEHIND_PUBLIC_REMOTE`, `LOCK_INVALID` và `ACT_INVALID_INPUT`, theo độ lệch bảo trì trong [WO G3](../../work_orders/SCST_3D_G3.md). Kết quả trên là bằng chứng kỹ thuật của bên thi công. G3 chờ Claude review. Chủ dự án giữ quyền nghiệm thu nghiệp vụ.

## Trả sửa sau review độc lập ngày 07/12/2026

Claude kết luận **ĐẠT kèm S1, S2** cho commit mã `c8bf448`, hồ sơ Cargo `4c43c68`. Nguồn: LAW `roadmap/REVIEW_CLAUDE_G3_SCST_3D_2026-12-07.md` tại `e81e5d8`, SHA-256 `f5c15096aaedd3aaa534b2835361c3ae69d2214c567347195b29b95541fd2356`. Commit sửa để Claude kiểm lại: **`8877f800d5746a09edd25a9526c8250ce4e3408f`**.

- S1: đọc ô trên đúng worksheet và ghép theo nhãn hàng. Đối chiếu ID snapshot, revision, tổng, mã/thông điệp cảnh báo, ID bó liên quan và tổng số vấn đề với projection M2d.
- S2: lưu tên bản và tên bó chứa thẻ thử trơ, dấu góc, dấu nháy và ký hiệu thực thể. Kiểm nguyên văn trên HTML tải thật và xác nhận không có phần tử thẻ thử. API từ chối ID ngoài mẫu tại đúng trường với HTTP 422. Thông điệp do server sinh; riêng ID và thông điệp có markup được cấp qua projection thử cho cùng bộ xuất. Mở HTML này trong context offline riêng có `bypassCSP` để kiểm bộ hiển thị độc lập với CSP. CSP sản phẩm giữ nguyên.
- N1: bộ tạo trình tự và bộ vẽ dùng chung điều kiện PLACED kèm placement. N2: bước build từ chối bundle có dấu mở chú thích HTML.
- Kiểm sau sửa: backend **909/909**, TypeScript và Vite **đạt**, Cargo Playwright **67/67**, không có ca trượt. Hai ca G3 nằm trong lượt hồi quy này. Lượt sửa và kiểm từ 20:20 đến 20:49 (+07), khoảng 29 phút đồng hồ, gồm thời gian chờ tiếp tục. Các file mẫu và ảnh ở phần trước được giữ cho revision đã review. Lượt hồi quy mới xuất lại file 2.000 bó 1.752.409 byte và đo 388 ms.
- G4 chờ Claude kiểm revision sửa trước khi đóng; chủ dự án giữ nghiệm thu nghiệp vụ.
