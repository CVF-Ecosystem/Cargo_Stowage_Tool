# SCST 3D — work order G3 bản HTML tương tác offline

Status: CLOSED_TECHNICAL
dispatchKind: INITIAL
Owner: Local Root Cargo
Risk: R2
Base: `7c8ccf5d69a4cc2c0096ed9eb49d134f3bd452fd`

## Authority and bounded work

B1 của bản chốt LAW `../local-agent-workspace/roadmap/ROADMAP_3D_VA_CAPABILITY_CHOT_2026-12-07.md` cùng quyền operator mở G3 từ 17:47 Asia/Saigon ngày 07/12. INTAKE/DESIGN/SPEC kế thừa D3–D4 và G3-01 từ `docs/specs/SCST_3D_G2.md`. [Review độc lập G2](../reviews/SCST_3D_G2_REVIEW.md) đã đạt. Codex Local là INTERNAL_AGENT thi công, Claude review độc lập, Local Root quyết định kỹ thuật và commit cục bộ. Chủ dự án giữ nghiệm thu nghiệp vụ.

## Doctor và quyết định Local Root

Kế thừa S3 tại [WO G2](SCST_3D_G2.md) và LAW `roadmap/PHAN_BIEN_CLAUDE_G1_S3_DOCTOR_2026-12-07.md`. Local Root chạy lại doctor trên Cargo, kết quả FAIL 26/29 cùng ba lỗi S3; lệch pin manifest là cảnh báo riêng. Local Root giữ quyết định tiếp tục trong phạm vi frontend sau portable pre-dispatch. S3 có ba lỗi `BEHIND_PUBLIC_REMOTE`, `LOCK_INVALID` (Cargo 1.2 và Core 1.4) và `ACT_INVALID_INPUT` (activation gốc vắng). Sửa CORE_ONLY cần source policy hợp lệ và cài quá hai file. Thay Core chung đã phải quay lui vì ba sibling lỗi activation. Việc đối soát Core và reactivation thuộc bảo trì workspace; pre-dispatch của Cargo chỉ xác minh packet và profile đang cài.

## Execution Plan

- Quyền ghi `apps/frontend/src/**`, `apps/frontend/vite.config.ts`, nếu cần một helper mới `apps/frontend/scripts/build-offline-report.mjs`, một spec mới `tests/browser/g3.spec.ts`, và report, ảnh, HTML xuất thực tế, receipt dưới `docs/reviews/SCST_3D_G3_EVIDENCE/`. Không sửa backend, DB, raw, test có sẵn, dependencies/lock, Core, profile/activation, dự án khác. G4, provider/API bên ngoài, push và merge nằm ngoài quyền.
- Điểm vào từ báo cáo của snapshot đã lưu. Dùng projection M2d, trường dữ liệu được phép và đường tải hiện có. Đối chiếu ID snapshot, revision, tập ID bó, tổng, cảnh báo, provenance và giới hạn với XLSX/trang in cùng snapshot. Dùng snapshot tổng hợp hoặc đủ quyền. Bản xuất không chứa tài khoản, đường dẫn máy, DB, snapshot khác hay trường ngoài phạm vi.
- Vite 6.4.5 thư viện IIFE một chunk, inline imports; nhúng thông báo MIT của three 0.187.0 và license phù hợp của thành phần nhúng. Tách JSON khỏi JS, escape ký tự kết script, dùng textContent cho nhãn. Mặc định dùng khối bao hoặc bó giản lược; dự phòng SVG nếu lỗi WebGL. Bản độc lập không lưu trạng thái browser và không cần mạng.
- Kiểm trên file tải thực tế bằng Chrome offline: mở `file:`, 0 cố gọi mạng, 0 lưu browser, WebGL và SVG, fixture nhãn HTML/script, hiển thị desktop và màn hẹp, đối soát projection/XLSX. Giới hạn 5.000.000 byte. Đo từ mở file đến cảnh hoặc mặt bằng sẵn sàng trên snapshot lớn nhất đủ quyền, ghi số bó, kích thước, thời gian và cấu hình. Nếu xuất thất bại, giữ snapshot và bản xuất trước đó.
- DA01 giữ số chính xác; DA02 dùng SCST_DATA_DIR tạm, schema giữ nguyên; DA03 giữ giới hạn hầm ước tính; DA04 tái dùng toolchain/projection; DA05 kiểm đủ luồng tải/mở/dự phòng. Nộp artifact, SHA-256, danh mục module, build, hồi quy backend/browser và worker-return receipt.
- Trần 80 phút tính từ 17:47 và trần G 240 phút gồm cả sửa/kiểm; phần G1 vượt do S3 trừ vào G3, không đặt lại đồng hồ. Khi chạm trần hoặc ranh giới quyền, dừng phần phụ thuộc, ghi phần thực tế đạt. G4 cần quyền riêng.

## Checker Source Read-Ahead Block

Đã đọc các checker closeability, coverage, continuity và routing trong `scripts/cvf_gates/`. Trạng thái `DISPATCH_READY`, route `INITIAL`, coverage pha `DISPATCH` và action `IMPLEMENT`, đủ hàng G1–G4 và chỉ chọn G3-01.

## Gate-To-Role Closeability Contract


closeabilityContractVersion: cvf.gate-role-closeability@1.0.0
closeabilityDisposition: CLOSEABLE
returnTimeRecheck: REQUIRED_BEFORE_REPAIR
implementationTopologyPolicy: BOUNDED_PATH_FAMILIES
foreseeableFileSplitDisposition: COVERED_BY_BOUNDED_PATH_FAMILY

| gateId | mustPassBy | repairOwner | repairPhase | mutationSurface | topology | commitOwner | commitPhase | dependsOn |
|---|---|---|---|---|---|---|---|---|
| authorization_review | PRE_DISPATCH | work-order-author | PRE_DISPATCH | docs/work_orders/SCST_3D_G3.md | EXACT_PATHS | commit-steward | DISPATCH_COMMIT | NONE |
| pre_dispatch_gate | PRE_DISPATCH | work-order-author | PRE_DISPATCH | docs/work_orders/SCST_3D_G3.md; docs/milestone-coverage-authority.json | EXACT_PATHS | commit-steward | DISPATCH_COMMIT | authorization_review |
| dispatch_continuity | IMPLEMENTATION | session-sync-steward | IMPLEMENTATION | CVF_SESSION/handoffs/AGENT_HANDOFF_G3.md material-SHA marker | EXACT_PATHS | session-sync-steward | DISPATCH_CONTINUITY_COMMIT | pre_dispatch_gate |
| focused_checker_tests | WORKER_RETURN | implementation-worker | IMPLEMENTATION | apps/frontend/src; apps/frontend/vite.config.ts; apps/frontend/scripts/build-offline-report.mjs; tests/browser/g3.spec.ts | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | dispatch_continuity |
| adif_integrity | WORKER_RETURN | implementation-worker | IMPLEMENTATION | apps/frontend/src; apps/frontend/vite.config.ts; apps/frontend/scripts/build-offline-report.mjs; tests/browser/g3.spec.ts | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | focused_checker_tests |
| pre_implementation_autorun | IMPLEMENTATION | implementation-worker | IMPLEMENTATION | docs/work_orders/SCST_3D_G3.md; CVF_SESSION | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | dispatch_continuity |
| worker_return_fast | WORKER_RETURN | implementation-worker | WORKER_RETURN | apps/frontend/src; apps/frontend/vite.config.ts; apps/frontend/scripts/build-offline-report.mjs; tests/browser/g3.spec.ts; docs/reviews/SCST_3D_G3_EVIDENCE | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | focused_checker_tests, adif_integrity |
| reviewer_fast | REVIEW | reviewer | REVIEW | apps/frontend/src; apps/frontend/vite.config.ts; apps/frontend/scripts/build-offline-report.mjs; tests/browser/g3.spec.ts; docs/reviews/SCST_3D_G3_EVIDENCE | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | worker_return_fast |
| pre_commit | PRE_MATERIAL_COMMIT | commit-steward | PRE_MATERIAL_COMMIT | docs; CVF_SESSION; IMPLEMENTATION_STATUS.json | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | reviewer_fast |
| terminal_completion_review | POST_MATERIAL | reviewer | REVIEW | docs/work_orders | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | pre_commit |
| continuity | CONTINUITY_COMMIT | session-sync-steward | CONTINUITY_COMMIT | CVF_SESSION; CVF_SESSION_MEMORY.md; IMPLEMENTATION_STATUS.json; docs/catalog | BOUNDED_PATH_FAMILIES | session-sync-steward | CONTINUITY_COMMIT | terminal_completion_review |
| committed_range_closure | POST_MATERIAL_CLOSURE | commit-steward | POST_MATERIAL_CLOSURE | docs/work_orders; CVF_SESSION | BOUNDED_PATH_FAMILIES | commit-steward | CORRECTIVE_MATERIAL_COMMIT | continuity |

## Milestone coverage

```cvf-milestone-coverage-json
{
  "schemaVersion": "cvf.milestoneCoverage@1.0.0",
  "authority": {
    "path": "docs/specs/SCST_3D_G2.md",
    "heading": "## Tiêu chí nghiệm thu theo mốc",
    "sha256": "3ce7492e570d112ef80f08050d801d280b627c0280a54d8c38c3310c0608a373"
  },
  "milestone": {
    "id": "SCST-3D-G3",
    "consumer": "Người dùng viewer Cargo và chủ dự án",
    "outcome": "Mở HTML tương tác độc lập từ snapshot Cargo đã lưu và đối chiếu với XLSX cùng revision.",
    "checkpoint": {
      "trigger": "Có file và bằng chứng G3-01 hoặc chạm trần thời gian/quyền.",
      "owner": "Local Root Cargo và reviewer độc lập",
      "decision": "Xét bản xuất và bằng chứng, xác định phần cần sửa hoặc chuyển review."
    }
  },
  "phase": "REVIEW",
  "action": {
    "kind": "REVIEW",
    "selected": [
      "G3-01",
      "G4-01"
    ],
    "owner": "Claude independent implementation reviewer",
    "output": "docs/reviews/SCST_3D_G4_REVIEW.md",
    "budgetMinutes": 80,
    "stop": "Hoàn thành G3-01, chạm trần 80 phút từ 17:47, chạm trần tổng còn lại hoặc vượt quyền.",
    "next": "Await owner business acceptance, merge decision and public push decision. G is technically closed."
  },
  "rows": [
    {
      "id": "G1-01",
      "state": "VERIFIED",
      "gap": "Đã kiểm đường Vite đóng gói trên hai bó tổng hợp.",
      "owner": "Local Root Cargo",
      "destination": "docs/reviews/SCST_3D_G1_EVIDENCE",
      "evidence": [
        {
          "path": "docs/reviews/SCST_3D_G1_EVIDENCE/PACKAGING_EVIDENCE.json",
          "sha256": "bac9c72cc718cdd9fb23f50ec4dcd73584fc21acfd456eac366dcd85a91d56a8"
        },
        {
          "path": "docs/reviews/SCST_3D_G1_EVIDENCE/SYNTHETIC_OFFLINE.html",
          "sha256": "30e6c704475655e67c23796ea688614126a49c8bb282de3f1d7564c5d73210b0"
        }
      ]
    },
    {
      "id": "G2-01",
      "state": "VERIFIED",
      "gap": "Claude review độc lập đạt trên đúng revision.",
      "owner": "Claude Local independent reviewer",
      "destination": "docs/reviews/SCST_3D_G2_REVIEW.md",
      "evidence": [
        {
          "path": "docs/reviews/SCST_3D_G2_EVIDENCE/worker-return.md",
          "sha256": "81a64b4a4f3541e1c2fb8dfbe0b398204d0f5e126cb7f50e564d5f5a03925dcf"
        },
        {
          "path": "docs/reviews/SCST_3D_G2_EVIDENCE/g2-desktop.png",
          "sha256": "48256289997d5cb82b84b727fcf857b52b5f23762c026451bd70b92f9e73da85"
        },
        {
          "path": "docs/reviews/SCST_3D_G2_EVIDENCE/g2-390-invalid.png",
          "sha256": "827654b22dcbe6d870a46d4191cc6c69b854fa6a402bcf88acbeef4fc0557d97"
        },
        {
          "path": "docs/reviews/SCST_3D_G2_REVIEW.md",
          "sha256": "9d9abffb7bd2dc69a184952c5c1b977e86e8c32e3923f32497a3b6a8aba31fd9"
        }
      ]
    },
    {
      "id": "G3-01",
      "state": "VERIFIED",
      "gap": "Technical acceptance recorded by Local Root at G4.",
      "owner": "Local Root Cargo",
      "destination": "docs/reviews/SCST_3D_G4_REVIEW.md",
      "evidence": [
        {
          "path": "docs/reviews/SCST_3D_G3_EVIDENCE/worker-return.md",
          "sha256": "ac34906b220d8b8f94c1c2433dffd5022c661cb798f98f240bf65afeba2f9e35"
        },
        {
          "path": "docs/reviews/SCST_3D_G3_EVIDENCE/g3-2000-metrics.json",
          "sha256": "6b69d4f7d35a76ee5fcc9c040df7e2de78a9dba502f09bab1b4aa3eab2e4d35c"
        },
        {
          "path": "docs/reviews/SCST_3D_G3_EVIDENCE/g3-desktop.png",
          "sha256": "e1ecfb35c219d927cd9ff5baf2f034f069c55fa977302ce97edd9a190a93145d"
        },
        {
          "path": "docs/reviews/SCST_3D_G3_EVIDENCE/g3-390-scene.png",
          "sha256": "368dfc6e9cc7db27cfce15464008b102e5b30f35d20620bbcc808dd61baca157"
        },
        {
          "path": "docs/reviews/SCST_3D_G4_REVIEW.md",
          "sha256": "d5d77bea80820327e256ab97ca2f1ea171a323d20368ce59690b2bdc8a2f706d"
        }
      ]
    },
    {
      "id": "G4-01",
      "state": "VERIFIED",
      "gap": "Technical acceptance recorded by Local Root at G4.",
      "owner": "Local Root Cargo",
      "destination": "docs/reviews/SCST_3D_G4_REVIEW.md",
      "evidence": [
        {
          "path": "docs/reviews/SCST_3D_G4_REVIEW.md",
          "sha256": "d5d77bea80820327e256ab97ca2f1ea171a323d20368ce59690b2bdc8a2f706d"
        }
      ]
    }
  ],
  "supportingWork": [],
  "conclusions": {
    "tranche": "COMPLETE",
    "trancheSummary": "G3 and G4 accepted technically.",
    "trancheEvidence": [
      {
        "path": "docs/reviews/SCST_3D_G4_REVIEW.md",
        "sha256": "d5d77bea80820327e256ab97ca2f1ea171a323d20368ce59690b2bdc8a2f706d"
      }
    ],
    "product": "PENDING",
    "productSummary": "Owner business acceptance, merge to main and push to PUBLIC Cargo remote. Prior measured-hold, M5c and M4 checkpoints remain.",
    "acceptance": [],
    "owner": "Chủ dự án Cargo"
  }
}
```

## Bàn giao worker

Hồ sơ kỹ thuật và hướng dẫn ở `docs/reviews/SCST_3D_G3_EVIDENCE/worker-return.md`. Claude đã review c8bf448 đạt kèm S1/S2. Chờ kiểm lại sửa tại `8877f80` trước G4.

## G4 — kết luận cuối

G4 ĐẠT. Xem `docs/reviews/SCST_3D_G4_REVIEW.md`. Chủ dự án giữ quyền nghiệm thu nghiệp vụ, merge và push.
