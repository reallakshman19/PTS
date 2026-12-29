# CII14 reviewed source exchange and physical repair

This change is confined to 3D Iso Draw. It does not change 3D_Converters or
numerical engine/defaults. Imported CII14 geometry-review-only sources now
remain on an explicit production solver HOLD, including after reopening.
The original immutable UXML contains the original CII source envelope;
native fixed-width restraint, bend and rigid ownership is verified before
source-specific review. Missing data is not silently converted into an
active support or an engineering result.

## Topology Audit interaction

- **Repair imported elbows** initially refuses a source-only protected corner.
  The user may explicitly enable verified native far-tangent relocation.
  Original source bend pointer, radius, incoming/far carrier, diagnostic
  and restraint owner must all agree. Reuse the original station identity
  at its declared far tangent; never merge a protected node. The preview
  shows old/new position, source and proposed radius, and reused tangent.
- **Preview native rigid weights**: exact native record pointers and original
  nonnegative body weight N; corroborate the rounded converter declaration,
  rigid/flange/valve-axis owner and endpoints. Explicit acceptance changes
  only the reviewed physical rigid type and dry body mass, not fluids,
  insulation, COG or support law. A group with a discrepancy can be narrowed
  only by explicitly previewing eligible selected owners.
- **Preview exact source elbow ports**: reconstruct the physical radius and
  exact 90-degree arc from the original source tangent ports. Review the
  coordinate difference inside the bounded 0.002 mm display-rounding
  envelope rather than relaxing the native radius. Missing elbows,
  materially shortened legs, protected/ambiguous stations and unrelated
  working changes are refused. Each operation is undoable.

## Versioned reviewed project

Source CII14 reviews export as `uxml-topology-v1-cii14-review`, extending
the existing ISO project UXML transport (separate from ordinary piping-adapter
exchange). The version is explicit so an unmodified peer cannot silently
treat the review archive as a qualified ordinary project. It contains the
original immutable source UXML / CII envelope, working physical nodes and
members, original graph identity, source topology baseline and review
receipts. Reopening verifies original source graph custody and the UI
verifies the original embedded CII SHA contract. Production calculation
remains blocked; an external standard export is refused instead of dropping
source or review evidence. An unmodified source converter is not involved.

Tests exercise source fixture envelope integrity, default refusal,
protected far tangent, exact native dry body weight, coordinate/radius
review, stale edits, Undo/Redo, archived source tamper and source/solver
HOLD. The WT01 legacy test was corrected to require the exact A106-B
material physically present in the unchanged fixture, not its old generic
Carbon Steel expectation; all subsequent solver and round-trip assertions
are retained. Original owner models remain private.
