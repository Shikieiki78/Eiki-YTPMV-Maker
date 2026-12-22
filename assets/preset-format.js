/* Portable user data contract. App releases and preset schemas evolve independently. */
(function(root){
  'use strict';
  const M=typeof module==='object'?require('./motion-presets.js'):root.MotionPresets;
  const D=typeof module==='object'?require('./startup-defaults.js'):root.StartupDefaults;
  const F=typeof module==='object'?require('./frames.js'):root.ProjectFrames;
  const FORMAT='ytpmv-user-preset',VERSION=1,CONTRACT=3,APP='v1.0.0',MAX_BYTES=2*1024*1024,clone=x=>JSON.parse(JSON.stringify(x));
  const TYPES=['scale','translate','rotate','shake','blur','flash','opacity'];
  function keys(o,required,optional=[]){if(!o||typeof o!=='object'||Array.isArray(o)||required.some(k=>!Object.hasOwn(o,k))||Object.keys(o).some(k=>!required.includes(k)&&!optional.includes(k)))throw Error('预设字段不受支持，请使用兼容此预设的新版动效台');}
  function motion(p){p=clone(p);for(const e of p?.motion?.effects||[])if(e.type==='scale'&&e.params)F.migrateScale(e.params);
    keys(p,['id','name','target','fps','motion'],['alternate_direction']);
    if(typeof p.id!=='string'||!p.id||p.id.length>160||typeof p.name!=='string'||!p.name.trim()||p.name.length>80)throw Error('预设名称或编号无效');
    keys(p.motion,['effects','flip','rotation']);
    keys(p.motion.flip,['enabled','first_note','mode','vertical_enabled','four_step_enabled']);
    keys(p.motion.rotation,['enabled','angle_deg','first_note','mode']);
    if(!Array.isArray(p.motion.effects))throw Error('动效列表无效');
    for(const e of p.motion.effects){keys(e,['id','type','params']);if(!TYPES.includes(e.type))throw Error('本版本不支持动效 '+e.type+'，请更新动效台');keys(e.params,Object.keys(F.createEffect(e.type,p.fps,null,'shape').params));keys(e.params.curve,['type','id','name','control_points']);}
    M.validate(p);return clone(p);
  }
  function encode(kind,payload){
    if(!['defaults','motion'].includes(kind))throw Error('预设种类无效');
    const data=kind==='motion'?motion(payload):clone(D.validate(payload));
    return {format:FORMAT,schema_version:VERSION,created_with:APP,kind,requirements:{motion_contract:CONTRACT,effects:Object.fromEntries((kind==='motion'?data.motion.effects.map(e=>e.type):TYPES).map(t=>[t,t==='scale'?2:1]))},payload:data};
  }
  // v47 browser libraries and v40 default JSON remain valid import sources.
  const migrations={
    legacyLibrary(p){if(![1,2].includes(p.version)||!Array.isArray(p.presets))throw Error('旧预设库版本不受支持');return p.presets.map(x=>encode('motion',x));},
    defaultsV1(p){return [encode('defaults',p)];}
  };
  function decode(input,{parseDefaults}={}){
    const p=typeof input==='string'?JSON.parse(input):clone(input);
    if(p?.format===D.FORMAT){if(![1,2,3].includes(p.schema_version))throw Error('默认值格式版本尚不支持，请更新动效台');return migrations.defaultsV1(p);}
    if(p?.format==='ytpmv-personal-preferences'&&parseDefaults)return [encode('defaults',parseDefaults(JSON.stringify(p)))];
    if(p?.format===undefined&&p?.version!==undefined)return migrations.legacyLibrary(p);
    if(p?.format!==FORMAT)throw Error('这不是默认值或动效预设文件');
    if(p.schema_version!==VERSION)throw Error('预设格式版本 '+p.schema_version+' 尚不支持，请更新动效台；原文件未修改');
    keys(p,['format','schema_version','created_with','kind','requirements','payload']);keys(p.requirements,['motion_contract','effects']);
    if(![1,2,CONTRACT].includes(p.requirements.motion_contract))throw Error('预设使用了尚不支持的动效规则，请更新动效台');
    const legacy=p.requirements.motion_contract<3;const names=p.kind==='motion'?Array.from(new Set(p.payload.motion.effects.map(e=>e.type))):TYPES.filter(t=>!legacy||t!=='opacity');keys(p.requirements.effects,names);for(const [type,version] of Object.entries(p.requirements.effects)){if(!TYPES.includes(type)||version!==(type==='scale'&&!legacy?2:1))throw Error(type+' 动效版本尚不支持，请更新动效台');}if(legacy&&(names.includes('opacity')||(p.kind==='motion'?p.payload.motion.effects.filter(e=>e.type==='scale').map(e=>e.params):[p.payload.material.effects.scale,p.payload.frame.effects.scale]).some(p=>p.locked===false)))throw Error('XY 缩放与不透明度需要动效规则版本 3');const e=encode(p.kind,p.payload);
    return [e];
  }
  function motionPath(p){
    const name=p.name.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').replace(/[. ]+$/,'').slice(0,40)||'预设';
    const id=p.id.replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,80);
    return (p.target==='material'?'素材动效/':'素材框动效/')+'预设-'+name+'-'+id+'.json';
  }
  function files(defaults,presets){
    const out=[{path:'默认值/默认值.json',text:JSON.stringify(encode('defaults',defaults),null,2)+'\n'}],paths=new Set(out.map(x=>x.path.normalize('NFC').toLowerCase()));
    for(const p of presets){const document=encode('motion',p),path=motionPath(p);const key=path.normalize('NFC').toLowerCase();if(paths.has(key))throw Error('预设文件名发生冲突，请更改预设名称');paths.add(key);out.push({path,text:JSON.stringify(document,null,2)+'\n'});}
    return out;
  }
  const api={FORMAT,VERSION,CONTRACT,APP,MAX_BYTES,encode,decode,motionPath,files,migrations};if(typeof module==='object')module.exports=api;else root.PresetFormat=api;
})(typeof window==='object'?window:globalThis);
