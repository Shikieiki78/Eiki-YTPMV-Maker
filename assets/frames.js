/* Project-frame contract. Browser seconds exist only at the media boundary. */
(function(root){
  'use strict';
  const catalog=typeof module==='object'?require('./curve-catalog.js'):root.CurveCatalog;
  const E=typeof module==='object'?require('./engine.js'):root.MotionEngine;
  const G=typeof module==='object'?require('./geometry.js'):root.MaterialGeometry;
  const T=typeof module==='object'?require('./transient-effects.js'):root.TransientEffects;
  const C=typeof module==='object'?require('./clip-timing.js'):root.ClipTiming;
  const X=typeof module==='object'?require('./exchange.js'):root.ProjectExchange;
  const integer=n=>Number.isSafeInteger(n);
  const frameAt=(seconds,fps)=>Math.floor(seconds*fps+1e-7);
  const eventFrame=(seconds,fps)=>Math.ceil(seconds*fps-1e-7);
  const round=(n)=>Math.sign(n)*Math.round(Math.abs(n));
  function addOptions(s){s.flip.vertical_enabled??=false;s.flip.four_step_enabled??=false;if(s.playback)s.playback.alternate_direction??=false;s.rotation??={enabled:false,angle_deg:90,first_note:'original',mode:'accumulate-on-note-on'};if(s.frame_effect)addOptions(s.frame_effect);return s;}
  function addMaterialEffect(s,fps){s.effect_type??='scale';s.translate??={distance_px:100,duration_frames:Math.max(1,round(.35*fps)),curve:JSON.parse(JSON.stringify(s.scale.curve)),mode:'restart-on-note-on',first_direction:'left-to-right'};return s;}
  function addFrameEffect(s,fps){
    if(!s.frame_effect){const base=newMaterialDefaults(fps);base.flip.enabled=false;s.frame_effect={effect_type:'auto',scale:base.scale,translate:base.translate,flip:base.flip,rotation:base.rotation};delete s.frame_effect.scale.anchor;}
    return s;
  }
  function newMaterialDefaults(fps){const s=addMaterialEffect(migrateSettings(E.defaults(),fps),fps);addOptions(s);s.playback.rate=1;s.playback.reverse=false;s.flip.enabled=true;s.effect_type='auto';s.scale.start=1.25;s.scale.duration_frames=s.translate.duration_frames=Math.max(1,round(.5*fps));s.scale.curve=JSON.parse(JSON.stringify(catalog.motion));s.translate.curve=JSON.parse(JSON.stringify(s.scale.curve));return s;}
  function defaults(fps){const s=addFrameEffect(G.normalize(newMaterialDefaults(fps)),fps);G.toCanvas(s.geometry,960,540);s.frame_effect.flip.enabled=true;return s;}
  function migrateSettings(s,fps){const out=E.normalizeSettings(s);out.scale.duration_frames=Math.max(1,round(out.scale.duration_ms*fps/1000));delete out.scale.duration_ms;out.material_offset_frames=round(out.material_offset_ms*fps/1000);delete out.material_offset_ms;out.playback.start_frame=round(out.playback.start_seconds*fps);out.playback.end_frame=out.playback.end_seconds===null?null:Math.max(out.playback.start_frame,round(out.playback.end_seconds*fps)-1);delete out.playback.start_seconds;delete out.playback.end_seconds;return out;}
  function addEffectStack(s){if(!Array.isArray(s.effects)){s.effects=[];if(s.effect_type==='scale'||s.effect_type==='translate'){const params=JSON.parse(JSON.stringify(s[s.effect_type]));delete params.anchor;s.effects.push({id:'legacy-'+s.effect_type,type:s.effect_type,params});}}if(s.frame_effect)addEffectStack(s.frame_effect);return migrateEffectParams(s);}
  function translationEndpoints(p){return p.x_start_px===undefined?[-p.distance_px,p.distance_px,0,0]:[p.x_start_px,p.x_end_px,p.y_start_px,p.y_end_px];}
  function migrateRetrigger(s){for(const p of [s.translate,...(s.effects||[]).filter(e=>e.type==='translate').map(e=>e.params)])if(p?.mode==='alternate-on-note-on')p.mode='restart-on-note-on';if(s.frame_effect)migrateRetrigger(s.frame_effect);return s;}
  function migrateEffectParams(s){for(const e of s.effects||[]){if(e.type==='translate'&&e.params.x_start_px===undefined){const p=e.params;if(!Number.isFinite(p.distance_px)||p.distance_px<0||p.distance_px>100000)throw Error('旧平移参数无效');[p.x_start_px,p.x_end_px,p.y_start_px,p.y_end_px]=translationEndpoints(p);delete p.distance_px;delete p.first_direction;}if(e.type==='scale')migrateScale(e.params);}if(s.frame_effect)migrateEffectParams(s.frame_effect);return s;}
  function scaleAxes(p){return [p.start,p.end,p.locked===false?p.y_start:p.start,p.locked===false?p.y_end:p.end];}
  function migrateScale(p){if(p.locked===undefined&&p.y_start===undefined&&p.y_end===undefined){p.locked=true;p.y_start=p.start;p.y_end=p.end;}return p;}
  function createEffect(type,fps,curve,id){if(type==='opacity')return {id,type,params:{start:100,end:0,duration_frames:30,curve:{type:'cubic-bezier',id:'linear',name:'线性',control_points:[0,0,1,1]}}};if(T.isType(type))return {id,type,params:T.defaults(type)};if(!['scale','translate','rotate'].includes(type))throw Error('不支持的动效');const base=newMaterialDefaults(fps);let params=JSON.parse(JSON.stringify(base[type==='rotate'?'scale':type]));delete params.anchor;if(type==='scale')migrateScale(params);if(type==='translate'){[params.x_start_px,params.x_end_px,params.y_start_px,params.y_end_px]=[-100,100,0,0];delete params.distance_px;delete params.first_direction;}if(type==='rotate')params={start_deg:-5,end_deg:5,duration_frames:Math.max(1,round(fps/2)),curve:params.curve};if(curve)params.curve=JSON.parse(JSON.stringify(curve));return {id,type,params};}
  function validateEffect(e){
    const p=e.params,cp=p?.curve?.control_points,num=(v,limit)=>Number.isFinite(v)&&Math.abs(v)<=limit;
    if(!p||!integer(p.duration_frames)||p.duration_frames<1||p.duration_frames>100000||p.curve?.type!=='cubic-bezier'||!Array.isArray(cp)||cp.length!==4||!cp.every(v=>Number.isFinite(v)&&v>=0&&v<=1))throw Error('动效时长或曲线无效');
    if(T.isType(e.type))T.validate(e.type,p);
    if(e.type==='scale'&&(!num(p.start,3)||!num(p.end,3)||p.start<0||p.end<0))throw Error('缩放参数无效');
    if(e.type==='scale'&&(p.locked!==undefined||p.y_start!==undefined||p.y_end!==undefined)&& (typeof p.locked!=='boolean'||![p.y_start,p.y_end].every(v=>num(v,3)&&v>=0)))throw Error('XY 缩放参数无效');
    if(e.type==='opacity'&&![p.start,p.end].every(v=>num(v,100)&&v>=0))throw Error('不透明度须为 0–100');
    if(e.type==='translate'&&(![p.x_start_px,p.x_end_px,p.y_start_px,p.y_end_px].every(v=>num(v,100000))||p.mode!=='restart-on-note-on'))throw Error('平移起止位置无效');
    if(e.type==='rotate'&&(!num(p.start_deg,360000)||!num(p.end_deg,360000)))throw Error('旋转起止角度无效');
  }
  function validate(s){
    if(s.notes!==undefined&&(typeof s.notes!=='string'||s.notes.length>4000))throw Error('素材备注必须是最多 4000 字的文本');
    X.layer(s);X.layer(s.frame_effect);if(s.frame_effect?.effects?.some(e=>e.type==='blur'||e.type==='flash'))throw Error('模糊和闪光仅支持素材层');
    if(s.effects!==undefined){if(!Array.isArray(s.effects)||s.effects.length>32)throw Error('每层最多支持 32 个动效');const ids=new Set();for(const e of s.effects){if(!e||typeof e.id!=='string'||!e.id||ids.has(e.id)||!['scale','translate','rotate','opacity',...T.types].includes(e.type)||!e.params)throw Error('动效列表无效');ids.add(e.id);validateEffect(e);}}

    if(s.frame_effect!==undefined){const f=s.frame_effect;if(!f||!f.effect_type||!f.translate)throw Error('缺少素材框动效参数');validate({...s,effect_type:f.effect_type,scale:f.scale,translate:f.translate,flip:f.flip,rotation:f.rotation,effects:f.effects,frame_effect:undefined});}
    if(s.flip?.four_step_enabled!==undefined&&typeof s.flip.four_step_enabled!=='boolean')throw Error('四步翻转设置无效');
    if(s.playback?.alternate_direction!==undefined&&typeof s.playback.alternate_direction!=='boolean')throw Error('往返播放设置无效');
    if(C.modern(s.playback))C.validate(s.playback);
    if(s.playback?.reverse!==undefined&&typeof s.playback.reverse!=='boolean')throw Error('倒放设置无效');
    if(!C.modern(s.playback)&&s.playback?.rate!==undefined&&(!Number.isFinite(s.playback.rate)||s.playback.rate<0.1||s.playback.rate>8||Math.abs(s.playback.rate*100-Math.round(s.playback.rate*100))>1e-7))throw Error('播放速度必须为 0.10–8.00 倍，最多两位小数');
    if(s.flip?.vertical_enabled!==undefined&&typeof s.flip.vertical_enabled!=='boolean')throw Error('上下翻转设置无效');
    if(s.rotation!==undefined&&(!s.rotation||typeof s.rotation.enabled!=='boolean'||!Number.isFinite(s.rotation.angle_deg)||Math.abs(s.rotation.angle_deg)>360000||Math.abs(s.rotation.angle_deg*100-Math.round(s.rotation.angle_deg*100))>1e-6||s.rotation.first_note!=='original'||s.rotation.mode!=='accumulate-on-note-on'))throw Error('逐音旋转设置无效');
    if(s.effect_type!==undefined&&!['auto','scale','translate'].includes(s.effect_type))throw Error('不支持的素材动效');
    if(s.effect_type==='translate'||s.translate!==undefined){const t=s.translate,p=t?.curve?.control_points;if(!t||!Number.isFinite(t.distance_px)||t.distance_px<0||t.distance_px>100000||!integer(t.duration_frames)||t.duration_frames<1||t.duration_frames>100000||t.mode!=='restart-on-note-on'||t.first_direction!=='left-to-right'||t.curve?.type!=='cubic-bezier'||!Array.isArray(p)||p.length!==4||!p.every(v=>Number.isFinite(v)&&v>=0&&v<=1))throw Error('平移动效参数无效');}
    if(!s?.scale||!s?.playback||!integer(s.scale.duration_frames)||s.scale.duration_frames<1||s.scale.duration_frames>100000||!integer(s.material_offset_frames)||(!C.modern(s.playback)&&(!integer(s.playback.start_frame)||s.playback.start_frame<0||(s.playback.end_frame!==null&&(!integer(s.playback.end_frame)||s.playback.end_frame<s.playback.start_frame)))))throw Error('时间设置必须是有效的整数帧，结束帧不能小于起始帧');
    G.validate(s.geometry||G.defaults(s.scale.anchor));const legacy=JSON.parse(JSON.stringify(s));legacy.scale.anchor=[.5,.5];legacy.fit='cover';legacy.scale.duration_ms=350;legacy.material_offset_ms=0;legacy.playback.start_seconds=0;legacy.playback.end_seconds=null;E.validateSettings(legacy);return s;
  }
  function bounds(p,duration,fps){if(C.modern(p))return C.bounds(p,duration,fps);const total=eventFrame(duration,fps),end=p.end_frame??(total-1);if(!Number.isFinite(duration)||duration<=0||!integer(p.start_frame)||p.start_frame<0||!integer(end)||end<p.start_frame||end>=total)throw Error('片段起止帧超出原片范围，请重新设置');return {start:p.start_frame,end,total,length:end-p.start_frame+1,last:end};}
  function clip(p,elapsed,duration,fps,index=0){
    if(C.modern(p))return C.clip(p,elapsed,duration,fps,index);
    const b=bounds(p,duration,fps),reverse=!!p.reverse!== (!!p.alternate_direction&&index>=0&&index%2===1);
    // Rate is hundredths; keep sub-frame source positions and stable cache identities.
    const distance=elapsed===null?null:Math.max(0,elapsed)*Math.round((p.rate??1)*100),active=distance!==null&&distance<b.length*100;
    const terminal=elapsed===null?b.last:reverse?b.start:b.last,offset=Math.min((b.length-1)*100,distance??0)/100;
    return {sourceFrame:active?(reverse?Math.round((b.end-offset)*100)/100:Math.round((b.start+offset)*100)/100):terminal,visible:active||p.end_behavior==='freeze',active};
  }
  function events(times,fps){return [...new Set(times.map(t=>eventFrame(t,fps)))];}
  function at(events,projectFrame,offset=0){const local=projectFrame-offset;let lo=0,hi=events.length;while(lo<hi){const m=(lo+hi)>>1;if(events[m]<=local)lo=m+1;else hi=m;}const index=lo-1,n=index<0?null:events[index]+offset;return {projectFrame,index,eventFrame:n,elapsedFrames:n===null?null:projectFrame-n};}
  function bpm(bpm,frame,fps,offset=0){const local=frame-offset,index=local<0?-1:Math.floor((local+1e-7)*bpm/(fps*60)),n=index<0?null:eventFrame(index*60/bpm,fps)+offset;return {projectFrame:frame,index,eventFrame:n,elapsedFrames:n===null?null:frame-n};}
  function motion(s){return s.effect_type==='translate'?s.translate:s.scale;}
  function sampleEffect(e,elapsed,index,fps=60){const m=e.params,progress=elapsed===null?1:Math.max(0,Math.min(1,elapsed/m.duration_frames)),eased=E.bezier(progress,m.curve.control_points),lerp=(a,b,t)=>a+(b-a)*t;
    const out={progress,eased,scale:e.type==='scale'?lerp(m.start,m.end,eased):1,translateX:0,translateY:0,rotation:e.type==='rotate'?lerp(m.start_deg,m.end_deg,eased):0};
    out.scaleX=out.scale;out.scaleY=out.scale;out.opacity=e.type==='opacity'?lerp(m.start,m.end,eased)/100:1;if(e.type==='scale'){const a=scaleAxes(m);out.scaleY=lerp(a[2],a[3],eased);}
    if(T.isType(e.type)){const v=T.sample(e.type,m,elapsed,fps);if(e.type==='shake'){out.translateX=v.translateX;out.translateY=v.translateY;}else if(v.gain>0)out.pixelEffect=v;}
    if(e.type==='translate'){const [x0,x1,y0,y1]=translationEndpoints(m);out.translateX=lerp(x0,x1,eased);out.translateY=lerp(y0,y1,eased);}return out;
  }
  function effectDuration(s){return Array.isArray(s.effects)?Math.max(0,...s.effects.map(e=>e.params.duration_frames)):s.effect_type==='auto'?0:motion(s).duration_frames;}
  function noteMirrors(flip,index){if(flip?.four_step_enabled){const phase=((index%4)+4)%4;return {mirror:phase===1||phase===2?-1:1,mirrorY:phase>=2?-1:1};}return {mirror:flip?.enabled&&index%2!==0?-1:1,mirrorY:flip?.vertical_enabled&&index%2!==0?-1:1};}
  function sample(s,elapsed,index,fps=60){
    const entries=Array.isArray(s.effects)?s.effects:(s.effect_type==='auto'?[]:[{type:s.effect_type||'scale',params:motion(s)}]);
    const out={progress:1,eased:1,scale:1,scaleX:1,scaleY:1,opacity:1,translateX:0,translateY:0,...noteMirrors(s.flip,index),rotation:s.rotation?.enabled?((index%36000)*(Math.round(s.rotation.angle_deg*100)%36000)%36000)/100:0};
    const noteRotation=out.rotation;out.optionsRotation=noteRotation;out.rotation=0;
    for(const e of entries){const v=sampleEffect(e,elapsed,index,fps);if(v.pixelEffect)(out.pixelEffects??=[]).push(v.pixelEffect);out.scale*=v.scale;out.scaleX*=v.scaleX;out.scaleY*=v.scaleY;out.opacity*=v.opacity;out.translateX+=v.translateX;out.translateY+=v.translateY;out.rotation+=v.rotation;out.progress=v.progress;out.eased=v.eased;}
    // Options act on the entire animated result: R_note * FlipXY * Translate * R_effect * Scale.
    // Resolve to the canonical R * FlipXY * Scale + translation matrix used by all renderers.
    out.rotation=noteRotation+out.mirror*out.mirrorY*out.rotation;
    const a=noteRotation*Math.PI/180,x=out.translateX*out.mirror,y=out.translateY*out.mirrorY;
    out.translateX=(Math.cos(a)*x-Math.sin(a)*y)||0;out.translateY=(Math.sin(a)*x+Math.cos(a)*y)||0;
    return out;
  }
  const neutralFrame={effects:[],flip:{},rotation:{}};
  function frameMotion(s){
    return s?.compound_frame?.motion_mode==='individual' ? neutralFrame : s?.frame_effect || neutralFrame;
  }
  function activeFrameLayers(s){
    const stack=s?.compound_frame;
    const parts=stack && stack.motion_mode!=='group' ? stack.parts.map(part=>part.motion) : [];
    return [frameMotion(s),...parts];
  }
  // Preview and offline export share the project-frame clock, including the pre-note state.
  function sampleLayers(settings,state,fps,videoDuration){
    const {elapsedFrames,index}=state;
    state.effect=sample(settings,elapsedFrames,index,fps);
    state.frameEffect=sample(frameMotion(settings),elapsedFrames,index,fps);
    state.visible=true;
    if(videoDuration!==undefined)Object.assign(state,clip(settings.playback,elapsedFrames,videoDuration,fps,index));
    return state;
  }
  function rescale(s,from,to,duration,timeline){for(const {motion} of s.compound_frame?.parts||[]){
    for(const p of [motion.scale,motion.translate,...motion.effects.map(e=>e.params)])p.duration_frames=Math.max(1,round(p.duration_frames*to/from));
  }for(const layer of [s,s.frame_effect])for(const e of layer?.effects||[])e.params.duration_frames=Math.max(1,round(e.params.duration_frames*to/from));if(s.frame_effect){const f=s.frame_effect;f.scale.duration_frames=Math.max(1,round(f.scale.duration_frames*to/from));f.translate.duration_frames=Math.max(1,round(f.translate.duration_frames*to/from));}if(s.translate)s.translate.duration_frames=Math.max(1,round(s.translate.duration_frames*to/from));s.scale.duration_frames=Math.max(1,round(s.scale.duration_frames*to/from));s.material_offset_frames=round(s.material_offset_frames*to/from);if(C.grid(s.playback)){s.playback=C.rescale(s.playback,to/from,duration,to,s.playback.rate,timeline);return;}if(C.modern(s.playback))return;s.playback.start_frame=round(s.playback.start_frame*to/from);if(s.playback.end_frame!==null)s.playback.end_frame=Math.max(s.playback.start_frame,round((s.playback.end_frame+1)*to/from)-1);if(Number.isFinite(duration)&&duration>0){const last=eventFrame(duration,to)-1;s.playback.start_frame=Math.min(s.playback.start_frame,last);if(s.playback.end_frame!==null)s.playback.end_frame=Math.min(s.playback.end_frame,last);}}
  function migrateExclusiveSettings(s){const out=JSON.parse(JSON.stringify(s));if(out.playback.end_frame!==null)out.playback.end_frame-=1;return out;}
  // Latest request wins. A decoded image and its effect state are committed together.
  class AtomicQueue{
    constructor(load,commit,onError=()=>{}){this.load=load;this.commit=commit;this.onError=onError;this.latest=null;this.busy=false;this.disposed=false;this.done=null;}
    request(state){if(this.disposed)return;this.latest=state;this.drain();}
    async drain(){if(this.busy||this.disposed||!this.latest||this.latest.key===this.done)return;this.busy=true;const state=this.latest;try{const pixels=await this.load(state);if(!this.disposed&&this.latest.epoch===state.epoch&&this.latest.index===state.index){this.commit(pixels,state);this.done=state.key;}}catch(e){if(!this.disposed){this.done=state.key;this.onError(e);}}finally{this.busy=false;if(!this.disposed&&this.latest?.key!==this.done)this.drain();}}
    dispose(){this.disposed=true;}
  }
  const api={sampleLayers,frameMotion,activeFrameLayers,scaleAxes,migrateScale,frameAt,eventFrame,round,noteMirrors,translationEndpoints,migrateRetrigger,migrateEffectParams,addEffectStack,createEffect,sampleEffect,effectDuration,addOptions,defaults,addMaterialEffect,addFrameEffect,motion,migrateSettings,migrateExclusiveSettings,validate,bounds,clip,events,at,bpm,sample,rescale,AtomicQueue};if(typeof module==='object')module.exports=api;else root.ProjectFrames=api;
})(typeof window==='object'?window:globalThis);
