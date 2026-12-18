/* Portable startup defaults: allowlisted reusable parameters, never a project snapshot. */
(function(root){
  'use strict';
  const F=typeof module==='object'?require('./frames.js'):root.ProjectFrames;
  const G=typeof module==='object'?require('./geometry.js'):root.MaterialGeometry;
  const S=typeof module==='object'?require('./stroke.js'):root.FrameStroke;
  const P=typeof module==='object'?require('./preferences.js'):root.PersonalPreferences;
  const KEY='ytpmv-startup-defaults-v1',FORMAT='ytpmv-startup-defaults',clone=x=>JSON.parse(JSON.stringify(x));
  const TYPES={material:['scale','translate','rotate','shake','blur','flash','opacity'],frame:['scale','translate','rotate','shake','opacity']};
  const keys=(o,names)=>Object.fromEntries(names.map(k=>[k,clone(o[k])]));
  const curveKeys=['type','id','name','control_points'];
  function parameters(p,names){const out=keys(p,names);out.curve=keys(p.curve,curveKeys);return out;}
  function options(s){return {flip:keys(s.flip,['enabled','vertical_enabled','four_step_enabled']),rotation:keys(s.rotation,['enabled','angle_deg'])};}
  function factory(curve){if(curve)curve=keys(curve,curveKeys);const s=F.defaults(60),layer=name=>({options:options(name==='material'?s:s.frame_effect),effects:Object.fromEntries(TYPES[name].map(t=>[t,F.createEffect(t,60,curve,'factory').params]))});return {format:FORMAT,schema_version:3,fps:60,project:{bpm:120,volume:70,pause_behavior:'return',cache_budget_mib:512},material:{...layer('material'),offset_frames:0,playback:{end_behavior:'freeze',alternate_direction:false}},frame:{...layer('frame'),appearance:{mode:'auto',shape:'rectangle',aspect:'custom',locked:false,ratio:16/9,radius_px:0,points:6,rotation_deg:0,inner_radius_ratio:.5,round_corners_px:0},stroke:S.defaults()}};}
  function strict(o,names){if(!o||typeof o!=='object'||Array.isArray(o)||Object.keys(o).length!==names.length||names.some(k=>!Object.hasOwn(o,k)))throw Error('默认配置字段不完整或含不支持的字段（需要：'+names.join(', ')+'）');}
  function finite(n,min,max){if(typeof n!=='number'||!Number.isFinite(n)||n<min||n>max)throw Error('默认配置数值超出范围');}
  function bool(n){if(typeof n!=='boolean')throw Error('默认配置开关无效');}
  function applyOptions(s,o){Object.assign(s.flip,o.flip);Object.assign(s.rotation,o.rotation);}
  function upgrade(p){p=clone(p);if(p?.format===FORMAT&&[1,2].includes(p.schema_version)){strict(p.frame?.appearance,['mode','shape','aspect','locked','ratio','radius_px','points','rotation_deg',...(p.schema_version===2?['inner_radius_ratio','round_corners_px']:[])]);if(p.schema_version===1&&p.frame.appearance.shape==='star')throw Error('星形默认值需要格式版本 2');for(const name of ['material','frame']){if(p[name]?.effects?.opacity!==undefined)throw Error('不透明度默认值需要格式版本 3');if(p[name]?.effects){strict(p[name].effects,TYPES[name].filter(t=>t!=='opacity'));strict(p[name].effects.scale,['start','end','duration_frames','curve']);p[name].effects.opacity=F.createEffect('opacity',p.fps,null,'x').params;if(p[name].effects.scale)F.migrateScale(p[name].effects.scale);}}if(p.frame?.appearance){p.frame.appearance.inner_radius_ratio??=.5;p.frame.appearance.round_corners_px??=0;}p.schema_version=3;}return p;}
  function validate(p){p=upgrade(p);
    strict(p,['format','schema_version','fps','project','material','frame']);if(p.format!==FORMAT||![3].includes(p.schema_version)||![30,60].includes(p.fps))throw Error('不是受支持的默认配置文件');
    strict(p.project,['bpm','volume','pause_behavior','cache_budget_mib']);finite(p.project.bpm,20,300);finite(p.project.volume,0,100);if(!['hold','return'].includes(p.project.pause_behavior)||![256,512,1024].includes(p.project.cache_budget_mib))throw Error('项目默认参数无效');
    strict(p.material,['options','effects','offset_frames','playback']);strict(p.material.playback,['end_behavior','alternate_direction']);if(!['freeze','hide'].includes(p.material.playback.end_behavior))throw Error('片尾默认行为无效');bool(p.material.playback.alternate_direction);finite(p.material.offset_frames,-100000,100000);if(!Number.isSafeInteger(p.material.offset_frames))throw Error('偏移必须为整数帧');
    strict(p.frame,['options','effects','appearance','stroke']);
    for(const name of ['material','frame']){
      const l=p[name];strict(l.options,['flip','rotation']);strict(l.options.flip,['enabled','vertical_enabled','four_step_enabled']);Object.values(l.options.flip).forEach(bool);strict(l.options.rotation,['enabled','angle_deg']);bool(l.options.rotation.enabled);finite(l.options.rotation.angle_deg,-360000,360000);
      strict(l.effects,TYPES[name]);const s=F.addEffectStack(F.defaults(p.fps));applyOptions(s,l.options);s.effects=[];
      for(const type of TYPES[name]){const params=l.effects[type],base=F.createEffect(type,p.fps,null,'x').params;strict(params,Object.keys(base));strict(params.curve,['type','id','name','control_points']);for(const k of ['id','name'])if(typeof params.curve[k]!=='string'||params.curve[k].length>200)throw Error('默认曲线名称无效');s.effects.push({id:type,type,params:clone(params)});}
      F.validate(s);
    }
    const a=p.frame.appearance;strict(a,['mode','shape','aspect','locked','ratio','radius_px','points','rotation_deg',...(p.schema_version>=2?['inner_radius_ratio','round_corners_px']:[])]);if(p.schema_version===1&&a.shape==='star')throw Error('星形默认值需要格式版本 2');if(p.schema_version>=2){finite(a.inner_radius_ratio,0,100000);finite(a.round_corners_px,0,100000);}if(!['auto','custom'].includes(a.mode))throw Error('未支持的框不能保存为默认框');finite(a.ratio,.000001,1000000);finite(a.radius_px,0,100000);if(!Number.isSafeInteger(a.points)||a.points<3||a.points>1000)throw Error('默认顶点数无效');finite(a.rotation_deg,-360000,360000);bool(a.locked);
    S.validate(p.frame.stroke);strict(p.frame.stroke,['width_px','alignment','scale_with_frame','color']);strict(p.frame.stroke.color,['mode','gray','hsv']);
    const g=F.defaults(60).geometry;applyFrame(g,a,960,540);g.frame.stroke=clone(p.frame.stroke);G.validate(g);return p;
  }
  function applyFrame(g,a,W,H){G.toPixels(g,W,H);const f=g.frame;Object.assign(f,clone(a));delete f.inner_radius_ratio;const ratio=a.aspect==='1:1'?1:a.aspect==='16:9'?16/9:a.aspect==='4:3'?4/3:a.locked?a.ratio:W/H;const w=Math.min(W,H*ratio);Object.assign(f,{width_px:w,height_px:w/ratio,ratio,outer_radius_px:Math.min(W,H)/2,center:[.5,.5],anchor:[.5,.5]});if(a.shape==='star')f.inner_radius_px=f.outer_radius_px*(a.inner_radius_ratio??.5);if(a.round_corners_px!==undefined)f.round_corners_px=a.round_corners_px;else delete f.round_corners_px;return f;}
  function atFps(p,fps){const out=upgrade(p),k=fps/p.fps;out.fps=fps;out.material.offset_frames=F.round(out.material.offset_frames*k);for(const name of ['material','frame'])for(const e of Object.values(out[name].effects))e.duration_frames=Math.min(100000,Math.max(1,F.round(e.duration_frames*k)));return out;}
  function effect(p,layer,type,fps,id){if(!TYPES[layer]?.includes(type))throw Error('不支持的默认动效');const params=clone(atFps(p,fps)[layer].effects[type]);const original=p[layer].effects[type];if(type==='opacity'&&original.start===100&&original.end===0&&original.duration_frames===30&&JSON.stringify(original.curve.control_points)==='[0,0,1,1]')params.duration_frames=30;return {id,type,params};}
  function settings(p,fps){const d=atFps(p,fps),s=F.addEffectStack(F.defaults(fps));s.notes='';s.material_offset_frames=d.material.offset_frames;Object.assign(s.playback,d.material.playback);applyOptions(s,d.material.options);applyOptions(s.frame_effect,d.frame.options);applyFrame(s.geometry,d.frame.appearance,960,540);s.geometry.frame.stroke=clone(d.frame.stroke);for(const [name,l] of [['material',s],['frame',s.frame_effect]]){l.effects=[];l.scale=clone(d[name].effects.scale);l.translate.curve=clone(d[name].effects.translate.curve);}return s;}
  function capture(previous,assets,{fps,project}){
    const out=atFps(previous,fps);out.project=clone(project);const first=assets[0]?.settings;
    if(first){out.material.options=options(first);out.frame.options=options(first.frame_effect);out.material.offset_frames=first.material_offset_frames;out.material.playback=keys(first.playback,['end_behavior','alternate_direction']);out.frame.stroke=clone(first.geometry.frame.stroke);
      const f=first.geometry.frame;if(f.mode!=='unsupported'){const g=clone(first.geometry);G.toPixels(g,assets[0].source?.width||960,assets[0].source?.height||540);const f=assets[0].defaultFrame||g.frame;Object.assign(out.frame.appearance,keys(f,['mode','shape','aspect','locked','ratio','radius_px']));out.frame.appearance.points=f.points??6;out.frame.appearance.rotation_deg=f.rotation_deg??0;if(out.schema_version>=2||f.shape==='star'||f.round_corners_px>0){out.schema_version=3;out.frame.appearance.inner_radius_ratio=f.shape==='star'&&f.outer_radius_px>0?f.inner_radius_px/f.outer_radius_px:.5;out.frame.appearance.round_corners_px=f.round_corners_px||0;}}
    }
    for(const name of ['material','frame']){const seen=new Set();for(const a of assets)for(const e of (name==='material'?a.settings:a.settings.frame_effect).effects||[]){if(!TYPES[name].includes(e.type)||seen.has(e.type))continue;seen.add(e.type);const shape=F.createEffect(e.type,fps,null,'x').params;out[name].effects[e.type]=parameters(e.type==='scale'?F.migrateScale(clone(e.params)):e.params,Object.keys(shape));}}
    return clone(validate(out));
  }
  function migrate(p,base){P.validate(p);const d=clone(base);d.material.offset_frames=P.offsetAt(p,d.fps);d.project.pause_behavior=p.pause_behavior;return validate(d);}
  function create({curve,legacy,storage,onWarning=()=>{},onChange=()=>{}}={}){
    const base=factory(curve);let value=clone(base);if(legacy)try{value=migrate(legacy,base);}catch{onWarning('旧默认值无效，已使用出厂默认值。');}
    try{storage??=root.localStorage;const modern=storage?.getItem(KEY),old=storage?.getItem(P.KEY);if(modern)value=clone(validate(JSON.parse(modern)));else if(old)value=migrate(JSON.parse(old),value);}catch{onWarning('本机默认配置未能读取，已使用初始默认值。');}
    return {get:()=>clone(value),save(p){const checked=clone(validate(p));value=checked;try{if(!storage)throw Error('unavailable');storage.setItem(KEY,JSON.stringify(checked));onChange();return true;}catch{onWarning('默认值仅在本页面生效；浏览器未能保存，请导出默认配置备份。');return false;}},factory:()=>clone(base),parse(text){const p=JSON.parse(text);return p.format==='ytpmv-personal-preferences'?migrate(p,value):clone(validate(p));}};
  }
  const api={upgrade,KEY,FORMAT,TYPES,factory,validate,atFps,effect,settings,applyFrame,capture,create};if(typeof module==='object')module.exports=api;else root.StartupDefaults=api;
})(typeof window==='object'?window:globalThis);

