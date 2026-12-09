# Cargo G6 — bàn giao cho Claude review

Status: WORKER_RETURN
Risk: R2
Worker: Codex Local
Reviewer: Claude Local (pending independent review)

**Commit mã trước review** `c657b3406d2c280641ac8a843f9bdda6650baa2c` trên `codex/g6-3d-presentation`, từ `main@0c2fe02`. SPEC/WO ở `c5fcd47`. G6 đang ở REVIEW. [SPEC](../../specs/SCST_3D_G6.md) · [WO](../../work_orders/SCST_3D_G6.md).

Hồ sơ bên dưới ghi lượt bàn giao đầu. [Kết quả sau khi sửa S1–S6 và N1](#kiem-lai-g6). Các liên kết file trỏ đến bộ xuất mới.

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

<a id="kiem-lai-g6"></a>

## Bàn giao kiểm lại G6 sau review có điều kiện

**Commit mã cuối cùng** `1dc54028318376c641eb2bd61bb30c4bad15c13f`. Mốc mở lại WO `2f25a50`. Local Root tiếp nhận [review LAW 807f172](../../../../local-agent-workspace/roadmap/REVIEW_CLAUDE_G6_SCST_3D_2026-12-09.md) tại bản bàn giao `66152c1`. Trạng thái **REVIEW**, chờ Claude kiểm lại một lần trước FREEZE.

| Điểm | Thay đổi và bằng chứng |
|---|---|
| S1 | Ba khung tổng quan giữ màu thuộc tính của bó ngoài chuỗi. Màu chọn, bó đỡ, bó cần nhấc trước và dấu cảnh báo vẫn có hiệu lực. Ở mỗi renderer, Playwright so các vùng pixel trong ảnh chọn U20 với hai ảnh chuẩn không chọn bó ở chế độ khối lượng và nhóm, rồi so lại màu và trạng thái cảnh tương tác sau chụp. [Ứng dụng WebGL](app-report-composite.png) · [ứng dụng SVG](app-svg-report-composite.png) · [offline WebGL](offline-webgl-report-composite.png) · [offline SVG](offline-svg-report-composite.png). |
| S2 | Khung tổng quan tính trên toàn bộ bó đã đặt, còn cảnh chỉ vẽ bó đang hiện. Khi lọc xuống tầng sàn và tới bước 1/20, đầu ảnh ghi cả hai điều kiện. Bài kiểm kiểm chữ ghi lên canvas thật, diện tích pixel của U01 trong từng hình tổng quan và đối chiếu với khung tập trung. [Ứng dụng](app-webgl-report-partial.png) · [offline](offline-webgl-report-partial.png). |
| S3 | Thẻ U20 ở hai viewer cùng ghi ENVELOPE_ONLY và SOURCE_WARNING với cùng câu tiếng Việt. Bài kiểm so trực tiếp nội dung cảnh báo của hai thẻ. [Thẻ ứng dụng](app-webgl-card-desktop.png) · [thẻ offline](offline-webgl-card-desktop.png). |
| S4 | API tạo lỗi OVERWEIGHT trên phương án tổng hợp; fixture ở biên API gắn lỗi vào U19 để kiểm dấu cảnh báo từng bó. Đã kiểm màu hoặc viền lỗi khi tô theo thứ tự trên cả bốn renderer, trước và sau khi chọn U19. [HTML ca thử](overweight.html). |
| S5 | B02 bị lỗi vẫn đỏ, đồng thời có viền chọn riêng #23212e trong WebGL offline. Bài G5 kiểm thuộc tính chẩn đoán lấy từ đối tượng viền và vật liệu thật; khi bỏ chọn, dấu viền biến mất. |
| S6 | Nhóm thứ năm chuyển sang xanh ngọc #39c9c4. SPEC ghi bảng màu mới, lý do và màu loại ống cũ #927f59 còn tồn. [Ảnh chế độ nhóm](offline-webgl-group-desktop.png). |
| N1 | Nút SVG đang focus liên kết với nội dung thẻ bằng aria-describedby. Playwright kiểm mô tả trợ năng có U20, ENVELOPE_ONLY và SOURCE_WARNING. Chú giải có nhãn trên nhóm có ngữ nghĩa. |

**Cách đọc ảnh.** Ba khung đầu cho biết bó đang ở đâu trong phương án. Khung thứ tư tập trung vào bó chọn còn hiện, hoặc vừa khung. Khi gửi ảnh của một bước phát lại, đọc dòng **Lọc tầng · Bước k/N** cùng chú giải.

**Hồi quy.** Pytest **909/909**, build TypeScript/Vite đạt, Playwright **77/77**. Tất cả ca dùng DB tạm; không mở DB nghiệp vụ. Lượt chạy mới xác minh các HTML xuất có một script thực thi ghim hash trong CSP, nguyên văn MIT và dưới 5 MB. Bài kiểm offline kiểm mạng, CSP và storage. Doctor kế thừa độ lệch S3 26/29. Bài sup03 budget đạt trong lượt hồi quy đầy đủ.

[Manifest mới](OUTPUTS.sha256) gồm **51 tệp**. [HTML nguồn cho nhóm ảnh so sánh](capture-fixture.html) và [ca chính](g6-synthetic.html) là hai lần lưu dữ liệu tổng hợp, do đó có mã snapshot riêng. SHA-256 nguồn fixture (LF) `f32d9c1aa984b47e449ad84a633d66d006a39eab45210320512ea649f69269e6`. Ca 2.000 bó mới nặng **1,441,289 byte**, sẵn sàng sau **565.5 ms**, thẻ ứng dụng/offline **70.1/98.9 ms**. `performance-comparison.json` là phép so G5/G6 lịch sử ở lượt trước. Thời gian lũy kế ước tính **68/180 phút**, tính cả quãng gián đoạn trong lượt sửa. Nghiệm thu nghiệp vụ, merge và push vẫn thuộc chủ dự án.
