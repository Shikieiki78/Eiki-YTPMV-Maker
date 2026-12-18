/* Exact shape containment with static material rotation and independent animated transforms.
   Tests source-image extent, not decoded pixel colors or alpha. */
(function(root){
  'use strict';
  const F=typeof module==='object'?require('./frames.js'):root.ProjectFrames;
  const G=typeof module==='object'?require('./geometry.js'):root.MaterialGeometry;
  function transformBounds(b,p,e){
    const x1=p[0]+(b.x-p[0])*e.scale*e.mirror+(e.translateX||0),x2=p[0]+(b.x+b.w-p[0])*e.scale*e.mirror+(e.translateX||0);
    const y1=p[1]+(b.y-p[1])*e.scale+(e.translateY||0),y2=p[1]+(b.y+b.h-p[1])*e.scale+(e.translateY||0);
    return {x:Math.min(x1,x2),y:Math.min(y1,y2),w:Math.abs(x2-x1),h:Math.abs(y2-y1)};
  }
  function prepare(s,W,H,fps=60){const crop=G.rect(s.geometry,W,H);return {s,W,H,fps,crop,basis:s.compound_frame?root.CompoundFrame.basis(s,W,H):s.geometry,booleanCache:{},vertices:s.geometry.frame.mode!=='auto'&&G.isPolystar(s.geometry.frame)?s.geometry.frame.round_corners_px>0?G.polygonSegments(s.geometry.frame):G.polygonVertices(s.geometry.frame):null,empty:crop.w===0||crop.h===0};}
  // Support of the exact mask, including round corners, in an arbitrary direction.
  function support(g,crop,dx,dy,vertices){const f=g.frame,cx=crop.x+crop.w/2,cy=crop.y+crop.h/2;
    if(f.mode!=='auto'&&G.isPolystar(f)){if(f.round_corners_px>0)return dx*cx+dy*cy+G.curveSupport(vertices,dx,dy);let best=-Infinity;for(const p of vertices)best=Math.max(best,p[0]*dx+p[1]*dy);return dx*cx+dy*cy+best;}
    if(f.mode!=='auto'&&f.shape==='ellipse')return dx*cx+dy*cy+Math.hypot(dx*crop.w/2,dy*crop.h/2);
    const r=crop.radius;return dx*cx+dy*cy+Math.abs(dx)*(crop.w/2-r)+Math.abs(dy)*(crop.h/2-r)+r*Math.hypot(dx,dy);
  }
  function at(context,frame,index){const {s,W,H,crop,vertices,empty,fps}=context,g=s.geometry;
    const materialState=F.sample(s,frame,index,fps),maskState=F.sample(F.frameMotion(s),frame,index,fps),material=G.materialMatrix(context.basis,W,H,materialState),mask=G.frameMatrix(context.basis,W,H,maskState);
    if(s.compound_frame){
      const outline=root.CompoundFrame.merge(s,W,H,frame,index,fps,false,context.booleanCache);
      if(!outline || maskState.scaleX===0 || maskState.scaleY===0)return {outside:false,empty:true,excess:0,material,mask};
      const singular=!materialState.scaleX || !materialState.scaleY || g.transform.scale===0;
      const transform=singular?mask:G.multiply(G.inverse(material),mask);
      const bounds=root.CompoundFrame.transformedBounds(outline,transform);
      const sx=Math.hypot(material[0],material[1]),sy=Math.hypot(material[2],material[3]);
      const excess=singular?Math.max(bounds.width,bounds.height):Math.max(0,-bounds.left*sx,(bounds.right-W)*sx,-bounds.top*sy,(bounds.bottom-H)*sy);
      return {outside:singular||excess>1e-7*Math.max(1,W,H),empty:false,excess,material,mask};
    }
    if(empty||(maskState.scaleX===0||maskState.scaleY===0))return {outside:false,excess:0,material,mask};
    if((materialState.scaleX===0||materialState.scaleY===0)||g.transform?.scale===0){
      // A zero-area source cannot cover a positive-area mask. Keep reporting
      // finite world-pixel distances instead of inverting a singular matrix.
      const px=material[4],py=material[5],extreme=(dx,dy)=>dx*(mask[4]-px)+dy*(mask[5]-py)+support(g,crop,dx*mask[0]+dy*mask[1],dx*mask[2]+dy*mask[3],vertices);
      const excess=Math.max(0,extreme(1,0),extreme(-1,0),extreme(0,1),extreme(0,-1));return {outside:true,excess,material,mask};
    }
    const relative=G.multiply(G.inverse(material),mask);
    // Bring the mask into the untransformed source rectangle, then test its four edges.
    const extremum=(dx,dy)=>dx*relative[4]+dy*relative[5]+support(g,crop,dx*relative[0]+dy*relative[1],dx*relative[2]+dy*relative[3],vertices);
    const sx=Math.hypot(material[0],material[1]),sy=Math.hypot(material[2],material[3]);
    const excess=empty?0:Math.max(0,extremum(-1,0)*sx,(extremum(1,0)-W)*sx,extremum(0,-1)*sy,(extremum(0,1)-H)*sy);
    return {outside:excess>1e-7*Math.max(1,W,H),excess,material,mask};
  }
  // Only the active effects contribute duration; both note parities and idle count.
  function duration(s){return F.effectDuration(s);}
  const gcd=(a,b)=>b?gcd(b,a%b):a;
  function orientationPeriod(s){const a=s.rotation?.enabled?Math.abs(Math.round(s.rotation.angle_deg*100))%36000:0;return a?36000/gcd(a,36000):1;}
  function createScan(s,W,H,fps=60){
    const X=typeof module==='object'?require('./exchange.js'):root.ProjectExchange;if(X.incomplete(s))throw Error('未支持项无法完整检测出框');
    const context=prepare(s,W,H,fps);
    const layers=[s,...F.activeFrameLayers(s)];
    const end=Math.max(...layers.map(duration));
    const flipPeriod=layers.some(layer=>layer.flip.four_step_enabled)?4:2;
    const period=layers.reduce((n,layer)=>{const next=orientationPeriod(layer);return n*next/gcd(n,next);},flipPeriod);
    const total=1+period*(end+1);
    const result={outside:false,first:null,worst_px:0,checked:0,end_frame:end,total,orientation_period:period,empty:s.compound_frame?true:context.empty};let cursor=0;
    return {result,step(limit=256){
      const deadline=performance.now()+8;
      for(let count=0;cursor<total&&count<limit&&(count===0||performance.now()<deadline);cursor++,count++){
        const index=cursor===0?-1:Math.floor((cursor-1)/(end+1)),frame=cursor===0?null:(cursor-1)%(end+1),r=at(context,frame,index);
        if(s.compound_frame&&!r.empty)result.empty=false;
        if(r.outside){result.outside=true;result.first??={frame,index};result.worst_px=Math.max(result.worst_px,r.excess);}
        result.checked++;
      }
      return cursor===total;
    }};
  }
  const api={prepare,support,at,transformBounds,createScan};
  if(typeof module==='object')module.exports=api;else root.FrameCoverage=api;
})(typeof window==='object'?window:globalThis);
