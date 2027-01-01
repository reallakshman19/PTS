/** Working-plane snapping, typed XYZ parsing, and direct coordinate routing. */

import { pushIsoHistory, inheritedSection } from './isoRouteModel.js';

const roundMm = (v) => Math.round(v * 1000) / 1000;
const cloneData = (v) => structuredClone(v);

/** Parse whitespace/comma/semicolon separated X Y Z coordinates in mm. */
export function parseTypedXYZ(text) {
  const parts = String(text ?? '').trim().split(/[\s,;]+/);
  if (parts.length !== 3 || parts.some((p) => p === '' || !Number.isFinite(Number(p)))) return null;
  return parts.map(Number);
}

/** Constrain a 3D point onto the active working plane (XY/XZ/YZ) or leave free in 3D. */
export function resolveWorkingPlanePoint(pos, { plane = '3D', elevationMm = 0, gridMm = 0 } = {}) {
  if (!Array.isArray(pos) || pos.length !== 3 || !pos.every(Number.isFinite)) return null;
  if (!Number.isFinite(elevationMm)) return null;
  const snap = (v) => (gridMm > 0 ? Math.round(v / gridMm) * gridMm : roundMm(v));
  const out = pos.map(snap);
  const p = String(plane ?? '3D').toUpperCase();
  if (p === 'XY') out[2] = roundMm(elevationMm);
  else if (p === 'XZ') out[1] = roundMm(elevationMm);
  else if (p === 'YZ') out[0] = roundMm(elevationMm);
  else if (p !== '3D') return null;
  return out;
}

/** Route a pipe leg directly from active/fromNodeId to an explicit 3D coordinate. */
export function extricateRouteToPoint(doc, targetPos, { fromNodeId = null, type = 'PIPE', plane = '3D', elevationMm = 0 } = {}) {
  const srcId = fromNodeId ?? doc.activeNodeId;
  const start = doc.nodes.find((n) => n.id === srcId);
  if (!start) throw Error(`Start node unavailable: ${srcId}`);
  const endPos = resolveWorkingPlanePoint(targetPos, { plane, elevationMm });
  if (!endPos) throw Error('Invalid XYZ coordinates or working plane.');
  const dist = Math.hypot(endPos[0] - start.x, endPos[1] - start.y, endPos[2] - start.z);
  if (!(dist > 1e-3)) throw Error('Zero-length coordinate route rejected.');

  const base = pushIsoHistory(doc);
  const endNode = { id: `N${doc.nextNodeSeq}`, x: endPos[0], y: endPos[1], z: endPos[2], meta: {} };
  const inherited = inheritedSection(doc, srcId);
  const seg = {
    id: `S${doc.nextSegSeq}`,
    startNodeId: srcId,
    endNodeId: endNode.id,
    type: String(type || 'PIPE').toUpperCase(),
    diameter: inherited.diameter,
    thickness: inherited.thickness,
    material: inherited.material,
    meta: inherited.meta,
  };
  return {
    ...base,
    nextNodeSeq: doc.nextNodeSeq + 1,
    nextSegSeq: doc.nextSegSeq + 1,
    nodes: [...base.nodes.map(cloneData), endNode],
    segments: [...base.segments.map(cloneData), seg],
    activeNodeId: endNode.id,
    selectedNodeId: null,
    selectedSegmentId: seg.id,
  };
}
