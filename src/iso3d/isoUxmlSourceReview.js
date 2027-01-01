/** Preserve editable native-source state separately from the current geometry.
 * External exchange carries origin warnings as evidence, never as restraint authority. */
const NATIVE_VERSION='iso-source-state/v1', EXCHANGE_VERSION='iso-source-review/v1';
const fields=['sourceMap','sourceTopologyBaseline','importWarnings','exchangeRestraintIssues',
  'restraintDecisions','topologyTolerances','unresolvedSourceArchive'];
const PRIOR='Prior source import warning (not a current restraint finding): ';
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const strings=v=>Array.isArray(v)&&v.every(x=>typeof x==='string');
const uniq=xs=>[...new Set(xs)];
const messages=v=>strings(v)?v:[];
const original=w=>w.startsWith(PRIOR)?w.slice(PRIOR.length):w;

export function writeNativeSourceArchive(doc) {
  const state=Object.fromEntries(fields.filter(k=>doc[k]!==undefined).map(k=>[k,doc[k]]));
  return Object.keys(state).length?{version:NATIVE_VERSION,state}:undefined;
}

function validSourceMap(map) {
  return map==null || record(map)&&record(map.graph)&&
    ['header','units','adapter'].every(k=>record(map.graph[k]))&&
    ['sources','mappings','pipelines','components','anchors','ports','segments','supports','topologyHints','rayEvidence','lossContract','diagnostics'].every(k=>Array.isArray(map.graph[k]))&&
    Number.isFinite(map.scale)&&map.scale>0&&record(map.anchors)&&Array.isArray(map.nodes)&&Array.isArray(map.segments);
}

const validTopologyBaseline=b=>b==null||record(b)&&Array.isArray(b.nodes)&&Array.isArray(b.segments)&&record(b.anchors);

export function restoreNativeSourceArchive(archive,diagnostics=[],{parsedOwnership=false}={}) {
  // A freshly JSON-parsed archive has no aliases to the caller or current geometry.
  // Keep the defensive copy for all other callers; transfer the owned parsed state.
  const retain=value=>parsedOwnership?value:structuredClone(value);
  let state={};
  if(archive!==undefined) {
    const a=archive?.state;
    if(archive?.version===NATIVE_VERSION&&record(a)&&validSourceMap(a.sourceMap)&&validTopologyBaseline(a.sourceTopologyBaseline)&&
      ['importWarnings','exchangeRestraintIssues'].every(k=>a[k]===undefined||strings(a[k]))) {
      state=Object.fromEntries(fields.filter(k=>Object.hasOwn(a,k)).map(k=>[k,retain(a[k])]));
    } else {
      // Current geometry remains usable; never make an unknown archive into a live source mapping.
      state={unresolvedSourceArchive:retain(archive),
        importWarnings:['Native source archive schema or records unrecognized; retained as opaque evidence, not applied.']};
    }
  }
  const review=diagnostics.filter(d=>typeof d?.severity==='string'&&d.severity.toLowerCase()==='warning'&&
    ['SOURCE_MAPPING_REVIEW','UXML_CONTACT_UNSUPPORTED'].includes(d.code)&&typeof d.message==='string').map(d=>d.message);
  if(review.length)state.importWarnings=uniq([...messages(state.importWarnings),...review]);
  return state;
}

export function writeIsoSourceReview(doc,graph) {
  const previous=doc.sourceMap?.graph?.adapter?.pipeToolsSourceReview??graph.adapter?.pipeToolsSourceReview;
  // Do not overwrite an opaque, newer receipt from another writer.
  if(previous!==undefined&&(previous?.version!==EXCHANGE_VERSION||!strings(previous.warnings)))
    return {...graph,adapter:{...graph.adapter,pipeToolsSourceReview:previous}};
  const warnings=uniq([...messages(previous?.warnings),...messages(doc.importWarnings).map(original),
    ...messages(doc.exchangeRestraintIssues)]);
  if(!warnings.length)return graph;
  return {...graph,adapter:{...graph.adapter,pipeToolsSourceReview:{version:EXCHANGE_VERSION,warnings}}};
}

export function restoreIsoSourceReview(doc,graph) {
  const receipt=graph.adapter?.pipeToolsSourceReview;
  if(receipt===undefined)return doc;
  const current=messages(doc.importWarnings);
  if(receipt?.version!==EXCHANGE_VERSION||!strings(receipt.warnings)) {
    return {...doc,importWarnings:uniq([...current,'Source import warning receipt unrecognized; retained in source graph, not applied.'])};
  }
  // Only the parser determines current restraints and their active issues. Carry
  // prior-only messages for traceability without manufacturing a current defect.
  const historic=receipt.warnings.filter(w=>!current.includes(w)).map(w=>PRIOR+w);
  return {...doc,importWarnings:uniq([...current,...historic])};
}
