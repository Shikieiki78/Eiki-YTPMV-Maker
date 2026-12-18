/* v25 deterministic per-note impulses. Geometry is measured in source pixels. */
(function(root){
  const catalog=typeof module==='object'?require('./curve-catalog.js'):root.CurveCatalog;
  const E=typeof module==='object'?require('./engine.js'):root.MotionEngine;
  const types=['shake','blur','flash'],isType=t=>types.includes(t);
  const copy=x=>JSON.parse(JSON.stringify(x));
  function defaults(type){
    const curve=type==='flash'?catalog.flash:{type:'cubic-bezier',id:'linear',name:'预设一',control_points:[0,0,1,1]};
    return {...({shake:{amplitude_px:20,frequency_hz:15,seed:1},blur:{x_px:50,y_px:0},flash:{exposure_ev:0,offset:1,offset_mode:"linear-add"}}[type]),duration_frames:10,curve:copy(curve)};
  }
  function validate(type,p){
    const finite=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max;
    if(type==='shake'&&(!finite(p.amplitude_px,0,100000)||!finite(p.frequency_hz,.01,120)||!Number.isInteger(p.seed)||p.seed<0||p.seed>4294967295))throw Error('震动幅度、频率或随机种子无效');
    if(type==='blur'&&(!finite(p.x_px,-10000,10000)||!finite(p.y_px,-10000,10000)))throw Error('线性模糊像素参数无效');
    if(type==='flash'&&(!finite(p.exposure_ev,-20,20)||!finite(p.offset,-1,1)||!['linear-add','white-mix-srgb'].includes(p.offset_mode)||(p.offset_mode==='white-mix-srgb'&&p.offset<0)))throw Error('闪光光强、偏移或颜色模式无效');
  }
  // Explicit uint32 hash: identical in previews, out-of-order seeking and exports.
  function hash(seed,n){let x=(seed^Math.imul(n+1,0x9e3779b9))>>>0;x=Math.imul(x^(x>>>16),0x7feb352d);x=Math.imul(x^(x>>>15),0x846ca68b);return (x^(x>>>16))>>>0;}
  function peak(seed,n){const theta=hash(seed,Math.floor(n/2))/4294967296*Math.PI*2+(n%2)*Math.PI;return [Math.cos(theta),Math.sin(theta)];}
  function sample(type,p,elapsed,fps=60){
    const u=elapsed===null?1:Math.max(0,Math.min(1,elapsed/p.duration_frames)),gain=1-E.bezier(u,p.curve.control_points);
    if(type==='shake'){
      const phase=Math.max(0,elapsed||0)*p.frequency_hz*2/fps,n=Math.floor(phase),v=phase-n,q=v*v*(3-2*v),a=peak(p.seed,n),b=peak(p.seed,n+1),amp=p.amplitude_px*gain;
      return {translateX:amp*(a[0]+(b[0]-a[0])*q),translateY:amp*(a[1]+(b[1]-a[1])*q),gain};
    }
    return type==='blur'?{type,x_px:p.x_px*gain,y_px:p.y_px*gain,gain}:{type,exposure_ev:p.exposure_ev*gain,offset:p.offset*gain,offset_mode:p.offset_mode,gain};
  }
  function migrateFlash(s){for(const e of s.effects||[])if(e.type==='flash'&&e.params.amount!==undefined){Object.assign(e.params,{exposure_ev:0,offset:e.params.amount,offset_mode:'white-mix-srgb'});delete e.params.amount;}if(s.frame_effect)migrateFlash(s.frame_effect);return s;}
  const api={migrateFlash,types,isType,defaults,validate,hash,peak,sample};if(typeof module==='object')module.exports=api;else root.TransientEffects=api;
})(typeof window==='object'?window:globalThis);
