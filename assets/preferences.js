/* Legacy v1 preference reader retained for migration and old portable files. */
(function(root){
  const KEY='ytpmv-personal-preferences-v1',clone=x=>JSON.parse(JSON.stringify(x));
  const neutral=()=>({format:'ytpmv-personal-preferences',schema_version:1,material_offset:{frames:0,fps:60},pause_behavior:'return'});
  function validate(p){if(!p||p.format!=='ytpmv-personal-preferences'||p.schema_version!==1||!Number.isSafeInteger(p.material_offset?.frames)||Math.abs(p.material_offset.frames)>100000||![30,60].includes(p.material_offset.fps)||!['hold','return'].includes(p.pause_behavior))throw Error('个人偏好格式或数值无效');return p;}
  function offsetAt(p,fps){const n=p.material_offset.frames*fps/p.material_offset.fps;return Math.sign(n)*Math.round(Math.abs(n));}
  function create({defaults=neutral(),storage,onWarning=()=>{}}={}){
    let value=clone(neutral());try{value=clone(validate(defaults));}catch{onWarning('初始个人偏好无效，已使用通用默认值。');}
    try{storage??=root.localStorage;const saved=storage?.getItem(KEY);if(saved)value=clone(validate(JSON.parse(saved)));}catch{onWarning('本机个人偏好未能读取，已使用初始默认值。');}
    return {get:()=>clone(value),offset:fps=>offsetAt(value,fps),save(p){validate(p);value=clone(p);try{if(!storage)throw Error('unavailable');storage.setItem(KEY,JSON.stringify(value));return true;}catch{onWarning('偏好仅在本次页面有效；浏览器未能持久保存，请导出备份。');return false;}}};
  }
  const api={KEY,neutral,validate,offsetAt,create};if(typeof module==='object')module.exports=api;else root.PersonalPreferences=api;
})(typeof window==='object'?window:globalThis);
