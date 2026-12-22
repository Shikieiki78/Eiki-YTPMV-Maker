/* Shared defaults/motion file controls, optional persistent directory access and ZIP fallback. */
function createPresetFileUI({defaults,motion,toast}){
  const $=id=>document.getElementById(id),P=PresetFormat;
  let handle=null,known=new Map(),muted=false,timer=null,chain=Promise.resolve(),epoch=0;
  const options={parseDefaults:text=>defaults.parse(text)};
  const snapshot=()=>P.files(defaults.get(),motion.getAll());
  const explain='默认值和两类动效预设位于不同子文件夹。JSON 是参数数据，不包含媒体或脚本。分享单个 JSON 或整个文件夹均可。导入时保留同名现有预设，为不同内容添加编号。软件更新时保留此目录。\n';
  function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  async function permission(h,request=false){if(!h.queryPermission)return true;const mode={mode:'readwrite'};if(await h.queryPermission(mode)==='granted')return true;return request&&await h.requestPermission(mode)==='granted';}
  function remember(value,write=false){return new Promise((resolve,reject)=>{const req=indexedDB.open('ytpmv-user-preset-directory',1);req.onupgradeneeded=()=>req.result.createObjectStore('handles');req.onerror=()=>reject(req.error);req.onsuccess=()=>{const db=req.result,tx=db.transaction('handles',write?'readwrite':'readonly'),store=tx.objectStore('handles'),r=write?store.put(value,'directory'):store.get('directory');let result;r.onsuccess=()=>result=r.result;tx.oncomplete=()=>{db.close();resolve(result);};tx.onerror=()=>{db.close();reject(tx.error);};};});}
  function apply(documents){
    if(documents.filter(x=>x.kind==='defaults').length>1)throw Error('一次只能导入一份默认值');
    const data=documents.filter(x=>x.kind==='motion').map(x=>x.payload),defaultDoc=documents.find(x=>x.kind==='defaults');
    muted=true;try{const count=motion.importPresets(data);if(defaultDoc&&!defaults.save(defaultDoc.payload))throw Error('默认值未能写入浏览器；请保留原文件后重试');return count;}finally{muted=false;}
  }
  // Queue the exact change with its original directory. A later picker must
  // never redirect a pending deletion to a different directory.
  let protectedPaths=new Set();
  function protectedFiles(loaded){
    const files=snapshot(),blocked=new Set();
    for(const f of files)if(loaded.foreign.has(f.path.normalize('NFC').toLowerCase())||(loaded.known.has(f.path)&&loaded.known.get(f.path)!==f.text))blocked.add(f.path);
    if(loaded.documents.some(d=>d.kind==='defaults')&&!loaded.known.has('默认值/默认值.json'))blocked.add('默认值/默认值.json');
    return blocked;
  }
  function changed(removed){
    if(muted)return;
    epoch++;clearTimeout(timer);
    const h=handle,owned=known;
    if(!h){timer=setTimeout(()=>toast('已保存到浏览器；可在默认值菜单选择预设文件夹，或导出预设包'),100);return;}
    const deleted=new Set();
    if(removed){const path=P.motionPath(removed);if(!protectedPaths.has(path))deleted.add(path);}
    const blocked=protectedPaths;
    let files;
    try{files=snapshot().filter(f=>!blocked.has(f.path));}catch(e){toast('文件夹未同步：'+e.message);return;}
    chain=chain.then(async()=>{
      if(!await permission(h))throw Error('文件夹授权已失效，请重新选择预设文件夹；当前修改仍在浏览器中');
      await PresetFolder.sync(h,files,owned,deleted);
      toast(blocked.size?'已保留文件夹中的同名原件，冲突项仅保存在浏览器中':'预设已同步到「'+h.name+'」');
    }).catch(e=>toast('文件夹未同步：'+e.message));
  }
  async function attach(h){
    const loaded=await PresetFolder.read(h,options);apply(loaded.documents);
    const blocked=protectedFiles(loaded);
    await PresetFolder.sync(h,snapshot().filter(f=>!blocked.has(f.path)),loaded.known);
    handle=h;known=loaded.known;protectedPaths=blocked;
    $('preset-folder-select').title='当前文件夹：'+h.name+'。保存默认值或动效预设时自动写入；点击可重新关联或更换。';
    try{await remember(h,true);}catch{toast('文件已保存；浏览器无法记住文件夹，下次打开请重新选择');return;}
    toast('已关联预设文件夹「'+h.name+'」'+(blocked.size?'，已保留同名原件，冲突项仅保存在浏览器中':'，后续保存会自动同步'));
  }
  $('preset-folder-select').onclick=async()=>{
    $('defaults-menu').open=false;epoch++;clearTimeout(timer);timer=null;
    try{if(!window.showDirectoryPicker)throw Error('此浏览器不支持直接写文件夹，请使用“导出预设包”');const h=await window.showDirectoryPicker({id:'ytpmv-user-presets',mode:'readwrite'});await chain;if(!await permission(h,true))throw Error('未获得文件夹写入授权');await attach(h);}catch(e){if(e.name!=='AbortError')toast('关联失败：'+e.message);}
  };
  $('preset-bundle-export').onclick=()=>{try{const files=snapshot();files.push({path:'素材动效/',text:''},{path:'素材框动效/',text:''},{path:'使用说明.txt',text:explain});download(PresetZip.zip(files),'四季动效台用户预设.zip');$('defaults-menu').open=false;toast('预设包已导出；解压后可分享单个 JSON 或整个文件夹');}catch(e){toast('导出失败：'+e.message);}};
  $('preset-files-import').onclick=()=>{$('defaults-menu').open=false;$('preset-files-input').click();};
  $('preset-files-input').onchange=async()=>{const input=$('preset-files-input'),files=[...input.files];input.value='';if(!files.length)return;try{if(files.length>500||files.reduce((n,f)=>n+f.size,0)>16*1024*1024)throw Error('文件过多或过大，请分批导入');const documents=[];for(const file of files){if(file.size>P.MAX_BYTES)throw Error(file.name+' 超过 2 MB');try{documents.push(...P.decode(await file.text(),options));}catch(e){throw Error(file.name+'：'+e.message);}}const count=apply(documents);toast('已导入 '+count+' 个动效预设'+(documents.some(x=>x.kind==='defaults')?'及默认值；已有素材保持不变':''));if(handle)changed();}catch(e){toast('导入失败：'+e.message);}};
  // Restoring a handle never prompts. Permission renewal stays in an explicit user gesture.
  const initialEpoch=epoch;remember().then(async h=>{if(!h||epoch!==initialEpoch)return;if(await permission(h)){const loaded=await PresetFolder.read(h,options);if(epoch!==initialEpoch)return;apply(loaded.documents);protectedPaths=protectedFiles(loaded);handle=h;known=loaded.known;$('preset-folder-select').title='当前文件夹：'+h.name+'；后续保存自动同步。';}else toast('请重新选择预设文件夹以恢复同步；浏览器中的预设仍可使用');}).catch(e=>toast('预设文件夹未恢复：'+e.message));
  return {changed,folderName:()=>handle?.name};
}
