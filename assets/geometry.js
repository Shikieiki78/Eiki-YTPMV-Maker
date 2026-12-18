/* Fixed canvas and frame-relative pivots, with legacy source-space migration. No preview pixels in JSON. */
(function(root){
  const S=typeof module==='object'?require('./stroke.js'):root.FrameStroke;
  const X=typeof module==='object'?require('./exchange.js'):root.ProjectExchange;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  function defaults(anchor=[.5,.5]){return {options_pivot:'frame-center',coordinate_space:'source-normalized',anchor:[...anchor],frame:{stroke:S.defaults(),anchor:[.5,.5],mode:'auto',aspect:'16:9',center:[.5,.5],size:1,corner_radius:0}};}
  function normalize(s){if(!s.geometry)s.geometry=defaults(s.scale?.anchor);s.geometry.frame.stroke??=S.defaults();delete s.scale.anchor;delete s.fit;return s;}
  const ratios={'1:1':1,'16:9':16/9,'4:3':4/3};
  const nonnegative=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
  const isPolystar=f=>f.shape==='polygon'||f.shape==='star';
  function validate(g){const unit=v=>nonnegative(v)&&v<=1,point=p=>Array.isArray(p)&&p.length===2&&p.every(unit),finitePoint=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
    if(!g||!['source-normalized','frame-normalized'].includes(g.coordinate_space)||!(g.coordinate_space==='frame-normalized'?finitePoint(g.anchor):point(g.anchor))||!g.frame||!['auto','custom','unsupported'].includes(g.frame.mode)||!finitePoint(g.frame.center))throw Error('锚点或素材框配置无效');
    if(g.coordinate_space==='frame-normalized'&&(!g.transform||!finitePoint(g.transform.position_px)||!Number.isFinite(g.transform.rotation_deg)||!Number.isFinite(g.transform.scale)||g.transform.scale<0||g.frame.center[0]!==.5||g.frame.center[1]!==.5))throw Error('素材变换或固定画布配置无效');
    if(g.options_pivot!==undefined&&g.options_pivot!=='frame-center')throw Error('未知动效选项中心规则');
    const f=g.frame;if(f.mode==='unsupported'&&f.unsupported!=null)X.record(f.unsupported);if(f.stroke!==undefined)S.validate(f.stroke);if(f.anchor!==undefined&&!finitePoint(f.anchor))throw Error('素材框锚点配置无效');
    if(f.units==='source-pixels'){
      if(!['rectangle','ellipse','polygon','star'].includes(f.shape)||!['1:1','16:9','4:3','custom'].includes(f.aspect)||!nonnegative(f.width_px)||!nonnegative(f.height_px)||!nonnegative(f.radius_px)||typeof f.locked!=='boolean'||!Number.isFinite(f.ratio)||f.ratio<=0)throw Error('素材框像素参数无效');
      if(isPolystar(f)&&(!Number.isSafeInteger(f.points)||f.points<3||f.points>1000||!nonnegative(f.outer_radius_px)||!Number.isFinite(f.rotation_deg)))throw Error('正多边形参数无效');
      if(f.shape==='star'&&!nonnegative(f.inner_radius_px))throw Error('星形内半径无效');
      if(f.round_corners_px!==undefined&&!nonnegative(f.round_corners_px))throw Error('圆角半径无效');
      if(f.aspect!=='custom'&&(!f.locked||Math.abs(f.ratio-ratios[f.aspect])>1e-8))throw Error('预设比例必须锁定');
      if(f.locked&&Math.abs(f.width_px-f.height_px*f.ratio)>1e-6*Math.max(1,f.width_px))throw Error('素材框宽高与锁定比例不一致');
    }else if(f.units!==undefined||!['16:9','1:1'].includes(f.aspect)||!Number.isFinite(f.size)||f.size<.1||f.size>3||!unit(f.corner_radius)||f.corner_radius>.5)throw Error('素材框配置无效');
    return g;
  }
  function rect(g,W,H){const f=g.frame;if(f.mode!=='custom')return {x:0,y:0,w:W,h:H,radius:0};let w,h,radius;
    if(f.units==='source-pixels'){if(isPolystar(f)){const b=polygonFrameBounds(f);return {x:f.center[0]*W+b.x,y:f.center[1]*H+b.y,w:b.w,h:b.h,radius:0};}w=f.width_px;h=f.height_px;radius=f.shape==='ellipse'?0:Math.min(f.radius_px,w/2,h/2);}
    else {const ratio=f.aspect==='1:1'?1:16/9;w=Math.min(W,H*ratio)*f.size;h=w/ratio;radius=Math.min(w,h)*f.corner_radius;}
    return {x:f.center[0]*W-w/2,y:f.center[1]*H-h/2,w,h,radius};
  }
  // Convert saved legacy proportions using original-source dimensions, never preview dimensions.
  function toPixels(g,W,H){if(g.frame.anchor===undefined)g.frame.anchor=[.5,.5];if(g.frame.units==='source-pixels')return g;validate(g);const f=g.frame,r=rect({...g,frame:{...f,mode:'custom'}},W,H);g.frame={stroke:f.stroke||S.defaults(),anchor:[...f.anchor],mode:f.mode,shape:'rectangle',units:'source-pixels',aspect:f.aspect,center:[...f.center],width_px:r.w,height_px:r.h,radius_px:r.radius,locked:true,ratio:ratios[f.aspect]};return g;}
  function setAspect(f,aspect){if(aspect==='custom'){f.aspect='custom';f.locked=false;return;}const r=ratios[aspect];if(!r)return;f.aspect=aspect;f.locked=true;f.ratio=r;f.width_px=Math.min(f.width_px,f.height_px*r);f.height_px=f.width_px/r;}
  function swapXY(f){[f.width_px,f.height_px]=[f.height_px,f.width_px];f.ratio=1/f.ratio;if(f.aspect!=='1:1')f.aspect='custom';}
  function selectShape(f,shape){if(shape==='unsupported'){f.mode='unsupported';f.unsupported??=null;return;}const previous=f.shape;delete f.unsupported;f.mode=shape==='auto'?'auto':'custom';if(shape==='auto')return;f.shape=shape;if(shape==='star'&&previous!=='star'){f.points=5;f.outer_radius_px=Math.min(f.width_px,f.height_px)/2;f.inner_radius_px=f.outer_radius_px/2;f.rotation_deg=0;f.round_corners_px=0;}else if(shape==='polygon'&&(f.points===undefined||previous==='star')){f.points=6;f.outer_radius_px=Math.min(f.width_px,f.height_px)/2;f.rotation_deg=0;f.round_corners_px=0;}}
  function polygonVertices(f){const count=f.points*(f.shape==='star'?2:1),angle=(f.rotation_deg%360-90)*Math.PI/180;return Array.from({length:count},(_,i)=>{const r=f.shape==='star'&&i%2?f.inner_radius_px:f.outer_radius_px;return [Math.cos(angle+i*2*Math.PI/count)*r,Math.sin(angle+i*2*Math.PI/count)*r];});}
  // AE Round Corners: trim each incident edge by min(radius, edgeLength/2), then join with a cubic.
  function polygonSegments(f){const pts=polygonVertices(f),radius=f.round_corners_px||0,lerp=(a,b,t)=>a.map((v,k)=>v+(b[k]-v)*t),trim=(p,q)=>lerp(p,q,Math.min(.5,radius/(Math.hypot(q[0]-p[0],q[1]-p[1])||Infinity)));
    const corners=pts.map((p,i)=>{const a=trim(p,pts[(i+pts.length-1)%pts.length]),b=trim(p,pts[(i+1)%pts.length]);return [a,lerp(a,p,.5519),lerp(b,p,.5519),b];});
    return corners.flatMap((c,i)=>{const next=corners[(i+1)%corners.length][0];return [c,[c[3],c[3],next,next]];});
  }
  function polygonPath(f,scale=1){const b=polygonFrameBounds(f),point=p=>p.map((v,i)=>(v-(i?b.y:b.x))*scale).join(' ');if(!(f.round_corners_px>0))return polygonVertices(f).map((p,i)=>(i?'L':'M')+point(p)).join(' ')+'Z';const seg=polygonSegments(f);return 'M'+point(seg[0][0])+seg.map(c=>'C'+c.slice(1).map(point).join(' ')).join(' ')+'Z';}
  function curveSupport(segments,dx,dy){let best=-Infinity;for(const c of segments){const v=c.map(p=>p[0]*dx+p[1]*dy),a=-v[0]+3*v[1]-3*v[2]+v[3],b=2*(v[0]-2*v[1]+v[2]),d=v[1]-v[0],roots=[0,1];if(Math.abs(a)<1e-12){if(Math.abs(b)>1e-12)roots.push(-d/b);}else{const disc=b*b-4*a*d;if(disc>=0)roots.push((-b+Math.sqrt(disc))/(2*a),(-b-Math.sqrt(disc))/(2*a));}for(const t of roots)if(t>=0&&t<=1){const u=1-t;best=Math.max(best,u*u*u*v[0]+3*u*u*t*v[1]+3*u*t*t*v[2]+t*t*t*v[3]);}}return best;}
  function polygonBounds(f){const pts=polygonVertices(f),xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys);return {x,y,w:Math.max(...xs)-x,h:Math.max(...ys)-y};}
  // A polygon's selection square is concentric with its circumcircle, independent of rotation.
  function polygonFrameBounds(f){const r=Math.max(f.outer_radius_px,f.shape==='star'?f.inner_radius_px:0);return {x:-r,y:-r,w:2*r,h:2*r};}
  function outline(g,W,H){const r=rect(g,W,H),f=g.frame,w=r.w,h=r.h;if(f.mode==='custom'&&isPolystar(f)){return polygonPath(f);}if(f.mode==='custom'&&f.shape==='ellipse')return `M0 ${h/2}A${w/2} ${h/2} 0 1 0 ${w} ${h/2}A${w/2} ${h/2} 0 1 0 0 ${h/2}Z`;const a=r.radius;return `M${a} 0H${w-a}A${a} ${a} 0 0 1 ${w} ${a}V${h-a}A${a} ${a} 0 0 1 ${w-a} ${h}H${a}A${a} ${a} 0 0 1 0 ${h-a}V${a}A${a} ${a} 0 0 1 ${a} 0Z`;}
  function mask(g,scale=1){const f=g.frame;if(f.mode!=='custom'||f.shape==='rectangle'||!f.shape)return 'none';if(f.shape==='ellipse')return 'ellipse(50% 50% at 50% 50%)';if(f.round_corners_px>0)return 'path("'+polygonPath(f,scale)+'")';const b=polygonFrameBounds(f);return 'polygon('+polygonVertices(f).map(p=>`${b.w?(p[0]-b.x)/b.w*100:0}% ${b.h?(p[1]-b.y)/b.h*100:0}%`).join(',')+')';}
  function toggleLock(f){if(f.locked){f.locked=false;f.aspect='custom';}else {if(f.width_px>0&&f.height_px>0)f.ratio=f.width_px/f.height_px;else if(f.width_px!==0||f.height_px!==0)return;f.locked=true;}}
  function resize(f,axis,value,W,H,limited=false){if(!nonnegative(value))return;const limit=Math.max(W,H);W=limit;H=limit;
    if(f.locked){let w=axis==='width'?value:value*f.ratio,h=w/f.ratio;if(limited){const k=Math.min(1,w>0?W/w:1,h>0?H/h:1);w*=k;h*=k;}f.width_px=w;f.height_px=h;}
    else {f[axis==='width'?'width_px':'height_px']=limited?Math.min(value,axis==='width'?W:H):value;if(limited){f.width_px=Math.min(f.width_px,W);f.height_px=Math.min(f.height_px,H);}}
  }
  // Use actual enclosing bounds, independent of the future mask's shape.
  function alignBounds(bounds,target,u,v){return [target.x+target.w*u-(bounds.x+bounds.w*u),target.y+target.h*v-(bounds.y+bounds.h*v)];}
  function alignFrame(g,W,H,u,v){const delta=alignBounds(rect(g,W,H),{x:0,y:0,w:W,h:H},u,v);g.frame.center=[g.frame.center[0]+delta[0]/W,g.frame.center[1]+delta[1]/H];}
  function alignFrameToAnchor(g){g.frame.center=[...g.anchor];}
  function frameAnchor(g,W,H){const r=rect(g,W,H),a=g.frame.anchor||[.5,.5];return [r.x+r.w*a[0],r.y+r.h*a[1]];}
  function setFrameAnchor(g,W,H,point){const r=rect(g,W,H);if(r.w===0||r.h===0)return false;g.frame.anchor=[(point[0]-r.x)/r.w,(point[1]-r.y)/r.h];return true;}
  function frameAnchorToMaterial(g,W,H){return setFrameAnchor(g,W,H,[g.anchor[0]*W,g.anchor[1]*H]);}
  function alignFrameAnchor(g,W,H){const p=frameAnchor(g,W,H);g.frame.center=[g.frame.center[0]+g.anchor[0]-p[0]/W,g.frame.center[1]+g.anchor[1]-p[1]/H];}
  function constrain(g){return g;} // Oversized edge alignment may place the center outside 0..1.
  function layout(g,W,H,stageW,stageH,sourceView=false){
    if(g.coordinate_space==='frame-normalized')return canvasLayout(g,W,H,stageW,stageH,sourceView);
    const crop=rect(g,W,H),pivot=g.frame.mode==='auto'?[W/2,H/2]:frameAnchor(g,W,H),x=Math.min(0,crop.x,pivot[0]),y=Math.min(0,crop.y,pivot[1]);
    // Source selection always fits the union of the full source and the frame.
    const view=sourceView?{x,y,w:Math.max(W,crop.x+crop.w,pivot[0])-x,h:Math.max(H,crop.y+crop.h,pivot[1])-y,radius:0}:crop;
    const k=Math.min(stageW*.82/Math.max(1,view.w),stageH*.82/Math.max(1,view.h)),left=(stageW-view.w*k)/2,top=(stageH-view.h*k)/2;
    return {crop,view,k,left,top,sourceLeft:left-view.x*k,sourceTop:top-view.y*k};
  }
  // Apply source transform before the crop. Anchor is invariant even outside the crop.
  function transformPoint(point,anchor,scale=1,mirror=1,rotation=0){const c=Math.cos(rotation),s=Math.sin(rotation),x=(point[0]-anchor[0])*scale*mirror,y=(point[1]-anchor[1])*scale;return [anchor[0]+c*x-s*y,anchor[1]+s*x+c*y];}

  // Affine matrices are shared by the preview and containment detector.
  const identity=()=>[1,0,0,1,0,0];
  function multiply(a,b){return [a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];}
  function mapPoint(m,p){return [m[0]*p[0]+m[2]*p[1]+m[4],m[1]*p[0]+m[3]*p[1]+m[5]];}
  function inverse(m){const d=m[0]*m[3]-m[1]*m[2];return [m[3]/d,-m[1]/d,-m[2]/d,m[0]/d,(m[2]*m[5]-m[3]*m[4])/d,(m[1]*m[4]-m[0]*m[5])/d];}
  function materialAnchor(g,W,H){const r=rect(g,W,H);return g.coordinate_space==='frame-normalized'?[r.x+r.w*g.anchor[0],r.y+r.h*g.anchor[1]]:[W*g.anchor[0],H*g.anchor[1]];}
  function effectMatrix(p,e={scale:1,mirror:1},postPivot){const sx=(e.scaleX??e.scale)*(e.mirror??1),sy=(e.scaleY??e.scale)*(e.mirrorY??1),angle=(e.rotation||0)*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle),a=c*sx,b=s*sx,d=c*sy,f=-s*sy;const m=[a,b,f,d,p[0]-a*p[0]-f*p[1]+(e.translateX||0),p[1]-b*p[0]-d*p[1]+(e.translateY||0)];if(postPivot){const dx=postPivot[0]-p[0],dy=postPivot[1]-p[1],r=(e.optionsRotation||0)*Math.PI/180,cs=Math.cos(r),sn=Math.sin(r),x=dx*(e.mirror??1),y=dy*(e.mirrorY??1);m[4]+=dx-cs*x+sn*y;m[5]+=dy-sn*x-cs*y;}return m;}
  function optionsCenter(g,W,H){return g.options_pivot==='frame-center'?[g.frame.center[0]*W,g.frame.center[1]*H]:undefined;}
  function materialMatrix(g,W,H,e){const t=g.transform||{position_px:[0,0],rotation_deg:0,scale:1},angle=t.rotation_deg*Math.PI/180,c=Math.cos(angle)*t.scale,s=Math.sin(angle)*t.scale,b=[c,s,-s,c,W/2+t.position_px[0]-c*W/2+s*H/2,H/2+t.position_px[1]-s*W/2-c*H/2];return multiply(effectMatrix(materialAnchor(g,W,H),e,optionsCenter(g,W,H)),b);}
  function frameMatrix(g,W,H,e){return effectMatrix(frameAnchor(g,W,H),e,optionsCenter(g,W,H));}
  function materialBounds(g,W,H){const m=materialMatrix(g,W,H),pts=[[0,0],[W,0],[W,H],[0,H]].map(p=>mapPoint(m,p)),xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys);return {x,y,w:Math.max(...xs)-x,h:Math.max(...ys)-y};}
  function alignMaterial(g,W,H,u,v){const d=alignBounds(materialBounds(g,W,H),rect(g,W,H),u,v);g.transform.position_px=g.transform.position_px.map((n,i)=>n+d[i]);}
  function materialToFrameAnchor(g,W,H){const p=frameAnchor(g,W,H);g.transform.position_px=[p[0]-W/2,p[1]-H/2];}
  function toCanvas(g,W,H){if(g.coordinate_space==='frame-normalized')return g;const old=rect(g,W,H),shift=[W/2-old.x-old.w/2,H/2-old.y-old.h/2],a=[g.anchor[0]*W+shift[0],g.anchor[1]*H+shift[1]];g.frame.center=[.5,.5];const r=rect(g,W,H);g.anchor=[r.w?(a[0]-r.x)/r.w:.5,r.h?(a[1]-r.y)/r.h:.5];g.coordinate_space='frame-normalized';g.transform={position_px:shift,rotation_deg:0,scale:1};return g;}
  function canvasLayout(g,W,H,stageW,stageH,sourceView){const crop=rect(g,W,H),b=materialBounds(g,W,H),a=materialAnchor(g,W,H),p=frameAnchor(g,W,H),cx=W/2,cy=H/2;let view=crop;
    if(sourceView){const rx=Math.max(crop.w/2,Math.abs(b.x-cx),Math.abs(b.x+b.w-cx),Math.abs(a[0]-cx),Math.abs(p[0]-cx)),ry=Math.max(crop.h/2,Math.abs(b.y-cy),Math.abs(b.y+b.h-cy),Math.abs(a[1]-cy),Math.abs(p[1]-cy));view={x:cx-rx,y:cy-ry,w:2*rx,h:2*ry,radius:0};}
    const k=Math.min(stageW*.82/Math.max(1,view.w),stageH*.82/Math.max(1,view.h)),left=(stageW-view.w*k)/2,top=(stageH-view.h*k)/2;return {crop,view,k,left,top,sourceLeft:left-view.x*k,sourceTop:top-view.y*k};}
  const api={optionsCenter,isPolystar,polygonSegments,polygonPath,curveSupport,identity,multiply,mapPoint,inverse,materialAnchor,frameMatrix,effectMatrix,materialMatrix,materialBounds,alignMaterial,materialToFrameAnchor,toCanvas,defaults,normalize,validate,rect,toPixels,setAspect,swapXY,selectShape,polygonVertices,polygonBounds,polygonFrameBounds,outline,mask,toggleLock,resize,constrain,alignBounds,alignFrame,alignFrameToAnchor,frameAnchor,setFrameAnchor,frameAnchorToMaterial,alignFrameAnchor,layout,transformPoint,clamp};if(typeof module==='object')module.exports=api;else root.MaterialGeometry=api;
})(typeof window==='object'?window:globalThis);
