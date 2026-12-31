// An explanatory schematic of the actual screening idealization, not a CAD or deformed model.
const support = (x,y,side) => `<g class="model-support"><path d="M${x},${y-20}v40 M${x},${y-15}l${side*10},-9 M${x},${y-5}l${side*10},-9 M${x},${y+5}l${side*10},-9 M${x},${y+15}l${side*10},-9"/></g>`;
const arrow = (x,y,dy) => `<path class="model-load" d="M${x},${y}v${dy} m-5,${-Math.sign(dy)*8}l5,${Math.sign(dy)*8} 5,${-Math.sign(dy)*8}"/>`;
const point = (x,y) => `<circle cx="${x}" cy="${y}" r="4" fill="currentColor"/>`;
const value = (v,f,u) => Number.isFinite(v) ? `${Number((v*f).toPrecision(5))} ${u}` : 'Not supplied';

export function screeningSchematic(scr,units,mode,knownMode) {
  const beam=mode==='CANTILEVER_END_LOAD'||mode==='SIMPLE_SPAN_DISTRIBUTED';
  const L=value(scr.legB_ft,units==='SI'?.3048:1,units==='SI'?'m':'ft');
  const A=value(scr.legA_ft,units==='SI'?.3048:1,units==='SI'?'m':'ft');
  const canDraw=knownMode && scr.legB_ft>0 && (beam||scr.legA_ft>0);
  let content='', description='';
  if(!canDraw) { description='Geometry unavailable: enter positive leg or span lengths.'; content='<text x="160" y="85" text-anchor="middle">Geometry unavailable</text><text x="160" y="106" text-anchor="middle">Enter positive lengths</text>'; }
  else if(beam) {
    const cant=mode==='CANTILEVER_END_LOAD';
    const q=cant?scr.load_lbf:scr.w_lbf_ft, dy=q<0?-28:28, y=q<0?122:66;
    const load=value(q,units==='SI'?(cant?4.4482216152605:4.4482216152605/.3048):1,units==='SI'?(cant?'N':'N/m'):(cant?'lbf':'lbf/ft'));
    const pin=(x,roller=false)=>`<path class="model-support" d="M${x},94l-10,17h20z M${x-13},${roller?123:119}h26"/>${roller?`<circle class="model-support" cx="${x-6}" cy="117" r="3"/><circle class="model-support" cx="${x+6}" cy="117" r="3"/>`: ''}`;
    description=(cant?'Fixed–free cantilever; end point load':'Simply supported beam; uniform distributed load')+' · span '+L+' · '+load;
    content=`<path class="model-line" d="M42,94H278"/>${cant?support(42,94,-1):pin(42)+pin(278,true)}${Number.isFinite(q)?(cant?arrow(278,y,dy):[62,102,142,182,222,262].map(x=>arrow(x,y,dy)).join('')):''}<text x="160" y="42" text-anchor="middle">${cant?'End point load P':'Uniform load w'} = ${load}</text><text x="160" y="155" text-anchor="middle">Span L = ${L}</text><text x="42" y="181" text-anchor="start">${cant?'Fixed':'Pin'}</text><text x="278" y="181" text-anchor="end">${cant?'Free':'Roller (ideal)'}</text>`;
  } else {
    const z=mode==='Z_SHAPE', free=scr.restraintPolicy==='FREE_EXPANSION', endX=z?272:166;
    description=mode.replace('_',' ')+' thermal centerline; '+(free?'free expansion (numerical datum at start)':'both ends anchored')+'; A '+A+', B '+L;
    content=`<path class="model-line" d="M40,139H166V66${z?'H272':''}"/>${free?point(40,139)+point(endX,66):support(40,139,-1)+support(endX,66,1)}<text x="101" y="159" text-anchor="middle">A = ${A}</text><text x="150" y="105" text-anchor="end">B = ${L}</text>${z?`<text x="219" y="48" text-anchor="middle">A = ${A}</text>`:''}<text x="160" y="185" text-anchor="middle">${free?'Free expansion · start datum only':'Both ends anchored'}</text>`;
  }
  return `<section class="bundle-canvas-wrap" id="solver-drawing" tabindex="-1"><div class="bundle-canvas-bar"><h3>Screening idealization</h3><span>Schematic · not to scale</span></div><svg class="screening-schematic" viewBox="0 0 320 200" role="img" aria-label="${description.replace(/[&"<>]/g,c=>({'&':'&amp;','"':'&quot;','<':'&lt;','>':'&gt;'}[c]))}">${content}</svg></section>`;
}
