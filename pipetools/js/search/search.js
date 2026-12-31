import { createSearchChips } from './chips.js';
import { parseEngineeringSearch } from './parser.js';
import { rowMatchesFilters, scoreRow } from './score.js';
import { buildDynamicSearchFacets } from './searchFacets.js';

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
  const hasFilters = Object.keys(parsed.filters).length > 0;
  const meaningful = hasFilters || Boolean(parsed.ambiguousComponents?.length) || !parsed.normalized;
  let strictRows = !parsed.unsupportedFamily && meaningful && (!parsed.conflicting || parsed.reviewConflict) ? rows.filter((row) => rowMatchesFilters(row, parsed.filters)) : [];
  if (parsed.ambiguousComponents?.length) {
    strictRows = strictRows.filter((row) => {
      const comp = String(row.componentType ?? row.component ?? '').toUpperCase();
      return comp === 'FLANGE' || (comp === 'VALVE' && String(row.endType ?? '').toUpperCase() === 'FLANGED');
    });
  }
  const strict = strictRows
    .map((row) => ({ row, score: scoreRow(row, parsed.filters), matchType: parsed.conflicting ? 'conflicting-query' : parsed.unmatched.length || parsed.warnings.length ? 'partial-query' : 'structured' }))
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
  return ['conflicting-query','partial-query','fuzzy'].includes(search?.matchType)
    ? 'Resolve the search or clear it and select a catalog record before transferring.' : null;
}
