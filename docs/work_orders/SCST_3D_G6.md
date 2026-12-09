# Cargo G6 — work order

Status: CLOSED_TECHNICAL
dispatchKind: REWORK
reviewerLocalRepairBoundary: MATERIAL_DESIGN_CHANGE
reviewerLocalRepairBasis: Capture colors, framing and warning identity change materially. New browser proof and four-renderer outputs required.
unchangedObjective: YES
unchangedDesign: NO
unchangedPaths: YES
unchangedAuthority: YES
unchangedEffects: YES
unchangedCommitOwner: YES
evidenceDetermined: YES
focusedVerification: Verify selection colors and missing support on both renderers of each delivery, then run the full regression suite.
Owner: Local Root Cargo
Risk: R2
Base: 66152c1

## Quyền và phạm vi

B1, yêu cầu ngày 08/12 và SPEC docs/specs/SCST_3D_G6.md. BUILD trong apps/frontend/src, tests/browser và hồ sơ G6. Chỉ dùng DB tạm. Trần 180 phút cho SPEC, BUILD, kiểm và sửa sau review. Claude review độc lập. Kế thừa quyết định S3 trong WO G2: doctor 26/29, lệch public core, lock và activation thuộc bảo trì workspace. Portable pre-dispatch kiểm packet Cargo trước BUILD.

Brief LAW bb1baf6, SHA-256 7c48a4dfe9714e87950bae73d20d2dae2850df9ff425e06bc9e6a71d4934eb0f. Chỉ xuất bằng chứng tổng hợp. Giữ backend, dependency, lockfile và cấu hình đóng gói hiện tại.

## Review có điều kiện và phạm vi sửa

LAW 807f172, SHA-256 ae82335d5dfec26e4ef547d6552a1f67992a0b80f235bb1cc08a9ba5826e8ee6. S1–S2 phát sinh do lấy màu và khung trực tiếp từ cảnh tương tác mà ảnh thiếu bước phát. S3 do hai nguồn câu cảnh báo. S4 do fixture chỉ có lỗi hình học. S5 do dùng chung fill cho cảnh báo và lựa chọn. S6 do màu nhóm gần cam; N1 cần liên kết mô tả khi focus. Sửa và kiểm cả bốn đường xuất; giữ sup03 budget, chỉ dùng dữ liệu tổng hợp trong bằng chứng, còn khoảng 147 phút. Claude kiểm lại một lần.

## Checker Source Read-Ahead Block

Đã đọc các checker closeability, coverage, continuity và routing trong `scripts/cvf_gates/`. Trạng thái `DISPATCH_READY`, route `REWORK`, coverage pha `DISPATCH` và action `IMPLEMENT`, đủ ba hàng G6-01 đến G6-03.

## Gate-To-Role Closeability Contract


closeabilityContractVersion: cvf.gate-role-closeability@1.0.0
closeabilityDisposition: CLOSEABLE
returnTimeRecheck: REQUIRED_BEFORE_REPAIR
implementationTopologyPolicy: BOUNDED_PATH_FAMILIES
foreseeableFileSplitDisposition: COVERED_BY_BOUNDED_PATH_FAMILY

| gateId | mustPassBy | repairOwner | repairPhase | mutationSurface | topology | commitOwner | commitPhase | dependsOn |
|---|---|---|---|---|---|---|---|---|
| authorization_review | PRE_DISPATCH | work-order-author | PRE_DISPATCH | docs/work_orders/SCST_3D_G6.md | EXACT_PATHS | commit-steward | DISPATCH_COMMIT | NONE |
| pre_dispatch_gate | PRE_DISPATCH | work-order-author | PRE_DISPATCH | docs/work_orders/SCST_3D_G6.md; docs/milestone-coverage-authority.json | EXACT_PATHS | commit-steward | DISPATCH_COMMIT | authorization_review |
| dispatch_continuity | IMPLEMENTATION | session-sync-steward | IMPLEMENTATION | CVF_SESSION/handoffs/AGENT_HANDOFF_G6.md material-SHA marker | EXACT_PATHS | session-sync-steward | DISPATCH_CONTINUITY_COMMIT | pre_dispatch_gate |
| focused_checker_tests | WORKER_RETURN | implementation-worker | IMPLEMENTATION | apps/frontend/src; tests/browser | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | dispatch_continuity |
| adif_integrity | WORKER_RETURN | implementation-worker | IMPLEMENTATION | apps/frontend/src; tests/browser | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | focused_checker_tests |
| pre_implementation_autorun | IMPLEMENTATION | implementation-worker | IMPLEMENTATION | docs/work_orders/SCST_3D_G6.md; CVF_SESSION | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | dispatch_continuity |
| worker_return_fast | WORKER_RETURN | implementation-worker | WORKER_RETURN | apps/frontend/src; tests/browser; docs/reviews/SCST_3D_G6_EVIDENCE | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | focused_checker_tests, adif_integrity |
| reviewer_fast | REVIEW | reviewer | REVIEW | apps/frontend/src; tests/browser; docs/reviews/SCST_3D_G6_EVIDENCE | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | worker_return_fast |
| pre_commit | PRE_MATERIAL_COMMIT | commit-steward | PRE_MATERIAL_COMMIT | docs; CVF_SESSION; IMPLEMENTATION_STATUS.json | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | reviewer_fast |
| terminal_completion_review | POST_MATERIAL | reviewer | REVIEW | docs/work_orders | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | pre_commit |
| continuity | CONTINUITY_COMMIT | session-sync-steward | CONTINUITY_COMMIT | CVF_SESSION; CVF_SESSION_MEMORY.md; IMPLEMENTATION_STATUS.json; docs/catalog | BOUNDED_PATH_FAMILIES | session-sync-steward | CONTINUITY_COMMIT | terminal_completion_review |
| committed_range_closure | POST_MATERIAL_CLOSURE | commit-steward | POST_MATERIAL_CLOSURE | docs/work_orders; CVF_SESSION | BOUNDED_PATH_FAMILIES | commit-steward | CORRECTIVE_MATERIAL_COMMIT | continuity |

## Milestone coverage

```cvf-milestone-coverage-json
{
  "schemaVersion": "cvf.milestoneCoverage@1.0.0",
  "authority": {
    "path": "docs/specs/SCST_3D_G6.md",
    "heading": "## G6 acceptance",
    "sha256": "cbc3dcd360ab9ed709881f9b8204b63a3931c46830222ba4927b4715b196f1ee"
  },
  "milestone": {
    "id": "SCST-3D-G6",
    "consumer": "Người dùng viewer Cargo và chủ dự án",
    "outcome": "Đọc màu thuộc tính, thẻ thông tin và lấy bộ ảnh trên hai viewer.",
    "checkpoint": {
      "trigger": "Có hồ sơ kiểm G6 hoặc chạm trần 180 phút.",
      "owner": "Local Root Cargo và reviewer độc lập",
      "decision": "Xét bản xuất và bằng chứng, xác định phần cần sửa hoặc chuyển review."
    }
  },
  "phase": "REVIEW",
  "action": {
    "kind": "REVIEW",
    "selected": [
      "G6-01",
      "G6-02",
      "G6-03"
    ],
    "owner": "Claude independent reviewer",
    "output": "docs/reviews/SCST_3D_G6_REVIEW.md",
    "budgetMinutes": 147,
    "stop": "Khi giao REVIEW hoặc hết ngân sách 180 phút gồm sửa sau review.",
    "next": "G6 technically frozen. Cargo 3D is PARKED until real-product use; resume with R-N1 and LAW group 2 items 5 and 6."
  },
  "rows": [
    {
      "id": "G6-01",
      "state": "VERIFIED",
      "gap": "Accepted at independent G6 recheck.",
      "owner": "Local Root Cargo",
      "destination": "docs/reviews/SCST_3D_G6_REVIEW.md",
      "evidence": [
        {
          "path": "docs/reviews/SCST_3D_G6_EVIDENCE/worker-return.md",
          "sha256": "34a10b82292b0a6ed568b00aa8cc30a2d06fe571ea5eef36711fb024c22e3203"
        },
        {
          "path": "docs/reviews/SCST_3D_G6_REVIEW.md",
          "sha256": "8ac229c54dc74611309585651e48bfc39e7893503c4ba5d8ba3021d8c5754b3f"
        }
      ]
    },
    {
      "id": "G6-02",
      "state": "VERIFIED",
      "gap": "Accepted at independent G6 recheck.",
      "owner": "Local Root Cargo",
      "destination": "docs/reviews/SCST_3D_G6_REVIEW.md",
      "evidence": [
        {
          "path": "docs/reviews/SCST_3D_G6_EVIDENCE/worker-return.md",
          "sha256": "34a10b82292b0a6ed568b00aa8cc30a2d06fe571ea5eef36711fb024c22e3203"
        },
        {
          "path": "docs/reviews/SCST_3D_G6_REVIEW.md",
          "sha256": "8ac229c54dc74611309585651e48bfc39e7893503c4ba5d8ba3021d8c5754b3f"
        }
      ]
    },
    {
      "id": "G6-03",
      "state": "VERIFIED",
      "gap": "Accepted at independent G6 recheck.",
      "owner": "Local Root Cargo",
      "destination": "docs/reviews/SCST_3D_G6_REVIEW.md",
      "evidence": [
        {
          "path": "docs/reviews/SCST_3D_G6_EVIDENCE/worker-return.md",
          "sha256": "34a10b82292b0a6ed568b00aa8cc30a2d06fe571ea5eef36711fb024c22e3203"
        },
        {
          "path": "docs/reviews/SCST_3D_G6_REVIEW.md",
          "sha256": "8ac229c54dc74611309585651e48bfc39e7893503c4ba5d8ba3021d8c5754b3f"
        }
      ]
    }
  ],
  "supportingWork": [],
  "conclusions": {
    "tranche": "COMPLETE",
    "trancheSummary": "G6 technically accepted at independent recheck.",
    "trancheEvidence": [
      {
        "path": "docs/reviews/SCST_3D_G6_REVIEW.md",
        "sha256": "8ac229c54dc74611309585651e48bfc39e7893503c4ba5d8ba3021d8c5754b3f"
      }
    ],
    "product": "PENDING",
    "productSummary": "Owner business acceptance, G6 merge into main and decision on public push. Prior measured-hold, M5c and M4 checkpoints remain.",
    "acceptance": [],
    "owner": "Chủ dự án Cargo"
  }
}
```

[Bàn giao kiểm lại G6](../reviews/SCST_3D_G6_EVIDENCE/worker-return.md#kiem-lai-g6).

Local Root đóng kỹ thuật G6 theo [biên bản kiểm lại](../reviews/SCST_3D_G6_REVIEW.md). Mảng 3D PARKED đến khi dùng với sản phẩm thật.
