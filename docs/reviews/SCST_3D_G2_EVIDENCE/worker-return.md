# G2 · Bàn giao cho Claude review

Status: WORKER_RETURN
Risk: R2
Worker: Codex Local
Reviewer: Claude Local (đang chờ review)

Nhánh Cargo cục bộ `codex/g2-sequence-playback`. Commit hồ sơ G1/S3 và pre-dispatch `fbfd98f`. Commit mã và bài kiểm G2 `073e9a2b4206de4d7df12b9dd828bcfcd0b8dbaa`. Bắt đầu 17:04 ngày 07/12/2026 (Asia/Saigon). Commit mã, bài kiểm, ảnh và bản bàn giao đầu có lúc 17:20, sau 16 phút trong trần 70 phút. Đến bàn giao REVIEW gồm đồng bộ hồ sơ dùng khoảng 18 phút, làm tròn đến phút.

Mở một phương án đã lưu, theo liên kết **Xem trình tự minh họa của bản đã mở**. Viewer ghi tên và ID của snapshot. Chọn **Phát** hoặc **Bước sau** để thêm bó theo thứ tự đỡ. Khi có lỗi hình học, viewer giữ toàn cảnh, hiện mã Cargo và cho định vị bó. Dữ liệu dùng trong ảnh là tổng hợp. Trình tự minh họa suy từ tư thế cuối của bó. Chủ dự án giữ quyền nghiệm thu nghiệp vụ.

| Kiểm | Kết quả |
|---|---|
| Backend, `.venv/Scripts/python.exe -m pytest -q` | 909 đạt, 0 trượt. Có một cảnh báo deprecation của Starlette. |
| Frontend, `npm.cmd --prefix apps/frontend run build` | TypeScript và Vite đạt. Vite có cảnh báo kích thước chunk three. |
| Cargo Playwright, `npm.cmd --prefix apps/frontend run test:e2e` | 65 đạt, 0 trượt (59 ca cũ, 6 ca G2). |
| Ca G2 cuối, `npm.cmd --prefix apps/frontend run test:e2e -- g2.spec.ts` | 6 đạt, 0 trượt sau khi bổ sung kiểm mesh Three.js từng bước, ép WebGL lỗi và định vị trên mặt bằng 390 px. |
| Thứ tự và cảnh báo | Hai lần mở cùng snapshot và đảo thứ tự placement đầu vào cho cùng SHA-256 của dãy `BASE, OTHER, TOP`. Ca vòng, ID đỡ thiếu và danh sách cảnh báo bị cắt đều dừng phát. Kiểm riêng `SUPPORT_MISSING`, `LAYER_UNSUPPORTED`, `OUT_OF_BOUNDS`. |
| Doctor, theo WO | 26/29. `BEHIND_PUBLIC_REMOTE`, `LOCK_INVALID`, `ACT_INVALID_INPUT`. Lệch pin manifest là cảnh báo riêng. Căn cứ và chủ trì bảo trì workspace ghi ở mục Doctor của [WO](../../work_orders/SCST_3D_G2.md). |

Ảnh [desktop 1440 × 1100](g2-desktop.png) ghi bước 3/3 trong cảnh 3D. Ảnh [390 × 844](g2-390-invalid.png) ghi ca thiếu đỡ sau khi định vị TOP trên SVG dự phòng. Cả hai lấy từ lượt Playwright cuối.

Pre-dispatch đạt 6/6. Phạm vi mã sản phẩm nằm trong `apps/frontend/src/`, bài kiểm ở `tests/browser/g2.spec.ts`. WO giữ hồ sơ tại máy vì remote Cargo là kho công khai. G2 chờ Claude review tại commit mã trên. G3 chưa mở.

Receipt cho lần bàn giao này gồm [worker-return](worker-return.json) và [pre-commit](pre-commit.json).
