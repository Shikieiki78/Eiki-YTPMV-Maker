/* Boolean geometry in source-pixel coordinates. Paper.js is bundled locally. */
(function (root) {
  const G = root.MaterialGeometry, F = root.ProjectFrames;
  const operations = {union: 'unite', intersection: 'intersect', subtract: 'subtract', xor: 'exclude'};
  let scope;
  function paperScope() {
    if (!scope) {
      scope = new root.paper.PaperScope();
      scope.setup(new scope.Size(1, 1));
      scope.settings.insertItems = false;
    }
    return scope;
  }

  const SEMANTICS='ordered-boolean-stack-exclusive-motion';
  const OFFSET_SEMANTICS='ordered-boolean-stack-frame-offset-pivots';
  const modes=['group','individual','legacy-combined'];
  function newPart(id,fps){
    const motion=F.addEffectStack(F.defaults(fps)).frame_effect;
    motion.flip.enabled=false;
    return {id,offset_px:[0,0],angle_deg:0,motion};
  }
  function ensure(settings,W,H,fps){
    if(settings.compound_frame)return settings.compound_frame;
    const base=settings.geometry.frame;
    if(base.mode!=='custom'){
      G.selectShape(base,'rectangle');
      Object.assign(base,{width_px:W,height_px:H,aspect:'custom',locked:false,ratio:W/H});
    }
    return settings.compound_frame={parts:[newPart(1,fps)],operators:[],motion_mode:'group',pivot_mode:'frame-offset'};
  }
  function frameOf(s,part){return part.frame || s.geometry.frame;}
  function add(s,selectedId,W,H,fps){
    const stack=ensure(s,W,H,fps),parts=stack.parts;
    const selected=parts.find(p=>p.id===selectedId)||parts[parts.length-1];
    const i=parts.indexOf(selected);
    const next=newPart(Math.max(...parts.map(p=>p.id))+1,fps);
    next.frame=structuredClone(frameOf(s,selected));
    delete next.frame.stroke;
    stack.pivot_mode='frame-offset';
    parts.splice(i+1,0,next);
    stack.operators.splice(i,0,'intersection');
    return next.id;
  }
  // The base frame owns the shared stroke and group pivot. Transfer only
  // shape geometry when the first row changes; motion follows its stable ID.
  function replaceOrder(s,parts){
    const base=s.geometry.frame,oldFirst=s.compound_frame.parts[0];
    if(parts[0]!==oldFirst){
      oldFirst.frame={...base};delete oldFirst.frame.stroke;
      s.geometry.frame={...parts[0].frame,anchor:base.anchor,stroke:base.stroke};
      delete parts[0].frame;
    }
    s.compound_frame.parts=parts;
  }
  function move(s,index,delta){
    const parts=[...s.compound_frame.parts],to=index+delta;
    if(to<0||to>=parts.length)return;
    [parts[index],parts[to]]=[parts[to],parts[index]];
    replaceOrder(s,parts);
  }
  function remove(s,index){
    const stack=s.compound_frame;
    if(!stack||stack.parts.length===1){
      delete s.compound_frame;
      G.selectShape(s.geometry.frame,'auto');
      return;
    }
    const parts=stack.parts.filter((_,i)=>i!==index);
    replaceOrder(s,parts);
    stack.operators.splice(Math.max(0,index-1),1);
    if(parts.length===1 && stack.motion_mode==='group' && !parts[0].angle_deg &&
       parts[0].offset_px.every(n=>n===0) && !animated(parts[0].motion)) delete s.compound_frame;
  }
  function animated(layer){
    return !!(layer?.effects?.length || layer?.flip?.enabled || layer?.flip?.vertical_enabled ||
      layer?.flip?.four_step_enabled || layer?.rotation?.enabled);
  }
  function migrate(s){
    const old=s.compound_frame;
    if(!old.a || !old.b || !Object.hasOwn(operations,old.operation))throw Error('双形状组合框数据无效');
    const individual=animated(old.a.motion)||animated(old.b.motion);
    const mode=individual?(animated(s.frame_effect)?'legacy-combined':'individual'):'group';
    s.compound_frame={parts:[{...old.a,id:1,angle_deg:0},{...old.b,id:2,angle_deg:0}],
      operators:[old.operation],motion_mode:mode};
  }
  function validate(s){
    const stack=s.compound_frame;
    if(stack?.pivot_mode!==undefined&&stack.pivot_mode!=='frame-offset')throw Error('未知的形状锚点模式');
    if(!Array.isArray(stack?.parts)||!stack.parts.length||!modes.includes(stack.motion_mode)||
       !Array.isArray(stack.operators)||stack.operators.length!==stack.parts.length-1||
       stack.operators.some(op=>!Object.hasOwn(operations,op)))throw Error('形状列表、动效模式或合并顺序无效');
    const ids=new Set();
    for(const [index,part] of stack.parts.entries()){
      if(!Number.isSafeInteger(part?.id)||part.id<1||ids.has(part.id)||
        !Array.isArray(part.offset_px)||part.offset_px.length!==2||!part.offset_px.every(Number.isFinite)||
        !Number.isFinite(part.angle_deg)||(index===0?part.frame!==undefined:!part.frame))throw Error('形状编号、旋转或位置无效');
      ids.add(part.id);
      const frame=frameOf(s,part);
      if(frame.mode!=='custom'||frame.units!=='source-pixels')throw Error('组合形状尺寸无效');
      G.validate({...s.geometry,frame});
      const motion=part.motion;
      if(!motion?.flip||!motion.rotation||!Array.isArray(motion.effects)||
         motion.effects.some(e=>!['scale','rotate','translate','shake'].includes(e.type)))throw Error('单个形状仅支持几何动效');
      F.validate({...s,compound_frame:undefined,frame_effect:motion});
    }
  }
  // An unshifted reference keeps the common anchor independent of operand
  // order, offsets and the changing bounds of the boolean result.
  function anchorRect(s,W,H){
    if(s.compound_frame?.pivot_mode!=='frame-offset')return null;
    let w=0,h=0;
    for(const part of s.compound_frame.parts){
      const r=G.rect({frame:frameOf(s,part)},W,H);
      w=Math.max(w,r.w);h=Math.max(h,r.h);
    }
    return {x:(W-w)/2,y:(H-h)/2,w,h};
  }
  function operand(s,part,W,H,ref=anchorRect(s,W,H)){
    const geometry={...s.geometry,frame:frameOf(s,part)},rect=G.rect(geometry,W,H);
    rect.x+=part.offset_px[0];rect.y+=part.offset_px[1];
    const center=[rect.x+rect.w/2,rect.y+rect.h/2];
    const angle=(part.angle_deg%360)*Math.PI/180,c=Math.abs(Math.cos(angle)),n=Math.abs(Math.sin(angle));
    const w=rect.w*c+rect.h*n,h=rect.w*n+rect.h*c;
    const anchor=s.geometry.frame.anchor||[.5,.5];
    const dx=ref?(anchor[0]-.5)*ref.w:0,dy=ref?(anchor[1]-.5)*ref.h:0;
    const pivot=[center[0]+dx,center[1]+dy];
    // Express the displacement in the unrotated path's coordinate system.
    const local=[dx*Math.cos(angle)+dy*Math.sin(angle),dy*Math.cos(angle)-dx*Math.sin(angle)];
    const localRect={...rect,x:pivot[0]-rect.w/2-local[0],y:pivot[1]-rect.h/2-local[1]};
    return {geometry,rect,center,pivot,localRect,angle:part.angle_deg%360,motion:part.motion,extent:{x:center[0]-w/2,y:center[1]-h/2,w,h}};
  }
  function outline(part, W, H, elapsed, index, fps, source, saved) {
    const {rect, center, geometry, motion, pivot, localRect} = part;
    const sample=source?{scale:1,mirror:1,mirrorY:1,rotation:0}:F.sample(motion,elapsed,index,fps);
    sample.rotation+=part.angle*(sample.mirror??1)*(sample.mirrorY??1);
    const transform=G.effectMatrix(pivot,sample,center);
    if (!rect.w || !rect.h || Math.abs(transform[0]*transform[3]-transform[1]*transform[2]) === 0) return null;
    const translation = [1,0,0,1,localRect.x,localRect.y];
    const f=geometry.frame;
    const shapeKey=JSON.stringify([f.shape,rect.w,rect.h,rect.radius,f.points,f.outer_radius_px,
      f.inner_radius_px,f.rotation_deg,f.round_corners_px]);
    if(saved.key!==shapeKey){
      const p=paperScope();
      saved.path=new p.Path({pathData:G.outline(geometry,W,H),insert:false});
      saved.key=shapeKey;
    }
    return {shapeKey,path:saved.path,matrix:G.multiply(transform,translation)};
  }

  // Keep each caller's last merged path. Scrubbing the MIDI clock with stationary
  // operands can reuse the outline even when the material or the whole frame moves.
  function merge(s, W, H, elapsed, index, fps, source, cache) {
    const c = s.compound_frame;
    const staticParts=source || c.motion_mode==='group';
    cache.shapes ||= new WeakMap();
    const ref=anchorRect(s,W,H);
    const inputs=c.parts.map(part=>{
      let entry=cache.shapes.get(part);
      if(!entry){entry={};cache.shapes.set(part,entry);}
      return outline(operand(s,part,W,H,ref),W,H,elapsed,index,fps,staticParts,entry);
    });
    const key=JSON.stringify([c.operators,inputs.map(item=>item && [item.shapeKey,item.matrix])]);
    if(cache.key===key)return cache.result;
    const p=paperScope();
    let result=null;
    for(const [i,input] of inputs.entries()){
      let path=null;
      if(input){
        path=input.path.clone({insert:false});
        path.transform(new p.Matrix(...input.matrix));
      }
      const op=c.operators[i-1];
      if(i===0)result=path;
      else if(result && path)result=result[operations[op]](path,{insert:false});
      else if(op==='intersection')result=null;
      else if(op!=='subtract')result=result||path;
      if(result && (result.isEmpty() || !(result.children||[result]).some(contour=>Math.abs(contour.area)>0)))result=null;
    }
    cache.key=key;cache.result=result;
    return cache.result;
  }
  const referenceCache = new WeakMap();
  function basis(s,W,H) {
    if (!s.compound_frame) return s.geometry;
    // Pivots depend on the resting outline, so a moving operand cannot move
    // the pivot mid-note. Empty intersections use all selection boxes.
    let cache=referenceCache.get(s);
    if(!cache){cache={};referenceCache.set(s,cache);}
    const path=merge(s,W,H,null,0,60,true,cache);
    let bounds;
    if(path){const b=path.bounds;bounds={x:b.x,y:b.y,w:b.width,h:b.height};}
    else {
      const boxes=s.compound_frame.parts.map(part=>operand(s,part,W,H,null).extent);
      const x=Math.min(...boxes.map(b=>b.x)),y=Math.min(...boxes.map(b=>b.y));
      bounds={x,y,w:Math.max(...boxes.map(b=>b.x+b.w))-x,h:Math.max(...boxes.map(b=>b.y+b.h))-y};
    }
    const center=[(bounds.x+bounds.w/2)/W,(bounds.y+bounds.h/2)/H];
    const stack=s.compound_frame;
    const reference=stack.parts.length===1||stack.motion_mode==='individual'?anchorRect(s,W,H):null;
    if(reference&&stack.parts.length===1){
      reference.x+=stack.parts[0].offset_px[0];reference.y+=stack.parts[0].offset_px[1];
    }
    return {...s.geometry,frameAnchorRect:reference,frame:{...s.geometry.frame,shape:'rectangle',center,
      width_px:bounds.w,height_px:bounds.h,radius_px:0}};
  }
  function transformedBounds(path,matrix) {
    return path.getBounds(new (paperScope().Matrix)(...matrix));
  }
  root.CompoundFrame = {SEMANTICS,OFFSET_SEMANTICS,anchorRect,ensure,add,move,remove,migrate,validate,frameOf,operand,merge,basis,transformedBounds};
})(window);
