/* Stable camera envelope only. Never changes the saved mask or source transform. */
(function(root){
  const G=typeof module==='object'?require('./geometry.js'):root.MaterialGeometry;
  const F=typeof module==='object'?require('./frames.js'):root.ProjectFrames;
  const corners=r=>[[r.x,r.y],[r.x+r.w,r.y],[r.x+r.w,r.y+r.h],[r.x,r.y+r.h]];
  const gcd=(a,b)=>b?gcd(b,a%b):a;
  function envelope(points,pivot,layer={},postPivot=pivot){
    let minScale=1,maxScale=1,xMin=0,xMax=0,yMin=0,yMax=0,angleMin=0,angleMax=0;
    const effects=layer.effects??(layer.effect_type&&layer.effect_type!=='auto'?[{type:layer.effect_type,params:layer[layer.effect_type]}]:[]);
    const anisotropic=effects.some(e=>e.type==='scale'&&e.params.locked===false);
    // Supported Bézier control points stay in [0,1]. Independent endpoint
    // intervals enclose all curves/durations, including overlapping effects.
    for(const e of effects){const p=e.params;if(e.type==='scale'){minScale*=Math.min(...F.scaleAxes(p));maxScale*=Math.max(...F.scaleAxes(p));}else if(e.type==='translate'){const [x0,x1,y0,y1]=p.x_start_px===undefined?[-p.distance_px,p.distance_px,0,0]:[p.x_start_px,p.x_end_px,p.y_start_px,p.y_end_px];xMin+=Math.min(0,x0,x1);xMax+=Math.max(0,x0,x1);yMin+=Math.min(0,y0,y1);yMax+=Math.max(0,y0,y1);}else if(e.type==='shake'){xMin-=p.amplitude_px;xMax+=p.amplitude_px;yMin-=p.amplitude_px;yMax+=p.amplitude_px;}else if(e.type==='rotate'){angleMin+=Math.min(p.start_deg,p.end_deg);angleMax+=Math.max(p.start_deg,p.end_deg);}}
    minScale=Math.min(1,minScale);maxScale=Math.max(1,maxScale);
    const angle=layer.rotation?.enabled?Math.round(layer.rotation.angle_deg*100)%36000:0;
    const rotationPeriod=angle?36000/gcd(Math.abs(angle),36000):1;
    const flip=layer.flip?.enabled,flipY=layer.flip?.vertical_enabled;
    const flipPeriod=layer.flip?.four_step_enabled?4:flip||flipY?2:1,period=rotationPeriod*flipPeriod/gcd(rotationPeriod,flipPeriod);
    let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
    const include=p=>{left=Math.min(left,p[0]);right=Math.max(right,p[0]);top=Math.min(top,p[1]);bottom=Math.max(bottom,p[1]);};
    // First enclose the combined animation before any note options.
    if(angleMax-angleMin>=360){
      const radius=Math.max(...points.map(p=>Math.hypot(p[0]-pivot[0],p[1]-pivot[1])))*maxScale;
      include([pivot[0]-radius,pivot[1]-radius]);include([pivot[0]+radius,pivot[1]+radius]);
    }else for(const p of points){
      for(const ratio of (anisotropic?[[minScale,minScale],[minScale,maxScale],[maxScale,minScale],[maxScale,maxScale]]:[[1,1]])){const dx=(p[0]-pivot[0])*ratio[0],dy=(p[1]-pivot[1])*ratio[1],radius=Math.hypot(dx,dy),base=Math.atan2(dy,dx);
      const lo=base+angleMin*Math.PI/180,hi=base+angleMax*Math.PI/180,angles=[lo,hi];
      for(let j=Math.ceil(lo/(Math.PI/2));j<=Math.floor(hi/(Math.PI/2));j++)angles.push(j*Math.PI/2);
      for(const theta of angles)for(const scale of (anisotropic?[1]:[minScale,maxScale]))include([pivot[0]+radius*scale*Math.cos(theta),pivot[1]+radius*scale*Math.sin(theta)]);}
    }
    const animated={x:left+xMin,y:top+yMin,w:right-left+xMax-xMin,h:bottom-top+yMax-yMin};
    const pts=corners(animated);left=top=Infinity;right=bottom=-Infinity;
    // Note options rotate the finished motion about their independent center.
    pivot=postPivot;
    if(period>360){const radius=Math.max(...pts.map(p=>Math.hypot(p[0]-pivot[0],p[1]-pivot[1])));include([pivot[0]-radius,pivot[1]-radius]);include([pivot[0]+radius,pivot[1]+radius]);}
    else for(let i=0;i<period;i++){const m=G.effectMatrix(pivot,{scale:1,...F.noteMirrors(layer.flip,i),rotation:(i*angle%36000)/100});for(const p of pts)include(G.mapPoint(m,p));}
    return {x:left,y:top,w:right-left,h:bottom-top,maxScale};
  }

  function bounds(settings,W,H){
    const g=settings.geometry,crop=G.rect(g,W,H);
    if(g.frame.mode==='unsupported'){const m=G.materialMatrix(g,W,H);return {...envelope(corners({x:0,y:0,w:W,h:H}).map(p=>G.mapPoint(m,p)),G.materialAnchor(g,W,H),settings,g.options_pivot==='frame-center'?[W/2,H/2]:undefined),radius:0};}
    const stack=settings.compound_frame;
    const basis=stack?root.CompoundFrame.basis(settings,W,H):g;
    let points=corners(crop);
    if(stack?.motion_mode==='group'){
      points=corners(G.rect(basis,W,H));
    }else if(stack){
      points=stack.parts.flatMap(item=>{
        const part=root.CompoundFrame.operand(settings,item,W,H);
        const rotation={type:'rotate',params:{start_deg:part.angle,end_deg:part.angle}};
        const layer={...part.motion,effects:[...part.motion.effects,rotation]};
        return corners(envelope(corners(part.rect),part.center,layer,part.center));
      });
    }
    const frame=envelope(points,G.frameAnchor(basis,W,H),F.frameMotion(settings),G.optionsCenter(basis,W,H));
    const stroke=g.frame.stroke,alignment=stroke?.alignment;
    const pad=(stroke?.width_px||0)*(alignment==='inside'?0:alignment==='outside'?1:.5)*(stroke?.scale_with_frame?frame.maxScale:1);
    frame.x-=pad;frame.y-=pad;frame.w+=2*pad;frame.h+=2*pad;
    // In effects/MIDI views, only the independently animated mask and stroke
    // are visible. Unclipped source extents must never zoom this camera out.
    return {x:frame.x,y:frame.y,w:frame.w,h:frame.h,radius:0};
  }
  function fit(layout,view,stageW,stageH){
    const k=Math.min(stageW*.92/Math.max(1,view.w),stageH*.92/Math.max(1,view.h));
    const left=(stageW-view.w*k)/2,top=(stageH-view.h*k)/2;
    return {...layout,view,k,left,top,sourceLeft:left-view.x*k,sourceTop:top-view.y*k};
  }
  const api={envelope,bounds,fit};if(typeof module==='object')module.exports=api;else root.PreviewFit=api;
})(typeof window==='object'?window:globalThis);
