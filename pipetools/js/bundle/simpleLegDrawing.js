// Recipient-only canvas presentation layer. No changes to physical members,
// solver inputs, signed axes, or the legacy SPL2 engine.
const cos=Math.cos(Math.PI/6),sin=Math.sin(Math.PI/6);
const projected=([x,y,z])=>[(x-z)*cos,(x+z)*sin-y];
const point=n=>[n.x,n.y,n.z];
const distance=(p,a,b)=>{const x=b[0]-a[0],y=b[1]-a[1],d=x*x+y*y,t=d?Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*y)/d)):0;return Math.hypot(p[0]-a[0]-t*x,p[1]-a[1]-t*y);};
const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
export function simpleLegDrawing(SimplifiedCanvas){
 return class extends SimplifiedCanvas{
  configureLegs(descriptors,active){
   this.legDescriptors=new Map(descriptors.map(leg=>[String(leg.id),leg]));
   this.activeLeg=String(active);
   if(this.legSelectionBound)return;
   this.legSelectionBound=true;
   const signal=this.eventController.signal;
   this.canvas.addEventListener('pointerdown',event=>{
    this.pickStart={id:event.pointerId,x:event.clientX,y:event.clientY};
   },{signal});
   this.canvas.addEventListener('pointerup',event=>{
    const start=this.pickStart;this.pickStart=null;
    if(!start||start.id!==event.pointerId||Math.hypot(event.clientX-start.x,event.clientY-start.y)>6)return;
    const rect=this.canvas.getBoundingClientRect(),p=[(event.clientX-rect.left)*this.canvas.width/rect.width,(event.clientY-rect.top)*this.canvas.height/rect.height];
    const candidates=new Map();
    for(const {id,points} of this.legPickPaths??[]){
     const world=points.map(([x,y])=>[x*this.transform.scale+this.transform.x,y*this.transform.scale+this.transform.y]);
     const d=Math.min(...world.slice(1).map((b,i)=>distance(p,world[i],b)));
     candidates.set(id,Math.min(candidates.get(id)??Infinity,d));
    }
    const ranked=[...candidates].sort((a,b)=>a[1]-b[1]);
    if(!ranked.length||ranked[0][1]>12)return;
    if(ranked[1]&&ranked[1][1]-ranked[0][1]<2){
     this.canvas.dispatchEvent(new CustomEvent('simple-leg-ambiguous'));return;
    }
    this.canvas.dispatchEvent(new CustomEvent('simple-leg-pick',{detail:{id:ranked[0][0]}}));
   },{signal});
  }
  drawScene(){
   this.legPickPaths=[];delete this.canvas.dataset.simpleLegPickPoints;
   if(this.geometry?.segments?.length)return this.drawPhysical();
   super.drawScene();
  }
  drawPhysical(){
   const g=this.geometry,byId=new Map(g.nodes.map(n=>[n.id,n])),polylines=[];
   for(const s of g.segments){
    const a=point(byId.get(s.startNodeId)),b=point(byId.get(s.endNodeId)),arc=s.meta?.arc,points=[a];
    if(arc){const c=arc.centerMm,u=a.map((x,i)=>x-c[i]),n=arc.normal,w=[n[1]*u[2]-n[2]*u[1],n[2]*u[0]-n[0]*u[2],n[0]*u[1]-n[1]*u[0]];for(let i=1;i<=16;i++){const t=arc.sweepRad*i/16;points.push(c.map((x,j)=>x+u[j]*Math.cos(t)+w[j]*Math.sin(t)));}}
    else points.push(b);
    const raw=String(s.id),id=this.legDescriptors?.has(raw)?raw:raw.replace(/:ELBOW$/,'');
    polylines.push({id,type:s.type,arc:!!arc,points:points.map(projected)});
   }
   const all=polylines.flatMap(p=>p.points),xs=all.map(p=>p[0]),ys=all.map(p=>p[1]),lo=[Math.min(...xs),Math.min(...ys)],hi=[Math.max(...xs),Math.max(...ys)];
   const W=this.canvas.width,H=this.canvas.height,k=Math.min(Math.max(1,W-112)/Math.max(1,hi[0]-lo[0]),Math.max(1,H-80)/Math.max(1,hi[1]-lo[1]));
   const fit=p=>[W/2+(p[0]-(lo[0]+hi[0])/2)*k,H/2+(p[1]-(lo[1]+hi[1])/2)*k];
   this.legPickPaths=polylines.map(p=>({...p,points:p.points.map(fit)}));
   const labels=[];
   for(const path of this.legPickPaths){
    const descriptor=this.legDescriptors?.get(path.id),active=path.id===this.activeLeg,color=active?this.colors.highlight:path.type==='REDUCER'?'#d97706':this.colors.pipe;
    for(let i=1;i<path.points.length;i++)this.drawLine(...path.points[i-1],...path.points[i],color,active?6:3);
    if(descriptor&&!path.arc){const a=path.points[0],b=path.points.at(-1),p=mid(a,b),dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy)||1;
     labels.push({id:path.id,active,descriptor,p,n:[-dy/d,dx/d]});}
   }
   const boxes=[],scale=this.transform.scale,picks={};
   for(const n of g.nodes){const [x,y]=fit(projected(point(n))),fixed=n.restraint!=='FREE'||Object.keys(n.meta?.movement??{}).length;this.drawCircle(x,y,fixed?5:2,fixed?'#ef4444':this.colors.pipe,true);
    if(fixed||n.meta?.massKg){const text=n.id+(n.meta?.massKg?' +'+n.meta.massKg+' kg':'');this.drawText(text,x,y-12/scale,null,this.colors.text,12);boxes.push({x,y:y-12/scale,w:(text.length*7.5+10)/scale,h:19/scale});}}
   // Place active label first and keep all labels that physically fit; tabs
   // remain authoritative for overlapping/crowded legs.
   for(const l of labels.sort((a,b)=>Number(b.active)-Number(a.active))){
    const text=l.descriptor.tag+' '+l.descriptor.axis+(l.active?' · '+l.descriptor.len+' '+l.descriptor.unit:'');
    const w=(text.length*7.5+10)/scale,h=19/scale;
    const offset=(Math.abs(l.n[0])*w+Math.abs(l.n[1])*h)/2+9/scale;
    const candidates=[0,15,30].flatMap(extra=>[1,-1].map(sign=>[l.p[0]+l.n[0]*sign*(offset+extra/scale),l.p[1]+l.n[1]*sign*(offset+extra/scale)]));
    const pos=candidates.find(([x,y])=>x>w/2&&x<W-w/2&&y>h/2&&y<H-h/2&&!boxes.some(b=>Math.abs(x-b.x)<(w+b.w)/2&&Math.abs(y-b.y)<(h+b.h)/2));
    if(pos||l.active){const [x,y]=pos??candidates[0];boxes.push({x,y,w,h});this.drawLine(...l.p,x,y,l.active?this.colors.highlight:this.colors.dim,1);this.drawText(text,x,y,null,l.active?this.colors.highlight:this.colors.text,12);}
    picks[l.id]=[l.p[0]*scale+this.transform.x,l.p[1]*scale+this.transform.y];
   }
   this.canvas.dataset.simpleLegPickPoints=JSON.stringify(picks);
   this.canvas.dataset.simpleActiveLeg=this.activeLeg;
   this.drawAxes('3D',50,H-30);
  }
 };
}
