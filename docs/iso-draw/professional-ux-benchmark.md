# Professional ISO Draw UX — browser comparison

Scope: PipingTools model-only native ISO Draw. This is not solver qualification,
an independent commercial CAD comparison, or a change to Simplified Analysis.
The external CAD UI was used only as a visual reference.

## Reproducible browser runs

Use a built PipingTools Pages directory and an independently built frozen reference.
The test authors a synthetic fixture with distinct straight spans, opens it through
the actual File Open UI, performs seven zoom actions, and selects the same 20
physically hittable spans on each side through pointer events. The clock is measured
from pointerdown until both the selected SVG member and its property inspector are
visible on a browser animation frame. It then downloads the native project and
complete SVG and checks exact node and member arrays and full export counts.

```sh
PIPESPEC_SITE_ROOT=/path/to/candidate \
ISO_SCALE_BASELINE_ROOT=/path/to/reference \
ISO_SCALE_N=10000 ISO_STAGE_EVIDENCE=/path/to/evidence \
node tests/iso-large-model-browser.mjs
```

Allowed scales are 1,000 / 10,000 / 50,000 spans. Omit the baseline to run a
candidate-only observation. Use `CHROMIUM_PATH` when needed; otherwise Playwright's
installed Chromium is used. Set `ISO_SCALE_PROFILE=1` or
`ISO_SCALE_CPU_PROFILE=1` for diagnostic instrumentation, not comparative timing.
An incomplete/failed run exits nonzero and retains its incremental receipt.

```sh
PIPESPEC_SITE_ROOT=/path/to/candidate \
ISO_SCALE_BASELINE_ROOT=/path/to/reference \
ISO_STAGE_EVIDENCE=/path/to/effort \
node tests/iso-user-effort-browser.mjs
```

The effort test starts blank and creates the same 4,000 mm pipe, sets OD 219.1 mm
and wall 8.18 mm, previews and cancels a valve, confirms an anchor, and saves.
Report actual UI actions separately from evidence-only downloads and automation waits.

## Observed results

Frozen original reference: `911c3109693507bf12b63373b51a63151cd3a92d`.
Intermediate context/graphics candidate was subsequently committed as
`c243f5d737e48bb45792f1460148a2f60c9a6338`.

| Spans | Original p95 | Intermediate p95 | Full SVG members |
|---:|---:|---:|---:|
| 1,000 | 264.8 ms | 190.8 ms | 1,000 |
| 10,000 | 2,649.5 ms | 233.5 ms | 10,000 |
| 50,000 | Not run | 546.4 ms | 50,000 |

The 50,000-span candidate-only run imported in 3.06 s and exported all
50,000 spans and 100,000 nodes. All 20 selected IDs per run and the exact model
arrays were retained.

A narrow hover ownership refinement was tested in a fresh pair against the
intermediate candidate (not the original reference). It cancels the queued
hover frame on pointerdown; a genuine subsequent mouse movement restores hover.
This avoids resolving tooltip layout during a selection.

| Spans | Immediate reference p95 | Refined p95 |
|---:|---:|---:|
| 1,000 | 170.8 ms | 155.3 ms |
| 10,000 | 197.2 ms | 140.9 ms |

The final refined 50,000-span candidate-only replay imported in 3.593 s,
selected 20 members with p95 588.2 ms, and again retained all 50,000 members
and 100,000 nodes in exact downloads. It was not a paired timing run; do not
claim a 50,000-span speedup.

Each side used the same physical hit IDs, exact saved arrays and complete SVG
counts. These are single paired browser observations, not a hardware-independent
performance guarantee: import and zoom timings vary with browser load. The
aspirational 50 ms selection target is not met. At 1,000 spans, median observed
JSON serialization + local storage was 3.6 ms; the main UI paint and tooltip
layout were larger sampled CPU costs. Do not alter engineering persistence on
the basis of this profile. Further latency reduction would need separately
qualified incremental screen rendering.

| User effort | Original | Refined native interactions |
|---|---:|---:|
| Clicks | 14 | 10 |
| Drags | 0 | 2 |
| Dropdown entries | 2 | 2 |
| Field entries | 3 | 3 |
| Total | 19 | 17 |

The actual final member and restraint arrays were identical. This is one bounded
authoring workflow; it does not establish a universal click budget.

No application or engineering-source fixture data are added by these tests.
The WT01 source-graphics and native-model fidelity tests are separate.
