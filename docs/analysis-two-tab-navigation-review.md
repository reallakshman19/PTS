# Analysis workspace navigation — review
Baseline: PipingTools_Analysis main `a4484ce00a92447bc2567490d2922c5ae5d31879`.

## Scope and reconciliation
| Before (7 basic / 8 advanced buttons) | After |
|---|---|
| Loop | 2D / Thermal loop |
| 2D Screening | 2D / 2D screening |
| Rack | 2D / Batch Rack popup |
| Simplified 3D | 3D |
| Project (advanced) | 3D / Shared engineering project, respecting existing advanced setting |
| SPL2 DB, Config, Diagnostics | Utilities selector and Back to calculation |
 
The two dimension tabs are the only primary Analysis tabs. The independent 3D Iso Draw and advanced 3D Stress & Network application modules are unchanged. Legacy internal route identifiers and stored model fields stay valid, including direct handoffs to Rack. Switching dimensions and closing Rack preserve each dimension's last chosen calculation and editing state. Keyboard arrows/Home/End navigate the group; Escape closes Rack. Nothing is inferred or recalculated differently because of navigation.

The Batch Rack popup shows input lines, a compact stress/operating bent load/frequency/status table, and compact cross-section/loop-plan drawings. Full estimated load tables, support schedules, code input, detailed engineering receipts and whole-rack model remain available. Warnings and PARTIAL / FAIL distinctions are preserved. No partial result is promoted to PASS. The popup owns scrolling and remains closable on a narrow screen.

## Validation
- Five focused navigation gates, including exact deep equality of the default rack solver result before and after navigation and row/global ownership.
- Actual desktop Chromium (1440 × 900): two tabs; screening -> Rack -> screening; 3D route; zero page errors; default Rack remains PARTIAL, 30.9 MPa, 6,644 N operating bent load, 35.74 Hz. Compact drawings rendered.
- Dedicated browser regression exercises both Rack modes, adding and retaining a rack row, expand/collapse, keyboard, utility return, and narrow screen. Hosted workflow runs this and existing solver-workspace browser regression.
- Existing browser journeys use the actual new dimension/select/popup controls instead of old navigation buttons. Numerical assertions remain unchanged.

This is a UI candidate, not an engineering qualification or release. No engine or default settings changes, merge, or deployment.
