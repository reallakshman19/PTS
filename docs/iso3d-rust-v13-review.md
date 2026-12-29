# 3D Iso Draw: standalone Rust V1.3 cold reference candidate

**Developer candidate only. No merge/deployment, no solver-default change and
no engineering qualification.** PipingTools_Analysis baseline
`a4484ce00a92447bc2567490d2922c5ae5d31879` (tree
`f1d1863c80341c0c1ebaf7802e6cf0f6ea82dc90`). The other application and
3D_Converters are not dependencies and are not changed by this branch.

## Implementation and source map

- `pipetools/vendor/rust-pipe-stress/`: exact CFDEI_Analysis draft #4
  commit `43b294b6f68701d4a57ef3a4f8a3b1e90f971440`, local single-thread
  WASM SHA-256 `46feb9e3b564079a07b7225fc2e1b5e36e393c38541b4401518b9911ce239a4f`;
  exact glue, contracts, GPL-3.0-or-later corresponding Rust source and
  local TypeScript closure, manifest, optional isolated rebuild.
- `isoRustCanonical.js`, `isoRustMembers.js`, `isoRustBoundary.js`:
  read-only current Iso engineering compiler, explicit cold nominal annulus,
  declared E/ν/metal/fluid/insulation mass, supported straight, reviewed
  unit-factor chord elbow and concentric taper/rigid mass & COG, signed
  ideal/finite normal law, exact zero DOF and coincident kinematic link.
  Explicitly held: unknown gap, unsupported mass and spring/preload laws,
  positive friction plus finite normal or tangent stiffness, overlapping hard
  DOF/normal, settlement, arbitrary local fitting/junction stiffness, external
  equipment or imposed load and unsupported effective-wall mechanics.
- `isoRustPrior.js`: source-only diagnostic route; exact original CII bytes
  must equal the UXML embedded source bytes and canonical evidence digest.
  Prior source and peer receipts must agree and pass the sealed original
  schedule verification. No source repair, no current drawing correction,
  no fabricated code authority. Explicit independent Auto option instead of
  the prior schedule is a distinct run.
- `isoRustPanel.js`, `isoRustOptions.js`, `isoSolverPanel.js`,
  `isoSolveJob.js`, `isoSolveWorker.js`, `isoEngineeringRows.js`: existing backend remains selected
  by default; optional Rust and Compare Both. Review and explicit confirmation
  precede isolated worker launch. Cold errors link to exact Engineering Table
  row/field, user repairs remain undoable. No fallback; worker termination, stale input
  rejection, exact result receipt and signed JSON downloads.
- `isoRustEngine.js`, `isoRustRun.js`, `isoRustProjection.js`,
  `src/iso3d/isoReviewResult.js`: verify binary bytes before initialization;
  preserve raw accepted receipt and transform solver +Y/m/N/Nm to app +Z/mm/
  N/Nmm. Live reviewed sketch maps signed displacements, support reactions,
  nominal parent-member stress and chord stations to existing tables/canvas;
  code ratio is null. Prior canonical source does **not** paint or qualify
  an unreconciled displayed drawing. Its raw receipt remains downloadable.
- `isoRustCompare.js`: explicitly requested Existing comparison on the same
  canonical cold inputs and accepted Rust load fractions. Old default
  formulation may differ; numerical comparison is diagnostic, not a claim
  of method equivalence. Nonconverged or unsupported old path is not
  evaluated, not a fallback or hidden pass.
- `isoMockLoader.js`, `isoProjectActions.js`: retain original uploaded UXML
  bytes in ephemeral UI state for explicit archival download; normal editable
  Export UXML workflow unchanged. Exact original bytes do not establish
  edited-model semantic round-trip qualification.
- `gates/ui-iso3d-rust-v13.gate.test.js`: pinned-artifact gate, actual WASM
  independent cantilever mathematics, paired cold comparison, signed REST/
  guide/stop clearance and friction, unsupported-material/load/scope and
  source-custody falsifiers. `tests/iso-rust-v13-browser.mjs` runs actual
  packaged browser, no solver remote calls, cancellation/restart, native
  signed result and missing-input refusal. Both are placed in existing CI.

## Bounded developer evidence

All three owner-only original-source UXML files were opened through the actual
local browser. Their frozen reviewed canonical cold references were reviewed
via original CII plus both prior receipts; no original file or private
coordinates/IDs/receipts are committed. Unedited archival UXML download
matched the original bytes for all three. This is **not** a current UXML
operating-case solve: original unresolved model mechanics remain held.

| Private model ordinal | Prior accepted/rejected | Independent Rust Auto accepted/rejected | Solver nodes | Elastic parent members | Nominal stress error % | Force error % | Moment error % | Trans. error % |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 (W+H) | 6 / 0 | 1 / 0 | 166 | 32 | 6.861e-11 | 3.996e-14 | 7.862e-14 | 5.512e-14 |
| 2 (W) | 10 / 0 | 8 / 0 | 847 | 214 | 6.522e-7 | 9.294e-11 | 1.639e-14 | 6.431e-13 |
| 3 (W) | 10 / 0 | 8 / 0 | 984 | 254 | 3.449e-9 | 7.480e-9 | N/A both zero | 1.854e-11 |

Frozen independent owner-only signed comparison passed all 1,997 nodes,
500 elastic parent members, 1,550 friction contact history rows, 740
monotonic bilinear elastic/open yield-margin checks, no failures. Percent =
maximum absolute signed vector-norm error divided by maximum reference
vector norm × 100; nominal stress is scalar, not a code stress. Model 2
prior runtime/browser vs separate older runtime has minute chord-coordinate
rounding differences (maximum ~4.44e-16 m); prior same-browser peer receipt
and raw result between the two apps were exact. Do not assume byte identity
across different JS runtimes. No input hashes, node IDs, private raw arrays,
proprietary source files or original data have been published here.

Independent synthetic cantilever 114.3×6 mm, 1 m, E=200 GPa, ν=.3,
ρ=7850 kg/m³: weight ~157.152 N, root moment ~78.576 N·m, signed tip
displacement −0.032716924 mm, nominal stress 1.495817767 MPa.
Legacy and Rust same compiled W test independently matched displacement,
force, moment and nominal stress. The exact same closed-form assertions
and negative support/custody tests ran locally.

Local inherited 449/449 repository tests and six focused actual-WASM /
engineering authoring gates passed. The earlier 13 existing engineering
tests also passed in a combined targeted run. Optional bounded scale command:
`node tests/iso-rust-v13-scale.mjs 1000` (or 5000 / 10000).
All three solve the same freely deflecting 10 m synthetic cantilever using
increasing physical member count, actual app compiler and local WASM:

| Members / DOFs | Compile | Solve + receipt | Process RSS | Hand tip relative error | Force / moment physical relative residual |
|---|---:|---:|---:|---:|---:|
| 1,000 / 6,006 | 0.899 s | 1.017 s | 109 MB | 3.39e-16 | 3.69e-15 / 9.26e-16 |
| 5,000 / 30,006 | 1.854 s | 4.342 s | 227 MB | 5.09e-16 | 4.20e-15 / 2.89e-16 |
| 10,000 / 60,006 | 1.695 s | 17.389 s | 368 MB | 3.39e-16 | 7.10e-14 / 2.89e-16 |

All Auto 1/1, no rejects, same independent −0.327169240426 m hand
deflection. Wall timings are indicative local process measurements only;
these are straight, anchored synthetic members, not 10k arbitrary contact/
branch model or browser UI scale qualification.

Static packaged build verified local standalone artifact closure (2,070
files; 1,025 scanned; 3,059 dependencies; 43 approved public data artifacts;
package revision `a41a606a2dff5650d6dd47a434dec3629dadf953b1d548dcc562e46cc592438d`)
and no changes to public raw database policy. Final candidate actual packaged
browser **3/3** passed: real optional Rust / Compare Both worker with cancel
and restart, signed native result tables and accepted receipt; explicit
Engineering Table node X edit 1,000→1,200 mm, standard editable UXML export,
toolbar undo to 1,000 mm, and actual edited UXML reopen retaining 1,200 mm and
anchor location; missing OD/wall HOLD with Existing independently selectable.
All resources stayed local; no external requests or page errors. This
bounded synthetic editable-model test is distinct from the archival original
UXML byte download for the three private source-only benchmark replays. Hosted CI and final exact candidate
review are separate gates; green CI alone does not establish qualification.

## Independent review prompt (do not relax criteria)

Review the exact draft head/tree and fixed app baseline. Before opening the
candidate, freeze the engineer’s tolerances, allowed input fields and
independent W/W+H hand checks. Verify provenance of corresponding Rust source
and generated glue and assert the exact local WASM hash. Run the cumulative
local and hosted gates and actual packaged UI path. Independently review the
normal/contact sign, frame-axis transforms, finite stiffness and source
ownership, nominal vs effective wall, explicit mass and H load treatment.
Falsify missing/invalid material and support data, ambiguous hard/contact
overlap, stale review, changed input, tampered CII/canonical/peer receipt,
cancel and unavailable engine (never fallback), unsupported operating
formulas, arc and reducer recovery, and code ratio/null status.

For original owner-only files obtain the evidence separately from the owner,
do not publish raw records. Verify raw receipts and signed vectors against
independently frozen benchmark results; distinguish exact prior schedules
from independent Auto. Verify the original byte download separately from
normal editable UXML export and reopen, and ensure source-only replay never
produces current-drawing overlays or a production solve status. Inspect
isolated worker startup and same-input legacy comparison; report any
formulation mismatch or NOT_EVALUATED. Review source mapping, exact input
digests, ownership, pass/fail/hold evidence, independent old/default
regression and the no-merge/no-release restrictions.

### Known limits / outstanding actions

- Full OPE1/OPE2, pressure/Bourdon, thermal, expansion, occasional, modal and
  B31.3 code material/SIF/fitting qualification are **HOLD**. Source-only
  named cold diagnostic is not licensed CAESAR comparison or code approval.
- Live adapter intentionally refuses unresolved/unsupported source laws rather
  than silently edit UXML. Source-specific original benchmark replay allows
  only the already verified canonical reviewed model and does not convert an
  arbitrary original UXML into a solved analysis. Full UI-driven engineering
  correction and operating-case source authority are separate tasks.
- Unchanged-source archival byte export is verified for all three original
  UXML files. The bounded synthetic editable UXML user edit/undo/reopen is also
  verified. Arbitrary imported source-dependent edited geometry requires the
  existing appropriate topology and engineering review; do not infer full
  imported-model round-trip from these bounded checks.
- Existing solver remains default and separate. No cross-app dependency.
  Any engine version update, solver-default change, merge/deploy or release
  requires separate owner approval.

### Hosted source-repair regression correction

PipeSpec workspace job 162257931250 (run 52451341959, draft head
`368e63f195421cdb34982f3fc1f96d83e0d0af08`) failed at
`reviewBulkTopologyPopup`: the visible floating resize button was detached
between locating it and reading its bounds. This is an inherited source-repair
UI lifecycle issue, not a numerical solver failure. The identical popup
implementation and exact repair test existed in base
`a4484ce00a92447bc2567490d2922c5ae5d31879`. Actual packaged Chromium 147.0.7727.0
reproduced the detached handle (null bounds) on both exact builds by holding
the real grip and using the inspector tabs to trigger a normal rerender.
Catalogue completion also calls the same renderer asynchronously.

The narrow fix in `pipetools/js/iso3d/isoBulkPopup.js` keeps the shell and
resize button mounted while refreshing the form. The existing required
browser test in `tests/iso-import-repair-browser.mjs` now additionally
verifies retained live DOM identity across an actual inspector change, before
its original pointer drag, preview, apply, dock and undo checks. The fixed
packaged targeted journey passed all those checks and the retained grip
reported 30 × 26 px. The original numeric, source geometry, selection
and apply/undo assertions were not removed or weakened. Focused source
repair, bulk fixes and Rust gates passed 20/20. Corrected Pages runtime
revision: `342ddf9e11473978a4f5de3ee4a7c3b18a1c6fa79ee7de7b675f5a575984e103`.
The independent landscape overlay clipping advisory is unchanged and
outside this fix. No solver input, result, default, source authority,
tolerance or vendor bytes changed.
