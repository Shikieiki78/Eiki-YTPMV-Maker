/* v23 round-trip metadata and opaque declarative extensions. Never executes recipes. */
(function(root){
  'use strict';
  const copy=x=>JSON.parse(JSON.stringify(x));
  function jsonData(value,limit=1024*1024,maxNodes=100000){
    let nodes=0;function walk(v,depth){if(depth>32||++nodes>maxNodes)throw Error('扩展数据过深或过大');if(v===null||typeof v==='boolean'||typeof v==='string')return;if(typeof v==='number'&&Number.isFinite(v))return;if(Array.isArray(v)){v.forEach(x=>walk(x,depth+1));return;}if(v&&typeof v==='object'){for(const [k,x] of Object.entries(v)){if(['__proto__','prototype','constructor'].includes(k))throw Error('扩展数据包含不允许的键');walk(x,depth+1);}return;}throw Error('扩展必须是纯 JSON 数据');}walk(value,0);if(new TextEncoder().encode(JSON.stringify(value)).length>limit)throw Error('扩展数据超过大小限制；请改用外部资源引用');return value;
  }
  // A complete project contains up to 500 separate settings trees.
  function projectData(data,limit=20*1024*1024){return jsonData(data,limit,1000000);}
  // The actual download must fit the same UTF-8 byte limit as both importers.
  function projectText(data,limit=20*1024*1024){
    projectData(data,limit);
    const pretty=JSON.stringify(data,null,2);
    return new TextEncoder().encode(pretty).length<=limit?pretty:JSON.stringify(data);
  }
  function record(r){jsonData(r);if(!r||typeof r.id!=='string'||!r.id||typeof r.type!=='string'||!r.type||!Number.isSafeInteger(r.version)||r.version<1||!r.params||typeof r.params!=='object'||Array.isArray(r.params)||!r.recipe||typeof r.recipe!=='object'||Array.isArray(r.recipe))throw Error('未支持项需要 id、type、version、params 和 recipe');return r;}
  function layer(s){const list=s?.unsupported_effects;if(list===undefined)return;if(!Array.isArray(list)||list.length>32)throw Error('每层最多保留 32 个未支持效果');const ids=new Set();for(const r of list){record(r);if(ids.has(r.id)||!['before-effects','after-effects','after-note-options'].includes(r.stage))throw Error('未支持效果的标识或处理顺序无效');ids.add(r.id);}}
  function context(c){
    jsonData(c,4*1024*1024);
    if(!c||typeof c.project_id!=='string'||!c.project_id||typeof c.revision_id!=='string'||!c.revision_id||(c.parent_revision_id!==null&&typeof c.parent_revision_id!=='string'))throw Error('工程版本信息无效');
    if(c.copies!==undefined&&(!c.copies||typeof c.copies!=='object'||Array.isArray(c.copies)||Object.values(c.copies).some(v=>typeof v!=='string')))throw Error('素材复制来源无效');
    if(c.material_bindings!==undefined&&(!Array.isArray(c.material_bindings)||c.material_bindings.some(b=>!b||typeof b.material_id!=='string'||!Array.isArray(b.window_ids)||b.window_ids.some(v=>typeof v!=='string'))))throw Error('素材与窗口的关联无效');
    if(c.scene!==undefined&&c.scene!==null&&(typeof c.scene!=='object'||Array.isArray(c.scene)))throw Error('场景版本信息无效');
    return c;
  }
  function fresh(id){return {project_id:id(),revision_id:id(),parent_revision_id:null,producer:'new',scene:null,material_bindings:[],copies:{}};}
  function next(c,id){context(c);return {...copy(c),revision_id:id(),parent_revision_id:c.producer==='new'?null:c.revision_id,producer:'motion-desk'};}
  const incomplete=s=>!!(s?.unsupported_effects?.length||s?.frame_effect?.unsupported_effects?.length||s?.geometry?.frame?.mode==='unsupported');
  function pathOf(f){return (f.webkitRelativePath||f.name).replace(/\\/g,'/').split('/').slice(f.webkitRelativePath?1:0).join('/');}
  function match(source,files){
    if(!source?.filename)return {status:'missing'};
    const norm=x=>x.normalize('NFC').toLowerCase(),name=norm(source.filename);let candidates=[...files].filter(f=>norm(f.name)===name);
    if(!candidates.length)return {status:'missing'};
    if(candidates.length!==1)return {status:'ambiguous'};return {status:'matched',file:candidates[0]};
  }
  const api={copy,jsonData,projectData,projectText,record,layer,context,fresh,next,incomplete,pathOf,match};if(typeof module==='object')module.exports=api;else root.ProjectExchange=api;
})(typeof window==='object'?window:globalThis);
