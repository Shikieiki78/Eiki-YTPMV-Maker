/* Read/write only the three named user-data subfolders. Never execute imported content. */
(function(root){
  'use strict';
  const P=typeof module==='object'?require('./preset-format.js'):root.PresetFormat;
  const DIRS=['默认值','素材动效','素材框动效'];
  async function folder(root,name,create=false){try{return await root.getDirectoryHandle(name,{create});}catch(e){if(!create&&e.name==='NotFoundError')return null;throw e;}}
  async function textAt(root,path){const [dir,name]=path.split('/'),d=await folder(root,dir);if(!d)return null;try{const f=await(await d.getFileHandle(name)).getFile();if(f.size>P.MAX_BYTES)throw Error('预设文件超过 2 MB：'+name);return await f.text();}catch(e){if(e.name==='NotFoundError')return null;throw e;}}
  const budgets=new WeakMap();
  async function read(root,options){
    const documents=[],known=new Map(),foreign=new Map();let bytes=0,count=0;
    for(const dir of DIRS){
      const d=await folder(root,dir);if(!d)continue;
      for await(const [name,handle] of d.entries()){
        if(handle.kind!=='file'||!name.toLowerCase().endsWith('.json'))continue;
        if(++count>500)throw Error('预设超过 500 份，请分批导入');
        const file=await handle.getFile();bytes+=file.size;
        if(file.size>P.MAX_BYTES||bytes>16*1024*1024)throw Error('预设文件过大，请分批导入');
        const text=await file.text(),path=dir+'/'+name;
        foreign.set(path.normalize("NFC").toLowerCase(),file.size);
        let decoded;
        try{
          const raw=JSON.parse(text);
          if(!raw?.format?.startsWith?.('ytpmv-')&&!Array.isArray(raw?.presets))continue;
          decoded=P.decode(raw,options);
        }catch(e){throw Error(name+'：'+e.message);}
        if(decoded.some(p=>(dir==='默认值')!==(p.kind==='defaults')||(p.kind==='motion'&&dir!==(p.payload.target==='material'?'素材动效':'素材框动效'))))throw Error('预设所在分类不匹配：'+name);
        documents.push(...decoded);
        // Importing a file does not give the synchronizer ownership of its path.
        if(decoded.length!==1)continue;
        const doc=decoded[0],canonical=doc.kind==='motion'?P.motionPath(doc.payload):'默认值/默认值.json';
        if(path===canonical&&text===JSON.stringify(doc,null,2)+'\n'){known.set(path,text);foreign.delete(path.normalize('NFC').toLowerCase());}
      }
    }
    if(documents.filter(x=>x.kind==='defaults').length>1)throw Error('默认值文件夹中有多份配置，请只保留要使用的一份');budgets.set(known,foreign);
    return {documents,known,foreign};
  }
  async function sync(root,files,known,removed=new Set()){
    // Validate both lists before touching disk. Preserve the existing spelling
    // so a case-only name change never writes and removes the same file.
    function key(path){
      const parts=path.split('/'),name=parts[1];
      if(parts.length!==2||!DIRS.includes(parts[0])||!name||/[\\:\x00-\x1f]/.test(name)||!/^.+\.json$/i.test(name))
        throw Error('无效的预设路径');
      return path.normalize('NFC').toLowerCase();
    }
    const existing=new Map(),next=new Map();
    for(const path of known.keys()){
      const id=key(path);
      if(existing.has(id))throw Error('预设文件名冲突，请检查大小写或重复文件。');
      existing.set(id,path);
    }
    for(const file of files){
      const id=key(file.path),path=existing.get(id)??file.path;
      if(next.has(path))throw Error('预设文件名冲突，请检查大小写或重复文件。');
      existing.set(id,path);
      next.set(path,file.text);
    }
    const other=budgets.get(known)??new Map(),projected=new Map(known);
    for(const path of removed)if(!path.startsWith('默认值/'))projected.delete(path);
    for(const [path,text] of next)projected.set(path,text);
    if(projected.size+other.size>500)throw Error('同步后将超过 500 份文件，请分批保存');
    let bytes=0;
    for(const size of other.values())bytes+=size;
    const encoder=new TextEncoder();
    for(const text of projected.values()){
      const size=encoder.encode(text).length;bytes+=size;
      if(size>P.MAX_BYTES||bytes>16*1024*1024)throw Error('同步后预设过大，请分批保存');
    }
    for(const path of new Set([...known.keys(),...next.keys()])){const actual=await textAt(root,path),expected=known.get(path)??null;if(actual!==expected)throw Error('预设文件在其他窗口或程序中被修改，请重新选择文件夹后合并：'+path);}
    for(const dir of DIRS)await folder(root,dir,true);
    for(const [path,text] of next){if(known.get(path)===text)continue;const [dir,name]=path.split('/');const d=await folder(root,dir,true),h=await d.getFileHandle(name,{create:true}),writer=await h.createWritable();try{await writer.write(text);await writer.close();known.set(path,text);}catch(e){try{await writer.abort();}catch{}throw e;}}
    for(const path of [...known.keys()])if(removed.has(path)&&!next.has(path)&&path.indexOf("默认值/")!==0){const [dir,name]=path.split('/'),d=await folder(root,dir);if(await textAt(root,path)!==known.get(path))throw Error('预设已被修改，取消删除：'+path);await d.removeEntry(name);known.delete(path);}
  }
  const api={DIRS,read,sync};if(typeof module==='object')module.exports=api;else root.PresetFolder=api;
})(typeof window==='object'?window:globalThis);
