// Shared owner-input validation. Never coerce non-numeric objects or identity keys.
export function parseRackPosition(value) {
  if (value == null || (typeof value === 'string' && !value.trim())) return { value: null, valid: true };
  if (typeof value === 'number' || (typeof value === 'string' && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim()))) {
    const mm = Number(value);
    if (Number.isFinite(mm)) return { value: mm, valid: true };
  }
  return { value: null, valid: false };
}
const reservedId = id => /^FUTURE_\d+$/.test(id) || Object.hasOwn(Object.prototype, id);
const issue = (code, lineId, index, message) => ({severity:'ERROR',code,lineId,index,message});
export function rackLineInputDiagnostics(lines) {
  if (!Array.isArray(lines)) return [issue('RACK_LINES_INVALID',null,null,'Rack lines must be an array.')];
  const seen = new Set(), diagnostics = [];
  for (const [index, line] of lines.entries()) {
    const id = line?.id;
    if (!line || typeof line !== 'object' || Array.isArray(line) || typeof id !== 'string' || !id.trim() || id !== id.trim() || reservedId(id))
      diagnostics.push(issue('RACK_LINE_ID_INVALID',null,index,`Line row ${index+1}: an unambiguous, nonempty string ID is required.`));
    else if (seen.has(id)) diagnostics.push(issue('RACK_LINE_ID_DUPLICATE',id,index,`Line row ${index+1}: duplicate ID '${id}'.`));
    else seen.add(id);
    if (!parseRackPosition(line?.spacing_override).valid)
      diagnostics.push(issue('RACK_FIXED_POSITION_INVALID',typeof id==='string'?id:null,index,`Line row ${index+1}: transverse Y must be finite in mm or blank for automatic placement.`));
  }
  return diagnostics;
}
