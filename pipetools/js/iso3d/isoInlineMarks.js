import {isoFlangeMatingFace} from '../../../src/iso3d/isoFlangeFace.js';
const ink = 'var(--iso-symbol-ink, #f1f5f9)';
const bg = 'var(--canvas-bg)';
const f = n => n.toFixed(1);

function valveMark(subtype, half, h, color, ends) {
  const shape = subtype.includes('CHECK') ? 'check'
    : subtype.includes('BUTTERFLY') ? 'butterfly'
    : subtype.includes('BALL') ? 'ball'
    : subtype.includes('GLOBE') ? 'globe'
    : subtype.includes('CONTROL') ? 'control'
    : /RELIEF|SAFETY|PSV/.test(subtype) ? 'relief'
    : subtype.includes('PLUG') ? 'plug'
    : subtype.includes('GATE') ? 'gate' : 'generic';
  const neck = Math.min(5, half * .45);
  const bow = `<path d="M${-half} ${-h}L${-neck} -2h${2*neck}L${half} ${-h}V${h}L${neck} 2h${-2*neck}L${-half} ${h}Z" fill="${bg}"/>`;
  const enclosed = `<path d="M${-half} ${-h*.65}L${-neck} ${-h}H${neck}L${half} ${-h*.65}V${h*.65}L${neck} ${h}H${-neck}L${-half} ${h*.65}Z" fill="${bg}"/>`;
  const body = {
    check: `<path d="M${-half} ${-h}L${half - 2} 0 ${-half} ${h}Z M${half} ${-h}v${h*2}" fill="${bg}"/>`,
    butterfly: `${enclosed}<circle r="${h*.7}" fill="${bg}"/><path d="m${-h / 2} ${h / 2} ${h} ${-h}"/>`,
    ball: `${enclosed}<circle r="${h * .53}" fill="${bg}"/><path d="M${-h * .32} 0h${h * .64}"/>`,
    globe: `${enclosed}<circle r="${h * .5}" fill="${bg}"/><circle r="1.55" fill="${color}" stroke="none"/>`,
    control: enclosed,
    plug: `${enclosed}<path d="m0 ${-h*.7} ${h*.6} ${h*.7} ${-h*.6} ${h*.7} ${-h*.6} ${-h*.7}Z" fill="${bg}"/>`,
    relief: enclosed,
    generic: `<rect x="${-half}" y="${-h}" width="${2*half}" height="${2*h}" rx="2" fill="${bg}" stroke-dasharray="3 2"/><text y="3" text-anchor="middle" fill="${color}" stroke="none" font-size="9">?</text><title>Valve subtype unspecified or unsupported</title>`,
    gate: bow,
  }[shape];
  const stem = shape==='generic'||shape==='check' ? '' : shape==='relief'? `<path d="M0 ${-h}v-4l-3-2 6-2-6-2 6-2-3-2v-2m-5 0h10"/>` : `<path d="M0 ${shape==='gate'?-2:-h}V${-h-6}${shape === 'control' ? 'm-5 0a5 4 0 0 1 10 0Z' : 'm-4 0h8'}" fill="${bg}"/>`;
  return `<g data-iso-valve-symbol="${shape}">${body}${ends}${stem}</g>`;
}

/** Keep the operator and body legible above the heavy route stroke at every zoom. */
export function isoInlineMarkSvg(seg, a, b, pipeWidth, color, projectedUp = [0,-1], outline = ink, sourceGraphic=null) {
  const type = String(seg.type ?? 'PIPE').toUpperCase();
  const subtype = String(seg.meta?.subtype ?? seg.meta?.component?.subtype ?? sourceGraphic?.subtype ?? '').toUpperCase();
  const terminal = String(seg.meta?.terminalKind ?? '').toUpperCase();
  const kind = terminal === 'CAP' ? 'cap' : type.toLowerCase();
  if (!['valve', 'flange', 'gasket', 'reducer', 'cap', 'elbow', 'olet', 'rigid'].includes(kind)) return '';
  const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx) * 180 / Math.PI;
  const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
  const standalone = ['valve','flange','rigid'].includes(kind);
  const half = standalone ? Math.max(7, length / 2 - 1.5) : Math.max(7, Math.min(15, length * .27));
  const h = Math.max(6, Math.min(9, pipeWidth * .48 + 2));
  const plate = (at, width = 3) => `<rect x="${at - width / 2}" y="${-h}" width="${width}" height="${h * 2}" rx=".75" fill="${bg}"/>`;
  let body, data = '';
  if (kind === 'valve') {
    const connection = String(seg.meta?.endType ?? seg.meta?.component?.endType ?? sourceGraphic?.endType ?? '').toUpperCase();
    const flanged = /FLANG|^(RF|FF|RTJ|FLG)$/.test(connection) || /FLANG/.test(subtype);
    body = valveMark(subtype,half,h,color,flanged ? plate(-half)+plate(half) : '');
    if(sourceGraphic?.endType&&connection===String(sourceGraphic.endType).toUpperCase())data=` data-iso-valve-end-source="${flanged?'flanged':'other'}"`;
  }
  if (kind === 'flange') {
    const blind = subtype.includes('BLIND') || terminal.includes('BLIND');
    const pair=/PAIR|DOUBLE[_ -]?FLANGE/.test(subtype),wn=/^(WN|WELD[_ -]?NECK)$/.test(subtype);
    const faceAt=sourceGraphic?.flangeFace??(seg.meta?.flangeMatingBasis==='valveFace'?isoFlangeMatingFace(seg)?.face:null)??null;
    data = ` data-iso-flange-symbol="${blind ? 'blind' : pair?'paired':wn?'single-wn':'single'}"${!blind&&!pair?` data-iso-flange-face="${faceAt??'unset'}"`:''}`;
    const face = Math.min(5,half*.32), gap = Math.min(2,half*.16), throat = h*.4;
    const hub = `<path d="M${-half} ${-throat}L${-gap-face} ${-h}H${-gap}V${h}H${-gap-face}L${-half} ${throat}Z" fill="${bg}"/>
      <path d="M${-gap-face} ${-h}V${h}"/>`;
    const singleEnd=`<path d="M${-half} ${-throat}L${half-face} ${-h}H${half}V${h}H${half-face}L${-half} ${throat}Z" fill="${bg}"/><path d="M${half-face} ${-h}V${h}"/>`;
    body = blind ? singleEnd : pair ? `${hub}<g transform="scale(-1 1)">${hub}</g>`
      : faceAt && wn ? (faceAt==='start'?`<g transform="scale(-1 1)">${singleEnd}</g>`:singleEnd)
      : `${plate(faceAt==='start'?-half:faceAt==='end'?half:0,face)}<title>${faceAt?'Single flange, verified mating face':'Single flange, mating face unspecified'}</title>`;
  }
  if (kind === 'rigid') body = '<path d="M'+(-half)+' '+(-h)+'H'+half+'V'+h+'H'+(-half)+'Z M'+(-half)+' '+h+'L'+half+' '+(-h)+'" fill="'+bg+'"/>';
  if (kind === 'gasket') body = `<path d="M0 ${-h}v${h * 2}" stroke-dasharray="2 2"/>`;
  if (kind === 'cap') body = `<path d="M${-half} ${-h}H1a${h} ${h} 0 0 1 0 ${h * 2}H${-half}" fill="${bg}"/><path d="M${-half} ${-h}v${h * 2}"/>`;
  if (kind === 'elbow') body = `<path d="M${-half - 2} 0H${half + 2}" stroke="${color}"/><path d="M${-half} ${-h/2}v${h}m${half * 2} ${-h}v${h}"/>`;
  if (kind === 'olet') body = `<path d="M${-half} ${h}h${2 * half}L5 ${-h}H-5Z" fill="${bg}"/><path d="M-5 0h10" stroke="${color}"/>`;
  if (kind === 'reducer') {
    const inlet=Number(seg.diameter),outlet=Number(seg.meta?.outletOdMm),known=inlet>0&&outlet>0&&Number.isFinite(inlet)&&Number.isFinite(outlet);
    const eccentric = subtype.includes('ECCENTRIC'),concentric=subtype.includes('CONCENTRIC')&&!eccentric;
    const flat = ['top','bottom'].includes(seg.meta?.eccentricFlatSide)?seg.meta.eccentricFlatSide:null;
    const upSide = Math.sign(-dy*projectedUp[0]+dx*projectedUp[1]) || -1;
    data = ` data-iso-reducer-symbol="${eccentric ? 'eccentric' : concentric?'concentric':'unset'}"${eccentric?` data-iso-flat-side="${flat??'unset'}"`:''} data-iso-reducer-basis="${known?'declared':'unset'}"`;
    const ah=known?Math.max(2.5,h*inlet/Math.max(inlet,outlet)):h,bh=known?Math.max(2.5,h*outlet/Math.max(inlet,outlet)):h;
    const offset = eccentric&&flat ? (ah-bh)*upSide*(flat==='top'?1:-1) : 0;
    body = `<path d="M${-half} ${-ah}L${half} ${offset-bh}V${offset+bh}L${-half} ${ah}Z" fill="${bg}" ${!known||!eccentric&&!concentric||eccentric&&!flat?'stroke-dasharray="3 2"':''}/>
      <path d="M${-half + 2} 0L${half - 2} ${offset}" stroke="${color}" stroke-width="1.3" stroke-dasharray="4 2"/>${!known||!eccentric&&!concentric||eccentric&&!flat?'<title>Reducer schematic: subtype, outlet OD or orientation unset</title>':''}`;
  }
  return `<g class="iso-cad-${kind}"${data} transform="translate(${f(x)} ${f(y)}) rotate(${f(angle)})" fill="none" stroke="${outline}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <rect x="${-half - 2}" y="${-h - 1}" width="${2 * half + 4}" height="${2 * h + 2}" fill="${standalone?'transparent':bg}" stroke="none"/>
    ${body}
  </g>`;
}
