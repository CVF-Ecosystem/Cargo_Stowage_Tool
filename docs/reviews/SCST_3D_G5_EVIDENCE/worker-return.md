# G5 — bàn giao cho Claude review độc lập

Status: WORKER_RETURN
Risk: R2
Worker: Codex Local
Reviewer: Claude Local (pending independent review)

Nhánh cục bộ `codex/g5-3d-view-controls`, bắt đầu từ `23a9649`. Commit SPEC/WO `604da6b`, thi công `6f3a25d`, bản cuối để review **`e1b9228889b8bc2792ae02a738b55e4a2ba43f26`**. Giai đoạn REVIEW. Claude kiểm độc lập trước khi Local Root xét FREEZE. Chủ Cargo giữ quyền nghiệm thu nghiệp vụ, merge và push.

## Cách dùng cho chủ dự án

1. Mở phương án có nhiều tầng. Chọn **Đến tầng 0** để chỉ xem các bó trên sàn. Bộ lọc đếm tầng từ 0; bảng báo cáo đếm từ 1. Số **Đang hiện X/Y bó** dùng số bó đã đặt làm mẫu số. **Tất cả** bỏ giới hạn tầng.
2. Chọn mã bó từ danh sách hàng hoặc chọn bó trong cảnh. Đọc danh sách **bó đỡ trực tiếp** (xanh đậm) và **bó phía trên cần nhấc trước** (nâu). Danh sách tính trên toàn phương án, kể cả những bó đang bị ẩn. “Chưa xác định được” báo dữ liệu quan hệ thiếu hoặc có cảnh báo. Đây là quan hệ hình học ghi trong phương án, chưa phải hướng dẫn nâng hạ nghiệp vụ.
3. Bấm **Nhìn trên**, **Nhìn mạn**, **Nhìn đầu hầm** hoặc **Vừa khung** để canh theo phần hàng đang hiện. Nếu WebGL không khả dụng, mặt bằng SVG cho thấy bó cao nhất còn hiện ở mỗi cột. Có thể chọn mã trong bảng để đọc thông tin của bó nằm dưới.
4. Để phát lại, mở bản đã lưu hoặc tải **HTML tương tác** từ trang báo cáo và mở file cục bộ. Thay giới hạn tầng giữ nguyên bước phát. Ví dụ ở bước 9 của phương án mẫu, chọn Đến tầng 0 cho thấy 8/15 bó, chuyển Tất cả cho thấy 9/15.

## Kết quả đối chiếu

| Điều kiện | Kết quả trên ứng dụng và file tải xuống |
|---|---|
| G5-01 · Tầng và phát lại | Tầng 0 hiện 8/15. SVG hiển thị đúng tập mã của tám cột và thay bó trên cùng khi đổi tầng. Bước 9 giữ nguyên khi đổi bộ lọc. Phương án một tầng hiện 8/8, không có bộ chọn tầng. |
| G5-02 · Quan hệ đỡ | Chọn P04 thấy P05 ở danh sách và màu phía trên. Chọn B03 thấy B02 ở danh sách và màu đỡ trực tiếp. Đồ thị chung xác minh quan hệ bắc cầu, cảnh báo, thiếu đỡ, ID sai và chu trình. |
| G5-03 · Camera | Đối chiếu vị trí camera với đích nhìn khi chọn trên/mạn/đầu hầm. SUP01 kiểm phép chiếu các góc khối bao hàng. Nút Đặt lại khôi phục khung cảnh ban đầu có hầm/tàu; Vừa khung canh phần hàng. |
| G5-04 · Hồi quy và offline | Pytest 909/909, TypeScript + Vite đạt, Playwright 70/70 trên Chromium. Đã mở file cục bộ khi ngắt mạng, kiểm cả WebGL và SVG. Kiểm G3 ghi 0 yêu cầu ngoài, 0 vi phạm CSP, 0 lần ghi storage và đối chiếu projection/XLSX. |

[File HTML 15 bó đã tải](g5-real-download.html), 583.827 byte, SHA-256 `c9eb311a4dcc28af443fe286e06c2b5e604f51f161d735cf6dd30bb0554679fb`. Đã băm riêng script nhúng, đối chiếu hash base64 trong CSP và so nguyên văn giấy phép với three/LICENSE. Lượt biên 2.000 bó cho file 1.757.078 byte, 518 ms tới renderer ready trên Chromium 156, Windows, i5-1240P; cả hai dưới trần 5.000.000 byte. Fixture tổng hợp của G5 khớp SHA-256 của LAW R2 `4dd4ec27fd7703afda405c833599bcbc3c3b66ac83d398a86cd23478a55889d9`.

Ảnh cắt theo vùng viewer tại viewport desktop 1440 × 1100 và 390 × 844. [App desktop](app-desktop.png) · [App 390](app-390.png) · [App thiếu WebGL](app-fallback-390.png) · [Offline desktop](offline-webgl-desktop.png) · [Offline 390](offline-webgl-390.png) · [SVG desktop](offline-svg-desktop.png) · [SVG 390](offline-svg-390.png). [SHA-256 của HTML và bảy ảnh](OUTPUTS.sha256).

## Giới hạn, lỗi đã sửa và ngân sách

Cả pytest, Playwright và tiến trình API thử dùng SCST_DATA_DIR tạm. Không mở DB chủ dự án để tính lại mã băm. Mốc lịch sử `7797da30…` thuộc lần G4. Phạm vi thay đổi gồm frontend, test và hồ sơ, không có backend, dependency hay lockfile.

Lượt kiểm đầu phát hiện selector của bảng thu gọn, cách nạp module trong test và hành vi nút Đặt lại góc nhìn. Đã sửa selector/import, khôi phục hành vi reset riêng và kiểm lại toàn bộ. Doctor giữ độ lệch S3 (26/29); phần đối soát core/lock/activation ở làn bảo trì workspace. Pre-dispatch Cargo đạt 6/6. Build còn cảnh báo kích thước chunk Vite, pytest còn cảnh báo deprecation của Starlette.

Từ khoảng 23:52 ngày 07/12 đến 00:20 ngày 08/12 (+07), tính khoảng 29/150 phút đến bàn giao, còn khoảng 121 phút cho sửa sau review. G5 chưa có phán quyết độc lập hoặc nghiệm thu nghiệp vụ.

## Bổ sung sau review của Claude — 08/12/2026

**Bản hiện hành để Claude kiểm lại:** `b22a36c5ef624337b410dee37ab3f675fced89f5` trên `codex/g5-3d-view-controls`. Nguồn review LAW `4b83a2b`, SHA-256 `16bd3d89a323d18627575183f06fc8ced1e8f937b36929c003807c989e82f64a`. Hướng dẫn, ảnh và mã băm ở phần trên mô tả lần giao `6dc49f7`; các đường dẫn ảnh và HTML trong bản hiện hành mở đầu ra mới.

| Điểm | Kết quả và cách kiểm |
|---|---|
| S1 | Chọn B02. B02 màu than `#23212e`, B01 đỡ trực tiếp màu xanh lam `#0057d9`, B03 cần nhấc trước màu hồng `#cf1680`; bó khác xám `#b9c1c5`. Chú giải và màu dùng chung giữa app và HTML. Kiểm WebGL trên các bó cùng lúc; đổi bộ lọc để lần lượt thấy các bó đó trong SVG chỉ vẽ bó cao nhất của cột. Cảnh báo vẫn có mã và chữ riêng. |
| S2 | Mở bộ lọc **Lọc tầng**, chọn **Tầng 1 (sàn)** để hiện 8/15 bó. **Đến tầng 2** hiển thị hai tầng đầu; **Tất cả** bỏ giới hạn tầng. Cả hai viewer dùng số tầng cùng cách đếm với bảng báo cáo; projection tiếp tục lưu layer từ 0. |
| S3 | Ca thử tạo snapshot tổng hợp có mã đỡ không tồn tại qua API thật trên DB tạm và kiểm backend trả `SUPPORT_MISSING`. Chọn B02, kiểm dòng “Chưa xác định được” và tập màu không chứa màu đỡ/phải nhấc, trong cả WebGL và SVG của app lẫn file tải thật. |
| G5-N1 | Quy tắc từ chối cạnh đỡ cùng tầng là chủ ý, bằng chứng backend và ca hồi quy `zero` ở [WO G5](../../work_orders/SCST_3D_G5.md). |
| G5-N2/N3 | Kiểm SVG chờ tập mã ổn định; thêm ca đồ thị nhiều bó đỡ, kiểm góc nhìn khi còn 0 bó và màu SVG. Bộ lọc nằm cùng nhóm nút góc nhìn của app, xuống dòng trên màn hẹp và vẫn dùng được ở chế độ mặt bằng. |

**Hồi quy cuối:** backend pytest 909/909; TypeScript và Vite build đạt; Playwright 71/71, 0 trượt. Test dùng SCST_DATA_DIR tạm. SHA-256 DB `7797da30…` là mốc đối chiếu do Claude xác nhận tại `6dc49f7`; lượt sửa này không mở DB chủ dự án.

**Bản xuất 15 bó:** [HTML](g5-real-download.html), 584,278 byte, SHA-256 `8713e8b06334acb011637985a8a7e3c078820cda5901e2c09c7cbc07d1b3a900`. Kiểm trên file tải thật: hash của script khớp CSP, nguyên văn MIT khớp three/LICENSE, kiểm G3 ghi nhận 0 yêu cầu ngoài và 0 lần ghi storage. Ca biên 2.000 bó tạo HTML 1,757,529 byte, 508.7 ms đến khi dựng cảnh trên Chromium 156.0.8078.4.

[App desktop](app-desktop.png) · [App 390 px](app-390.png) · [App dự phòng 390 px](app-fallback-390.png) · [Offline desktop](offline-webgl-desktop.png) · [Offline 390 px](offline-webgl-390.png) · [SVG desktop](offline-svg-desktop.png) · [SVG 390 px](offline-svg-390.png). [Manifest mới gồm HTML và 7 ảnh](OUTPUTS.sha256).

Lượt sửa dùng khoảng 17/121 phút đến 01:00 (+07). Doctor giữ 3 độ lệch S3 đã ghi; pre-dispatch đạt 6/6. Phiên Cargo trở lại REVIEW để Claude kiểm lại trước FREEZE. Quyền nghiệm thu nghiệp vụ, merge và push vẫn thuộc chủ dự án.

## Bàn giao sau HOLD — S4–S6, 08/12/2026

**Commit mã cuối cùng:** `52b82c015630cee145a4fe61135f1dfad5f2f412`, gồm sửa viewer, hàm dùng chung và Playwright. Commit mở lượt sửa là `31a15e2`. Claude kiểm lại từ bản bàn giao trước `1cdbf2f` theo LAW `7d9bf45` (SHA-256 `1f5ba68345de522e1e7791091d409a008163fae9357577c04832c19d648aee62`). Trạng thái **REVIEW**, chờ Claude. Các đường dẫn xuất và ảnh trong thư mục này nay trỏ đến lượt S4–S6.

| Điểm | Thay đổi và bằng chứng trình duyệt |
|---|---|
| S4 | [Mở HTML có B10 vượt biên](unrelated-warning.html), mở **Danh sách hàng**, chọn B02 rồi **Vừa khung**. Khi quan hệ B02 đã biết, B01 xanh, B03 hồng và B06 xám. B10 vẫn mang màu lỗi đỏ `#b9503e`. WebGL ưu tiên màu lỗi hoặc cảnh báo khối bao trước màu xám của bó ngoài chuỗi. Bấm **Bỏ chọn** khôi phục màu gốc của cả 15 instance và xóa thông tin lựa chọn; bài kiểm so tập ID và màu vật liệu trước/sau. |
| S5 | [Mở HTML có SUPPORT_MISSING](invalid-support.html). Khi quan hệ chưa xác định, duy nhất bó chọn mang màu chọn; bó khác giữ màu loại hàng hoặc màu cảnh báo. App và HTML tải thật được kiểm ở WebGL và SVG. Chữ “Chưa xác định được” vẫn hiện. |
| S6 | Bài kiểm chờ mesh B02 trên app thực sự có màu `#23212e` trước khi kiểm sự vắng mặt của hai màu quan hệ; sau đó chọn B01 và đối chiếu màu lỗi/thép thanh/thép ống. |

**Hồi quy:** pytest **909/909**, TypeScript + Vite build đạt, toàn bộ Playwright **72/72**. Lượt này dùng SCST_DATA_DIR tạm; mốc băm DB nghiệp vụ do Claude xác nhận ở lượt trước. Kiểm offline G3 quan sát 0 yêu cầu ngoài, 0 lần ghi storage. Ba file HTML trong manifest đều khớp hash script trong CSP và nguyên văn MIT của three. Ca 2.000 bó xuất 1,757,744 byte, đo 344.3 ms tới cảnh sẵn sàng trên Chromium 156.0.8078.4.

[Bản xuất 15 bó](g5-real-download.html) có 584,493 byte, SHA-256 `dcf87dd5559a64ac931cd71041032859c05c8ba72008faf5447cb7687c4ea274`. [Manifest](OUTPUTS.sha256) gồm 3 file HTML và 7 ảnh chụp mới: [app desktop](app-desktop.png), [app 390 px](app-390.png), [app SVG 390 px](app-fallback-390.png), [offline WebGL desktop](offline-webgl-desktop.png), [offline WebGL 390 px](offline-webgl-390.png), [offline SVG desktop](offline-svg-desktop.png), [offline SVG 390 px](offline-svg-390.png).

Lượt sửa và kiểm dùng khoảng 8 phút, tổng thời gian Codex khoảng 54/150 phút. Doctor giữ độ lệch S3 26/29. N4 về thời gian chạy bài budget vẫn thuộc bảo trì riêng. Chủ dự án giữ nghiệm thu nghiệp vụ, merge và push.
