# Formula trace visibility

The app-wide preference is in **Settings → Appearance & Pipe and Fitting data → Formula trace visibility**. It persists locally across modules and reloads, independently of engineering settings. The initial/reset or invalid setting is Masked.

| Mode | User-facing presentation |
| --- | --- |
| Masked | Formula detail is represented by opaque, blur-like placeholders. Equations and substitutions do not appear as hidden text in trace DOM. |
| Compact | Formula and substitution detail is omitted; named steps, engineering quantities, results and units remain. |
| Engineering review | The full trace is selectable and available for engineering review. |

The previous "Preview only" formula-trace watermark and blanket selection/copy lock are retired. This does not remove real preview/qualification notices, warnings, assumptions or HOLD states elsewhere.

## Boundaries

The policy is implemented at the presentation/export boundary; it does not alter the solver inputs, calculation kernels, default engineering assumptions, numerical tolerances or original calculation records. Screen and presentation-result export paths use the same visibility preference. It includes Pipe and Fitting data derived-property explanation, Pipe Support Span sizing/physical/vibration traces and report outputs, Analysis screening, Section Designer spacing and placement score, shared rack engineering results, advanced network calculation records, and Reports. Settings exposes the preference. No new 3D Iso Draw solver scope is introduced.

Results (including signed results and units), code references, method IDs, model geometry, source provenance, engineering limitations and qualification states remain accessible. Independent benchmark documents and deliberately lossless project/calculation archives retain full engineering data for reproducibility and are not protected by the presentation mode.

**Not intellectual-property security.** A browser-delivered app distributes its calculation implementation and full internal state to the client. To protect proprietary equations against a motivated recipient would require a separate access-controlled server-side architecture and private code distribution.

## Verification

Use the actual Settings control rather than programmatically changing storage. Check the default, all three modes, reload, copy/select in full review, printed reports, HTML/CSV/JSON presentation exports, no watermark and exact numerical parity. Existing engineering benchmark scripts that need full trace evidence explicitly opt into Engineering review; their numerical assertions and acceptance thresholds are unchanged.
