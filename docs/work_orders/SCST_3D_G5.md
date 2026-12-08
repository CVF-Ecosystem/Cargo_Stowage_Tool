# Cargo G5 — work order

Status: CLOSED_TECHNICAL
dispatchKind: REWORK
reviewerLocalRepairBoundary: MATERIAL_DESIGN_CHANGE
reviewerLocalRepairBasis: S4 and S5 change color precedence and add offline deselection. S6 needs positive rendered-color evidence.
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
Base: 1cdbf2f (G5 ban đầu từ 23a9649)

## Quyền và phạm vi

B1, yêu cầu ngày 07/12 và SPEC docs/specs/SCST_3D_G5.md. BUILD trong apps/frontend/src, tests/browser và hồ sơ G5. Chỉ dùng DB tạm. Trần 150 phút cho SPEC, BUILD, kiểm và sửa sau review. Claude review độc lập. Kế thừa quyết định S3 trong WO G2: doctor 26/29, lệch public core, lock và activation thuộc bảo trì workspace. Portable pre-dispatch kiểm packet Cargo trước BUILD.

## Sửa theo review G5 ngày 08/12

LAW `4b83a2b`, review SHA-256 `16bd3d89a323d18627575183f06fc8ced1e8f937b36929c003807c989e82f64a`. Codex thực hiện S1–S3, N2, N3 trong trần còn lại; chỉ Claude kiểm độc lập sau khi có file xuất và ảnh mới. S3 dùng snapshot SUPPORT_MISSING trên DB tạm. Hướng dẫn, mã băm và thời gian ghi vào phần bổ sung worker-return.

**G5-N1.** Việc từ chối bó đỡ cùng tầng là chủ ý. Backend tính tầng cần có bằng tầng cao nhất của các bó đỡ cộng một, bất kể thứ tự bản ghi. Sai chỉ số sinh `LAYER_INDEX_INVALID` (`services/backend/app/domain/rules/__init__.py:90–92`). Đây là kiểm riêng với kiểm cao độ mặt trên ở dòng 73–76. Ca `zero` trong `tests/backend/test_m3a_rules.py:180–187` đặt bó trên đúng cao độ nhưng khai cùng tầng với bó đỡ, kết quả là DRAFT có cảnh báo. Snapshot lỗi vẫn xem được; trình tự chỉ mở khi quan hệ đã kiểm hợp lệ.

## HOLD tại 1cdbf2f và quyết định sửa S4–S6

Review LAW `7d9bf45`, SHA-256 `1f5ba68345de522e1e7791091d409a008163fae9357577c04832c19d648aee62`. S1 đã dùng màu xám cho tất cả bó ngoài tập quan hệ, kể cả khi tập này rỗng do thiếu dữ liệu. WebGL offline lại không có viền cảnh báo hay cách bỏ chọn. Bài kiểm chỉ tìm màu quan hệ, nên bỏ lọt hai lỗi. Lượt sửa tách việc chưa biết quan hệ khỏi quan hệ đã biết, bảo toàn màu cảnh báo ở bó bị làm mờ, bổ sung bỏ chọn và kiểm cả trạng thái trước, trong, sau khi chọn. Để tránh đạt giả do cập nhật bất đồng bộ, chỉ kiểm trạng thái âm sau khi thấy B02 đã đổi màu. Claude kiểm độc lập trước FREEZE. N4 thuộc làn bảo trì riêng.

## Checker Source Read-Ahead Block

Đã đọc các checker closeability, coverage, continuity và routing trong `scripts/cvf_gates/`. Trạng thái `DISPATCH_READY`, route `REWORK`, coverage pha `DISPATCH` và action `IMPLEMENT`, đủ bốn hàng G5-01 đến G5-04.

## Gate-To-Role Closeability Contract


closeabilityContractVersion: cvf.gate-role-closeability@1.0.0
closeabilityDisposition: CLOSEABLE
returnTimeRecheck: REQUIRED_BEFORE_REPAIR
implementationTopologyPolicy: BOUNDED_PATH_FAMILIES
foreseeableFileSplitDisposition: COVERED_BY_BOUNDED_PATH_FAMILY

| gateId | mustPassBy | repairOwner | repairPhase | mutationSurface | topology | commitOwner | commitPhase | dependsOn |
|---|---|---|---|---|---|---|---|---|
| authorization_review | PRE_DISPATCH | work-order-author | PRE_DISPATCH | docs/work_orders/SCST_3D_G5.md | EXACT_PATHS | commit-steward | DISPATCH_COMMIT | NONE |
| pre_dispatch_gate | PRE_DISPATCH | work-order-author | PRE_DISPATCH | docs/work_orders/SCST_3D_G5.md; docs/milestone-coverage-authority.json | EXACT_PATHS | commit-steward | DISPATCH_COMMIT | authorization_review |
| dispatch_continuity | IMPLEMENTATION | session-sync-steward | IMPLEMENTATION | CVF_SESSION/handoffs/AGENT_HANDOFF_G5.md material-SHA marker | EXACT_PATHS | session-sync-steward | DISPATCH_CONTINUITY_COMMIT | pre_dispatch_gate |
| focused_checker_tests | WORKER_RETURN | implementation-worker | IMPLEMENTATION | apps/frontend/src; tests/browser | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | dispatch_continuity |
| adif_integrity | WORKER_RETURN | implementation-worker | IMPLEMENTATION | apps/frontend/src; tests/browser | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | focused_checker_tests |
| pre_implementation_autorun | IMPLEMENTATION | implementation-worker | IMPLEMENTATION | docs/work_orders/SCST_3D_G5.md; CVF_SESSION | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | dispatch_continuity |
| worker_return_fast | WORKER_RETURN | implementation-worker | WORKER_RETURN | apps/frontend/src; tests/browser; docs/reviews/SCST_3D_G5_EVIDENCE | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | focused_checker_tests, adif_integrity |
| reviewer_fast | REVIEW | reviewer | REVIEW | apps/frontend/src; tests/browser; docs/reviews/SCST_3D_G5_EVIDENCE | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | worker_return_fast |
| pre_commit | PRE_MATERIAL_COMMIT | commit-steward | PRE_MATERIAL_COMMIT | docs; CVF_SESSION; IMPLEMENTATION_STATUS.json | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | reviewer_fast |
| terminal_completion_review | POST_MATERIAL | reviewer | REVIEW | docs/work_orders | BOUNDED_PATH_FAMILIES | commit-steward | MATERIAL_COMMIT | pre_commit |
| continuity | CONTINUITY_COMMIT | session-sync-steward | CONTINUITY_COMMIT | CVF_SESSION; CVF_SESSION_MEMORY.md; IMPLEMENTATION_STATUS.json; docs/catalog | BOUNDED_PATH_FAMILIES | session-sync-steward | CONTINUITY_COMMIT | terminal_completion_review |
| committed_range_closure | POST_MATERIAL_CLOSURE | commit-steward | POST_MATERIAL_CLOSURE | docs/work_orders; CVF_SESSION | BOUNDED_PATH_FAMILIES | commit-steward | CORRECTIVE_MATERIAL_COMMIT | continuity |

## Milestone coverage

```cvf-milestone-coverage-json
{
  "schemaVersion": "cvf.milestoneCoverage@1.0.0",
  "authority": {
    "path": "docs/specs/SCST_3D_G5.md",
    "heading": "## G5 acceptance",
    "sha256": "884c2ab2379a32803c9ff0df23d51e7b07830251d890ea8520064940c1961301"
  },
  "milestone": {
    "id": "SCST-3D-G5",
    "consumer": "Người dùng viewer Cargo và chủ dự án",
    "outcome": "Khảo sát tầng, quan hệ đỡ và góc nhìn trong app và HTML offline.",
    "checkpoint": {
      "trigger": "Có hồ sơ kiểm G5 hoặc chạm trần 150 phút.",
      "owner": "Local Root Cargo và reviewer độc lập",
      "decision": "Xét bản xuất và bằng chứng, xác định phần cần sửa hoặc chuyển review."
    }
  },
  "phase": "REVIEW",
  "action": {
    "kind": "REVIEW",
    "selected": [
      "G5-01",
      "G5-02",
      "G5-03",
      "G5-04"
    ],
    "owner": "Claude independent reviewer",
    "output": "docs/reviews/SCST_3D_G5_REVIEW.md",
    "budgetMinutes": 104,
    "stop": "Khi giao REVIEW hoặc hết ngân sách 150 phút gồm sửa sau review.",
    "next": "G5 technically frozen. Await owner business acceptance, decision to merge the G5 branch into main and decision on public push."
  },
  "rows": [
    {
      "id": "G5-01",
      "state": "VERIFIED",
      "gap": "Accepted at G5 recheck 2.",
      "owner": "Local Root Cargo",
      "destination": "docs/reviews/SCST_3D_G5_REVIEW.md",
      "evidence": [
        {
          "path": "docs/reviews/SCST_3D_G5_EVIDENCE/worker-return.md",
          "sha256": "5f38703ae795870bb36b8af670821cab0e112fb4173fb27320cd6d1fe7a9f31d"
        },
        {
          "path": "docs/reviews/SCST_3D_G5_REVIEW.md",
          "sha256": "610d0303a5545182d086cf96405cb6d67877c387b622e1a956c4ecba65403b79"
        }
      ]
    },
    {
      "id": "G5-02",
      "state": "VERIFIED",
      "gap": "Accepted at G5 recheck 2.",
      "owner": "Local Root Cargo",
      "destination": "docs/reviews/SCST_3D_G5_REVIEW.md",
      "evidence": [
        {
          "path": "docs/reviews/SCST_3D_G5_EVIDENCE/worker-return.md",
          "sha256": "5f38703ae795870bb36b8af670821cab0e112fb4173fb27320cd6d1fe7a9f31d"
        },
        {
          "path": "docs/reviews/SCST_3D_G5_REVIEW.md",
          "sha256": "610d0303a5545182d086cf96405cb6d67877c387b622e1a956c4ecba65403b79"
        }
      ]
    },
    {
      "id": "G5-03",
      "state": "VERIFIED",
      "gap": "Accepted at G5 recheck 2.",
      "owner": "Local Root Cargo",
      "destination": "docs/reviews/SCST_3D_G5_REVIEW.md",
      "evidence": [
        {
          "path": "docs/reviews/SCST_3D_G5_EVIDENCE/worker-return.md",
          "sha256": "5f38703ae795870bb36b8af670821cab0e112fb4173fb27320cd6d1fe7a9f31d"
        },
        {
          "path": "docs/reviews/SCST_3D_G5_REVIEW.md",
          "sha256": "610d0303a5545182d086cf96405cb6d67877c387b622e1a956c4ecba65403b79"
        }
      ]
    },
    {
      "id": "G5-04",
      "state": "VERIFIED",
      "gap": "Accepted at G5 recheck 2.",
      "owner": "Local Root Cargo",
      "destination": "docs/reviews/SCST_3D_G5_REVIEW.md",
      "evidence": [
        {
          "path": "docs/reviews/SCST_3D_G5_EVIDENCE/worker-return.md",
          "sha256": "5f38703ae795870bb36b8af670821cab0e112fb4173fb27320cd6d1fe7a9f31d"
        },
        {
          "path": "docs/reviews/SCST_3D_G5_REVIEW.md",
          "sha256": "610d0303a5545182d086cf96405cb6d67877c387b622e1a956c4ecba65403b79"
        }
      ]
    }
  ],
  "supportingWork": [],
  "conclusions": {
    "tranche": "COMPLETE",
    "trancheSummary": "G5 technically accepted after independent recheck 2.",
    "trancheEvidence": [
      {
        "path": "docs/reviews/SCST_3D_G5_REVIEW.md",
        "sha256": "610d0303a5545182d086cf96405cb6d67877c387b622e1a956c4ecba65403b79"
      }
    ],
    "product": "PENDING",
    "productSummary": "Owner acceptance, merge and public push remain separate decisions.",
    "acceptance": [],
    "owner": "Chủ dự án Cargo"
  }
}
```

Bàn giao thi công tại `docs/reviews/SCST_3D_G5_EVIDENCE/worker-return.md`.

Local Root đóng kỹ thuật G5 theo [review lần 2](../reviews/SCST_3D_G5_REVIEW.md).
