// Search only explicit material identities, never infer a grade from dimensions or family.
const FAMILY_PATTERNS = [
  ['SDSS', /\b(?:SUPER\s+DUPLEX(?:\s+STAINLESS(?:\s+STEEL)?)?|SDSS)\b/g],
  ['DSS', /\b(?:DUPLEX(?:\s+STAINLESS(?:\s+STEEL)?)?|DSS)\b/g],
  ['SS', /\b(?:STAINLESS(?:\s+STEEL)?|SS)\b/g],
  ['CS', /\b(?:CARBON\s+STEEL|CS)\b/g],
];

export function consumeMaterialQuery(consume,set) {
  // Explicit supported specification syntax. Unknown grades still filter to
  // zero exact records. Unsupported specs (e.g. A106) remain unresolved.
  consume(/\b(?:ASTM\s+)?(A312)\s+TP\s*(\d{3}[A-Z]?)\b/g,(_,spec,grade)=>set('materialGrade',spec+' TP'+grade));
  consume(/\b(?:ASTM\s+)?(A790)\s+(?:UNS\s+)?S\s*(\d{5})\b/g,(_,spec,grade)=>set('materialGrade',spec+' S'+grade));
  // Grade-only requests match the exact grade token, not the prefix and
  // not an assumed ASTM specification.
  consume(/\bTP\s*(\d{3}[A-Z]?)\b/g,(_,grade)=>set('materialGrade','TP'+grade));
  consume(/\b(?:UNS\s+)?S\s*(\d{5})\b/g,(_,grade)=>set('materialGrade','S'+grade));
  for (const [family,re] of FAMILY_PATTERNS) consume(re,()=>set('materialFamily',family));
}

export function canonicalMaterialGrade(value) {
  return String(value??'').trim().toUpperCase().replace(/^ASTM\s+/,'')
    .replace(/\b(TP|S)\s+(?=\d)/g,'$1').replace(/\s+/g,' ');
}

export function matchesMaterialGrade(row,requested) {
  const exact=canonicalMaterialGrade(row.materialGrade||row.material);
  const key=canonicalMaterialGrade(requested);
  if (!exact||!key) return false;
  if (/^(?:TP\d{3}[A-Z]?|S\d{5})$/.test(key)) return exact.split(' ').at(-1)===key;
  return exact===key;
}
