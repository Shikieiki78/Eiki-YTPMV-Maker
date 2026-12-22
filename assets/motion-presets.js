/* Named motion stacks, independent of project files and startup defaults. */
(function(root){
  'use strict';
  const F=typeof module==='object'?require('./frames.js'):root.ProjectFrames;
  const KEY='ytpmv-motion-presets-v1',clone=x=>JSON.parse(JSON.stringify(x));
  function targetLayer(s,target){if(!['material','frame'].includes(target))throw Error('预设动效对象无效');return target==='frame'?s.frame_effect:s;}
  function supported(layer){if(layer.unsupported_effects?.length)throw Error('这一层含未支持的动效，请先处理后再使用预设');}
  function validate(p){
    if(!p||![30,60].includes(p.fps)||!p.motion||!Array.isArray(p.motion.effects)||!p.motion.flip||!p.motion.rotation)throw Error('预设数据无效');
    const s=F.addEffectStack(F.defaults(p.fps)),l=targetLayer(s,p.target);Object.assign(l,clone(p.motion));
    supported(l);if(p.target==='material'){if(typeof p.alternate_direction!=='boolean')throw Error('往返选项无效');s.playback.alternate_direction=p.alternate_direction;}
    F.validate(s);return p;
  }
  function capture(settings,target,fps){
    const l=targetLayer(settings,target);supported(l);
    const p={target,fps,motion:{effects:clone(l.effects),flip:clone(l.flip),rotation:clone(l.rotation)}};
    if(target==='material')p.alternate_direction=!!settings.playback.alternate_direction;
    return clone(validate(p));
  }
  function apply(settings,p,fps,uuid){
    validate(p);if(![30,60].includes(fps))throw Error('项目帧率无效');
    const out=clone(settings),l=targetLayer(out,p.target);supported(l);
    l.effects=clone(p.motion.effects).map(e=>{e.id=uuid();e.params.duration_frames=Math.max(1,F.round(e.params.duration_frames*fps/p.fps));return e;});
    F.migrateEffectParams(l);l.flip=clone(p.motion.flip);l.rotation=clone(p.motion.rotation);
    if(p.target==='material')out.playback.alternate_direction=p.alternate_direction;
    F.validate(out);return out;
  }
  function create({storage,uuid=()=>root.crypto.randomUUID(),onWarning=()=>{},onChange=()=>{}}={}){
    let entries=[],unreadable=false;
    try{storage??=root.localStorage;const raw=storage?.getItem(KEY);if(raw){const data=JSON.parse(raw);if(![1,2].includes(data.version)||!Array.isArray(data.presets))throw Error('format');const ids=new Set(),names=new Set();for(const p of data.presets){validate(p);if(typeof p.id!=='string'||!p.id||ids.has(p.id)||typeof p.name!=='string'||!p.name.trim()||p.name.length>80||names.has(p.target+':'+p.name))throw Error('entry');ids.add(p.id);names.add(p.target+':'+p.name);}entries=clone(data.presets);}}
    catch{unreadable=true;onWarning('本机动效预设无法读取，已保留原数据；暂不能保存预设。');}
    function commit(next,removed){if(unreadable)throw Error('原预设库无法读取，尚未覆盖；请先恢复浏览器中的预设数据');try{if(!storage)throw Error('storage');storage.setItem(KEY,JSON.stringify({version:2,presets:next}));}catch{throw Error('浏览器未能保存预设，请检查本地存储空间或权限');}entries=next;onChange(removed);}
    function find(id){const p=entries.find(x=>x.id===id);if(!p)throw Error('请先选择预设');return p;}
    return {
      list:target=>clone(entries.filter(p=>target===undefined||p.target===target)),
      add(name,p){name=name.trim();if(!name||name.length>80)throw Error('请输入 1–80 字的预设名称');validate(p);if(entries.some(x=>x.target===p.target&&x.name===name))throw Error('已有同名预设，请换个名称，或在管理预设中使用“覆盖保存”');const next={...clone(p),id:uuid(),name};commit([...entries,next]);return clone(next);},
      overwrite(id,p){const old=find(id);validate(p);if(old.target!==p.target)throw Error('预设所属动效层不同');commit(entries.map(x=>x.id===id?{...clone(p),id:old.id,name:old.name}:x));},
      remove(id){const removed=find(id);commit(entries.filter(x=>x.id!==id),removed);},
      merge(incoming){
        const next=clone(entries);let added=0;
        for(const p of incoming){
          validate(p);
          const sameData=x=>x.fps===p.fps&&x.alternate_direction===p.alternate_direction&&JSON.stringify(x.motion)===JSON.stringify(p.motion);
          // Stop at a matching earlier import, even if its id was regenerated.
          let name=p.name,index=2,existing;
          while((existing=next.find(x=>x.target===p.target&&x.name===name))){
            if(sameData(existing))break;
            const suffix='（导入 '+index+++'）';name=p.name.slice(0,80-suffix.length)+suffix;
          }
          if(existing)continue;
          next.push({...clone(p),name,id:next.some(x=>x.id===p.id)?uuid():p.id});added++;
        }
        if(added)commit(next);return added;
      },
      get:id=>clone(find(id))
    };
  }
  const api={KEY,validate,capture,apply,create};if(typeof module==='object')module.exports=api;else root.MotionPresets=api;
})(typeof window==='object'?window:globalThis);
