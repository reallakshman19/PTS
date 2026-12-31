export function normalizeQuery(input) {
  return String(input ?? '')
    .toUpperCase()
    .replace(/[“”″]/g, '"')
    .replace(/#/g, '# ')
    .replace(/\bB\s*\/\s*W\b/g, 'BW')
    .replace(/\bS\s*\/\s*W\b/g, 'SW')
    .replace(/(\d+)\s*[-\s]\s*(\d+\/\d+)/g, (whole,n,f,offset,text)=> /(?:\bDN|\bCLASS|\bCL|\bSCH|\bSCHEDULE)\s*$/.test(text.slice(0,offset))?whole:n+'+'+f)
    .replace(/(^|[^+\d])(\d+\/\d+)/g, '$10+$2')
    .replace(/\s*[×xX]\s*(?=\d)/g, 'x')
    .replace(/(?<![0-9])\//g, ' ')
    .replace(/(?<![0-9])-(?![0-9])/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenizeQuery(input) {
  return normalizeQuery(input).split(' ').filter(Boolean);
}
