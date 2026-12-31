import { createSearchChips } from './chips.js';
import { parseEngineeringSearch } from './parser.js';
import { rowMatchesFilters, scoreRow } from './score.js';
import { buildDynamicSearchFacets } from './searchFacets.js';
import { TEE_TYPES } from './teeQuery.js';

export function applySearchToRows(query, rows, options = {}) {
  const parsed = parseEngineeringSearch(query);
  // Distinguish incompatible source grade/family from merely absent geometry.
  // Only the actual catalogue identities establish the grade's source family.
  if(parsed.filters.materialGrade&&parsed.filters.materialFamily&&!parsed.conflicting){
    const gradeRows=rows.filter(row=>rowMatchesFilters(row,{materialGrade:parsed.filters.materialGrade}));
    if(gradeRows.length&&gradeRows.every(row=>!rowMatchesFilters(row,{materialFamily:parsed.filters.materialFamily}))){
      parsed.conflicting=true;
      parsed.reviewConflict=false;
      parsed.warnings.push('Requested material grade is not recorded in the selected material family.');
    }
  }
  // Compare nominal designations against actual source identities, not OD or
  // the arithmetic 25.4 conversion. DN is the run/inlet designation on pairs.
  const f=parsed.filters;
  if(f.dn!=null&&f.nps!=null){
    const scope=Object.fromEntries(Object.entries(f).filter(([key])=>['component','fittingType','flangeType','valveType','reducerType','oletType','gasketType','standard'].includes(key)));
    const run=String(f.nps).split('x')[0];
    const dnValues=[...new Set(rows.filter(r=>r.dn!=null&&Number(r.dn)>0&&rowMatchesFilters(r,{...scope,nps:run})).map(r=>Number(r.dn)))].sort((a,b)=>a-b);
    if(dnValues.length&&!dnValues.includes(Number(f.dn))){
      parsed.nominalConflict={dn:f.dn,nps:f.nps,sourceDn:dnValues};
      parsed.conflicting=true;parsed.reviewConflict=false;
      parsed.warnings.push('Conflicting nominal sizes: NPS '+run.replace(/^0\+/,'').replaceAll('+',' ')+' corresponds to DN '+dnValues.join(' / DN ')+' in the matching catalogue, not DN '+f.dn+'. On paired fittings DN refers to the run/inlet. Correct either designation.');
    }
  }
  const hasFilters = Object.keys(parsed.filters).length > 0;
  const meaningful = hasFilters || Boolean(parsed.ambiguousComponents?.length) || !parsed.normalized;
  let strictRows = !parsed.unsupportedFamily && meaningful && (!parsed.conflicting || parsed.reviewConflict) ? rows.filter((row) => rowMatchesFilters(row, parsed.filters)) : [];
  if (parsed.ambiguousComponents?.length) {
    strictRows = strictRows.filter((row) => {
      const comp = String(row.componentType ?? row.component ?? '').toUpperCase();
      return comp === 'FLANGE' || (comp === 'VALVE' && String(row.endType ?? '').toUpperCase() === 'FLANGED');
    });
  }
  // A multi-row tee search is a browse operation, not a chosen part.
  if(!parsed.conflicting&&!parsed.unmatched.length&&!parsed.warnings.length&&TEE_TYPES.has(f.fittingType)&&strictRows.length>1){
    parsed.selectionRequired=true;
    parsed.selectionHint='Choose the equal or reducing tee, then the run × branch and schedule. No fitting is preselected.';
  }
  const strict = strictRows
    .map((row) => ({ row, score: scoreRow(row, parsed.filters), matchType: parsed.conflicting ? 'conflicting-query' : parsed.unmatched.length || parsed.warnings.length ? 'partial-query' : parsed.selectionRequired?'selection-required':'structured' }))
    .sort((a, b) => b.score - a.score || String(a.row.id).localeCompare(String(b.row.id)));

  const allowFuzzy = !parsed.unsupportedFamily && !meaningful && options.allowFuzzy === true && !options.disableFallback;
  const results = strict.length || !allowFuzzy ? strict : fuzzyFallback(query, rows);
  const matchedRows = results.map((item) => item.row);
  const facets = buildDynamicSearchFacets(matchedRows, parsed.filters, options);
  return { parsed, chips: createSearchChips(parsed), facets, results, rows: matchedRows };
}

function fuzzyFallback(query, rows) {
  const needles = String(query ?? '').toUpperCase().split(/\s+/).filter(Boolean);
  if (!needles.length) return [];
  return rows
    .map((row) => ({ row, score: textScore(row, needles), matchType: 'fuzzy' }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 50);
}

function textScore(row, needles) {
  const haystack = [
    row.id, row.componentType, row.subtype, row.valveType, row.flangeType, row.fittingType,
    row.reducerType, row.oletType, row.supportKind, row.endType, row.facing,
    row.classRating, row.nps, row.largeNps, row.smallNps, row.dn, row.schedule,
  ].join(' ').toUpperCase();
  return needles.reduce((score, token) => score + (haystack.includes(token) ? 10 : 0), 0);
}

export { createSearchChips, parseEngineeringSearch };

// Review candidates remain selectable/exportable but never silently qualify as a handoff.
export function searchHandoffIssue(search) {
  return ['conflicting-query','partial-query','fuzzy','selection-required'].includes(search?.matchType)
    ? 'Resolve the search or clear it and select a catalog record before transferring.' : null;
}
