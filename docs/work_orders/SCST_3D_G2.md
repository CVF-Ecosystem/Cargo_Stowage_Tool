# SCST 3D — work order G2 phát lại minh họa

Status: CLOSED_TECHNICAL
dispatchKind: INITIAL
Owner: Local Root Cargo
Risk: R2
Base: `940c81d2b6e1218a2e006f63de1ff1819e3034a0`

## Authority and bounded work

B1 tại `../local-agent-workspace/roadmap/ROADMAP_3D_VA_CAPABILITY_CHOT_2026-12-07.md` (SHA-256 `631222fb57cff2c309f6fc56b4af7b4b581653bea55b2d2d356e808bfcb17574`), có xác nhận Claude/Codex ngày 07/12, ghi lời operator giao quyền commit và tiến hành. INTAKE/DESIGN/SPEC chọn snapshot có nhãn, viewer sẵn có, D1–D2 và tiêu chí G2-01 ở `docs/specs/SCST_3D_G2.md`. G1 probe cung cấp căn cứ cho đường đóng gói sau. Chỉ giao G2, bao gồm một spec mới `tests/browser/g2.spec.ts`. Codex local implements as INTERNAL_AGENT. Claude reviews independently. Local Root quyết định kỹ thuật, giữ hồ sơ, commit cục bộ. Owner giữ nghiệm thu nghiệp vụ.

## Doctor và quyết định Local Root

Áp dụng S3 tại `../local-agent-workspace/roadmap/PHAN_BIEN_CLAUDE_G1_S3_DOCTOR_2026-12-07.md` (SHA-256 `92b6ed07cc1b8035f62212fd4fa331ffe047b7f94431de553c344c748368f596`) và đối chiếu hồ sơ `%TEMP%/scst-s3-qox3a470/` gồm `S3_CORE_UPDATE.json` và `doctor-Cargo-final.txt`. S3 ghi 15/15 project lệch public remote trước thay đổi. Thử Core `26243a7d` làm phát sinh ba lỗi `ACT_CORE_INTEGRITY` ở sibling; quay về `5e31218c`, wrapper giữ nguyên. Sau sửa catalog Cargo, doctor đạt 26/29. Bản chạy lại ngày 07/12 trả 26/29, exit 1, với ba lỗi `BEHIND_PUBLIC_REMOTE`, `LOCK_INVALID`, `ACT_INVALID_INPUT`. Chênh pin manifest `c4c8767` là cảnh báo riêng không tính lỗi.

Đối chiếu đường sửa `CORE_ONLY` trong Cargo cho thấy thiếu khai báo source policy hợp lệ, Cargo lock/profile 1.2 và Core profile 1.4, cài đặt đòi nhiều hơn hai file, và activation gốc không hiện diện trong workspace. Bậc sửa giới hạn không khả thi, không có thay đổi cần hoàn nguyên. Local Root ghi độ lệch đã biết, giao đối soát Core kèm reactivation cho làn bảo trì workspace CVF. Quyết định S3 cho G2 tiếp tục trong phạm vi viewer, sau kết quả pre-dispatch portable của Cargo; doctor còn FAIL. Profile và Core là phụ thuộc giữ nguyên. Không dùng kết quả đó làm bằng chứng governance runtime, CI hay live provider.

## Execution Plan

- Phạm vi ghi implementation gồm `apps/frontend/src/**` và một file mới `tests/browser/g2.spec.ts`. Tái dùng Plan, Placement, cảnh báo và viewer hiện có. Giữ dữ liệu chính xác DA01, dùng thư mục SCST_DATA_DIR tạm DA02, giữ nhãn hầm ước tính và giới hạn hình học DA03, dùng toolchain/runner hiện có DA04, chứng minh luồng người xem với dữ liệu tổng hợp DA05.
- Kiểm thứ tự ổn định trên cùng snapshot; hỗ trợ đi trước bó được đỡ. Kiểm quan hệ vòng hoặc ID đỡ không tồn tại, giữ mặt bằng và định vị bó bị ảnh hưởng. Phân biệt SUPPORT_MISSING, LAYER_UNSUPPORTED và OUT_OF_BOUNDS. Kiểm từng bước, phát/tạm dừng, tốc độ 0.5×/1×/2×, giảm chuyển động và dự phòng WebGL. Browser spec có ca bình thường và ca cảnh báo. Chụp desktop và màn hẹp.
- Chạy backend pytest, build frontend, spec G2, full browser regression và worker-return gate. Bằng chứng đóng gói cũ chỉ thuộc G1. Nộp kết quả, ảnh và giới hạn tới `docs/reviews/SCST_3D_G2_EVIDENCE/worker-return.md`; Local Root sở hữu hồ sơ bằng chứng, continuity và commit. Claude xem đúng revision để ra quyết định review G2.
- Ngoài quyền ghi gồm backend, test có sẵn, DB/profile người dùng, raw VINAFCO untracked, dependency/lockfile, Core, activation/gate kit, dự án khác, G3, provider hoặc network effect và public remote. Bản local và bằng chứng G1 không được push.
- Trần G2 70 phút từ 17:04 Asia/Saigon ngày 07/12. Trần G tổng 240 phút theo B1 gồm G1 45, G2 70, G3 80, G4 45. Tính S3 vào G1, phần vượt trừ G3. Giữ thời gian đã dùng qua sửa. Dừng phần phụ thuộc khi quyền hoặc trần bị chạm. G3 cần order riêng; nếu hết công thì chỉ giữ phần G2 được review trong phạm vi thật.

## Checker Source Read-Ahead Block

Đã đọc checker installed `scripts/cvf_gates/check_gate_to_role_closeability.py`, `cvf_milestone_coverage.py`, `cvf_dg_continuity.py` và `cvf_dg_routing.py`. Pre-dispatch đã kiểm trạng thái `DISPATCH_READY` và route `INITIAL`. Trạng thái `COMPLETE_PENDING_REVIEW` dùng một block coverage pha `REVIEW` với action `REVIEW` và tất cả ID trong bảng authority. Next move, phase, order và handoff khớp continuity.

## Gate-To-Role Closeability Contract


closeabilityContractVersion: cvf.gate-role-closeability@1.0.0
closeabilityDisposition: CLOSEABLE
returnTimeRecheck: REQUIRED_BEFORE_REPAIR
implementationTopologyPolicy: BOUNDED_PATH_FAMILIES
foreseeableFileSplitDisposition: COVERED_BY_BOUNDED_PATH_FAMILY

| gateId | mustPassBy | repairOwner | repairPhase | mutationSurface | topology | commitOwner | commitPhase | dependsOn |
|---|---|---|---|---|---|---|---|---|
| authorization_review | PRE_DISPATCH | work-order-author | PRE_DISPATCH | docs/work_orders/SCST_3D_G2.md | EXACT_PATHS | commit-steward | DISPATCH_COMMIT | NONE |
| pre_dispatch_gate | PRE_DISPATCH | work-order-author | PRE_DISPATCH | docs/work_orders/SCST_3D_G2.md; docs/milestone-coverage-authority.json | EXACT_PATHS | commit-steward | DISPATCH_COMMIT | authorization_review |
| dispatch_continuity | IMPLEMENTATION | session-sync-steward | IMPLEMENTATION | CVF_SESSION/handoffs/AGENT_HANDOFF_G2.md material-SHA marker | EXACT_PATHS | session-sync-steward | DISPATCH_CONTINUITY_COMMIT | pre_dispatch_gate |
| focused_checker_tests | WORKER_RETURN | implementation-worker | IMPLEMENTATION | apps/frontend/src; tests/browser/g2.spec.ts | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | dispatch_continuity |
| adif_integrity | WORKER_RETURN | implementation-worker | IMPLEMENTATION | apps/frontend/src; tests/browser/g2.spec.ts | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | focused_checker_tests |
| pre_implementation_autorun | IMPLEMENTATION | implementation-worker | IMPLEMENTATION | docs/work_orders/SCST_3D_G2.md; CVF_SESSION | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | dispatch_continuity |
| worker_return_fast | WORKER_RETURN | implementation-worker | WORKER_RETURN | apps/frontend/src; tests/browser/g2.spec.ts; docs/reviews/SCST_3D_G2_EVIDENCE | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | focused_checker_tests, adif_integrity |
| reviewer_fast | REVIEW | reviewer | REVIEW | apps/frontend/src; tests/browser/g2.spec.ts; docs/reviews/SCST_3D_G2_EVIDENCE | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | worker_return_fast |
| pre_commit | PRE_MATERIAL_COMMIT | commit-steward | PRE_MATERIAL_COMMIT | docs; CVF_SESSION; IMPLEMENTATION_STATUS.json | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | reviewer_fast |
| terminal_completion_review | POST_MATERIAL | reviewer | REVIEW | docs/work_orders | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | pre_commit |
| continuity | CONTINUITY_COMMIT | session-sync-steward | CONTINUITY_COMMIT | CVF_SESSION; CVF_SESSION_MEMORY.md; IMPLEMENTATION_STATUS.json; docs/catalog | BOUNDED_PATH_FAMILIES | session-sync-steward | CONTINUITY_COMMIT | terminal_completion_review |
| committed_range_closure | POST_MATERIAL_CLOSURE | commit-steward | POST_MATERIAL_CLOSURE | docs/work_orders; CVF_SESSION | BOUNDED_PATH_FAMILIES | commit-steward | CORRECTIVE_MATERIAL_COMMIT | continuity |

## Technical disposition

Local Root tiếp nhận [review độc lập G2](../reviews/SCST_3D_G2_REVIEW.md) trên mã `073e9a2b4206de4d7df12b9dd828bcfcd0b8dbaa`.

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
    "id": "SCST-3D-G2",
    "consumer": "Người dùng viewer Cargo và chủ dự án",
    "outcome": "Xem thứ tự minh họa và định vị bó có cảnh báo trong viewer từ snapshot có nhãn.",
    "checkpoint": {
      "trigger": "Có bằng chứng G2-01 hoặc tới trần công hay ranh giới quyền",
      "owner": "Local Root và reviewer độc lập",
      "decision": "Xét tiếp nhận G2, sửa cùng phạm vi hoặc ghi phần chưa hoàn thành."
    }
  },
  "phase": "REVIEW",
  "action": {
    "kind": "REVIEW",
    "selected": [
      "G2-01"
    ],
    "owner": "Claude Local independent reviewer",
    "output": "docs/reviews/SCST_3D_G2_REVIEW.md",
    "budgetMinutes": 70,
    "stop": "Trả quyết định độc lập trên đúng revision mã hoặc ghi ranh giới bằng chứng và thời lượng còn lại.",
    "next": "Local Root ghi quyết định và xử lý findings; G3 cần hồ sơ riêng và phần ngân sách còn lại."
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
      "state": "NOT_STARTED",
      "gap": "Cần bản xuất cùng snapshot và kiểm offline/XLSX; chờ order riêng và ngân sách còn lại.",
      "owner": "Codex Local sau khi Local Root mở G3",
      "destination": "docs/work_orders/SCST_3D_G3.md",
      "evidence": []
    },
    {
      "id": "G4-01",
      "state": "NOT_STARTED",
      "gap": "Cần review độc lập đúng revision, hướng dẫn và disposition kỹ thuật.",
      "owner": "Claude reviewer và Local Root",
      "destination": "docs/reviews/SCST_3D_G2_REVIEW.md",
      "evidence": []
    }
  ],
  "supportingWork": [],
  "conclusions": {
    "tranche": "COMPLETE",
    "trancheSummary": "G2-01 đã được Claude review độc lập và Local Root tiếp nhận kỹ thuật.",
    "trancheEvidence": [
      {
        "path": "docs/reviews/SCST_3D_G2_REVIEW.md",
        "sha256": "9d9abffb7bd2dc69a184952c5c1b977e86e8c32e3923f32497a3b6a8aba31fd9"
      }
    ],
    "product": "PENDING",
    "productSummary": "G3/G4 và nghiệm thu nghiệp vụ còn mở.",
    "acceptance": [],
    "owner": "Chủ dự án Cargo"
  }
}
```
