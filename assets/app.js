(function(){
  'use strict';
  const $=id=>document.getElementById(id), E=MotionEngine, F=ProjectFrames, G=MaterialGeometry, clone=x=>JSON.parse(JSON.stringify(x));
  const C=ClipTiming,X=ProjectExchange;let projectContext=X.fresh(()=>crypto.randomUUID()),projectGeneration=0;
  const assets=[];let selected=null,media=null,video=null,stillURL=null,playing=false,lastNote=null,noteIndex=-1,toastTimer;
  const current=()=>assets.find(a=>a.id===selected);
  const presets=CurveCatalog.curves;
  let presetFiles=null;
  const startup=StartupDefaults.create({curve:CurveCatalog.motion,legacy:CurveCatalog.legacy,onWarning:toast,onChange:()=>presetFiles?.changed()});
  let projectFps=startup.get().fps,renderer=null,canvas=null,sourceAudio=null,proxy=false,revision=0,sourceFrame=0,sourceStart=0;
  let effectTarget='material',curveEditor=null;
  function motionPart(){
    const stack=current()?.settings.compound_frame;
    if(effectTarget!=='frame'||!stack||stack.motion_mode==='group')return null;
    const target=$('compound-motion').value;
    if(stack.motion_mode==='legacy-combined'&&target==='group')return null;
    return stack.parts.find(p=>String(p.id)===target)||stack.parts[0];
  }
  const effectSettings=()=>motionPart()?.motion || (effectTarget==='frame'?current()?.settings.frame_effect:current()?.settings);
  const activeEffects=new Map(),effectKey=()=>[selected,effectTarget,motionPart()?.id??'group'].join(':');
  function activeEffect(){const list=effectSettings()?.effects||[];const id=activeEffects.get(effectKey());return id===null||id==='__unsupported__'?null:list.find(e=>e.id===id)||list[0]||null;}
  const activeMotion=()=>activeEffect()?.params;
  function activateEffect(id){if(id==='__unsupported__'&&!effectSettings()?.unsupported_effects?.length)return;const selected=activeEffects.get(effectKey())==='__unsupported__'?'__unsupported__':activeEffect()?.id;activeEffects.set(effectKey(),selected===id?null:id);revision++;syncEffect();}
  function removeEffect(id){const layer=effectSettings();if(!layer)return;stop();layer.effects=layer.effects.filter(e=>e.id!==id);if(activeEffects.get(effectKey())===id)activeEffects.set(effectKey(),null);changed();syncEffect();}

  let effectPreviewMode='bpm',notePreviewFrame=0,noteLoopStart=0,manualTriggerIndex=-1;
  let previewKind='source',sourcePlaying=false,starting=false,manualPlaying=false,heldElapsed=null,bpmStart=0,playEpoch=0;
  let lastCommittedKey=null,cacheStatusTime=0,cacheProgress=null;
  const transport=createPreviewTransport({defaultPauseBehavior:startup.get().project.pause_behavior,current:()=>current(),fps:()=>projectFps,toast:s=>toast(s),onBindingChanged:a=>changed(a),onDiscontinuity:()=>{revision++;},onModeChanged:refreshPlaybackLayout,onStop:()=>{starting=false;playing=false;manualPlaying=false;sourcePlaying=false;playEpoch++;sourceAudio?.pause();renderer?.cancelPrepare();cacheProgress=null;}});
  $('project-fps').value=projectFps;$('bpm').value=startup.get().project.bpm;$('audio-volume').value=startup.get().project.volume;$('audio-volume').oninput();$('cache-budget').value=startup.get().project.cache_budget_mib;
  const geometry=createGeometryEditor({current,changed,stop,getKind:()=>previewKind,onCompoundChange:()=>{syncEffect();motionPresetUI.sync();},onLayout:()=>{revision++;}});
  const effectPicker=createEffectPicker({settings:effectSettings,target:()=>effectTarget,active:activeEffect,onActivate:activateEffect,onRemove:removeEffect,onReset:id=>{const e=effectSettings()?.effects.find(e=>e.id===id);if(!e)return;stop();e.params=StartupDefaults.effect(startup.get(),effectTarget,e.type,projectFps,e.id).params;changed();syncEffect();},onSelect:selectEffect,curve:()=>preferredCurve().control_points,unsupportedActive:()=>activeEffects.get(effectKey())==='__unsupported__'});
  const coverage=createCoverageIndicator({current,getKind:()=>previewKind,fps:()=>projectFps});
  const strokeRenderer=createStrokeRenderer();
  const pixelRenderer=createPixelRenderer(message=>toast(message));
  const strokeEditor=createStrokeEditor({current,changed,toast,applyAll:color=>{for(const a of assets){a.settings.geometry.frame.stroke.color=clone(color);a.saved=false;}revision++;setStatus();renderList();toast('描边颜色已应用于全部 '+assets.length+' 个素材');}});
  function setSidebar(kind){for(const name of ['project','materials']){const active=name===kind;$(name+'-tab').setAttribute('aria-selected',String(active));$(name+'-tab').tabIndex=active?0:-1;$(name+'-panel').hidden=!active;}}
  for(const name of ['project','materials']){$(name+'-tab').onclick=()=>setSidebar(name);$(name+'-tab').onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();const other=name==='project'?'materials':'project';setSidebar(other);$(other+'-tab').focus();}};}

  const uuid=()=>globalThis.crypto?.randomUUID?.()||'material-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
  function toast(s){$('toast').textContent=s;$('toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('visible'),3600);}
  function preferredCurve(){return clone(CurveCatalog.motion);}
  curveEditor=createCurveEditor({getCurve:()=>activeMotion()?.curve||null,getPresets:()=>presets,getContext:()=>[effectKey(),activeEffect()?.id].join(':'),onChange:c=>{if(activeMotion()){activeMotion().curve=c;changed();}},toast});
  installResetControls({selectedFrame:geometry.selectedFrame,defaults:()=>startup.get(),current,effectSettings,fps:()=>projectFps,stop,changed,sync:()=>{syncEffect();geometry.sync();strokeEditor.sync();}});
  const motionPresetUI=createMotionPresetUI({current:()=>{
    const asset=current();
    return motionPart()?{id:effectKey(),settings:{...asset.settings,compound_frame:undefined,frame_effect:effectSettings()}}:asset;
  },target:()=>effectTarget,fps:()=>projectFps,uuid,toast,onLibraryChange:removed=>presetFiles?.changed(removed),folderName:()=>presetFiles?.folderName(),onApply:settings=>{stop();if(motionPart()){
    if(settings.frame_effect.effects.some(e=>e.type==='opacity'))throw Error('描边不透明度预设请导入到组合整体');
    motionPart().motion=settings.frame_effect;
  }else current().settings=settings;activeEffects.delete(effectKey());effectPicker.close();changed();syncEffect();}});
  presetFiles=createPresetFileUI({defaults:startup,motion:motionPresetUI,toast});
  function newSettings(){const s=StartupDefaults.settings(startup.get(),projectFps);s.playback=C.toProject(s.playback,projectFps);return s;}
  function initializeNewFrame(a){if(!a.defaultFrame)return;StartupDefaults.applyFrame(a.settings.geometry,a.defaultFrame,a.source.width,a.source.height);delete a.defaultFrame;}
  function saveDefaults(){try{const data=StartupDefaults.capture(startup.get(),assets,{fps:projectFps,project:{bpm:Number($('bpm').value),volume:Number($('audio-volume').value),pause_behavior:transport.exportState().pause_behavior,cache_budget_mib:Number($('cache-budget').value)}});if(startup.save(data))toast('已保存为默认值，不会修改现有素材或自动添加动效。');}catch(e){toast('无法保存默认值：'+e.message);}}
  $('defaults-save').onclick=saveDefaults;
  $('defaults-export').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(startup.get(),null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='ytpmv-defaults.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);$('defaults-menu').open=false;};
  $('defaults-import').onclick=()=>{$('defaults-file').click();$('defaults-menu').open=false;};
  $('defaults-file').onchange=async()=>{const input=$('defaults-file'),file=input.files[0];input.value='';if(!file)return;try{if(file.size>131072)throw Error('默认配置超过 128 KB');const text=await file.text(),document=JSON.parse(text);let data;if(document.format===PresetFormat.FORMAT){const decoded=PresetFormat.decode(document);if(decoded.length!==1||decoded[0].kind!=='defaults')throw Error('请选择默认值文件；动效预设请使用导入预设文件');data=decoded[0].payload;}else data=startup.parse(text);if(startup.save(data))toast('默认配置已导入；已有工程不变，新页面和后续添加使用新默认值。');}catch(e){toast('导入默认配置失败：'+e.message);}};
  $('defaults-factory').onclick=()=>{if(confirm('恢复出厂默认值？当前工程和已保存的预设不受影响。')&&startup.save(startup.factory()))toast('已恢复出厂默认值；当前工程未改动。');$('defaults-menu').open=false;};
  function selectEffect(type){if(!current())return;if(effectTarget==='frame'&&['blur','flash'].includes(type))return;stop();const layer=effectSettings();if(type==='auto'){layer.effects=[];activeEffects.delete(effectKey());}else{if(layer.effects.length>=32){toast('每层最多添加 32 个动效');return;}const e=StartupDefaults.effect(startup.get(),effectTarget,type,projectFps,uuid());layer.effects.push(e);activeEffects.set(effectKey(),e.id);}changed();syncEffect();}
  $('curve-sync-all').onclick=()=>{const a=current(),curve=activeMotion()?.curve;if(!a||!curve)return;let count=0;for(const layer of [a.settings,a.settings.frame_effect,...(a.settings.compound_frame?.parts||[]).map(p=>p.motion)])for(const e of layer?.effects||[]){e.params.curve=clone(curve);count++;}changed();curveEditor.sync();toast('曲线已同步到当前素材的 '+count+' 个动效（含素材框动效）');};
  $('scale-lock').onclick=()=>{if(activeEffect()?.type!=='scale')return;stop();const m=F.migrateScale(activeMotion());m.locked=!m.locked;m.y_start=m.start;m.y_end=m.end;changed();syncEffect();};
  const transientInputs=[...['start','end'].map(edge=>['scale-y-'+edge,'scale','y_'+edge,100]),...['start','end'].map(edge=>['opacity-'+edge,'opacity',edge,1]),['shake-amplitude','shake','amplitude_px',1],['shake-frequency','shake','frequency_hz',1],['blur-x','blur','x_px',1],['blur-y','blur','y_px',1],['flash-exposure','flash','exposure_ev',1],['flash-amount','flash','offset',100]];
  $('compound-motion').onchange=()=>{stop();effectPicker.close();motionPresetUI.sync();revision++;syncEffect();};
  $('shape-motion-mode').onchange=()=>{
    const stack=current()?.settings.compound_frame;
    if(!stack)return;
    stop();effectPicker.close();stack.motion_mode=$('shape-motion-mode').value;
    changed();syncEffect();motionPresetUI.sync();
  };
  function syncFrameTargets(stack){
    const mode=$('shape-motion-mode'),target=$('compound-motion');
    $('compound-motion-row').hidden=effectTarget!=='frame'||!(stack?.parts.length>1);
    if(!stack)return;
    const legacy=stack.motion_mode==='legacy-combined';
    if(legacy && !mode.querySelector('[value=legacy-combined]'))mode.add(new Option('沿用旧版叠加','legacy-combined'));
    if(!legacy)mode.querySelector('[value=legacy-combined]')?.remove();
    mode.value=stack.motion_mode;
    $('shape-motion-target').hidden=stack.motion_mode==='group';
    const key=JSON.stringify([legacy,...stack.parts.map(p=>p.id)]);
    if(target.dataset.parts!==key){
      const previous=target.value;
      target.replaceChildren();
      if(legacy)target.add(new Option('整体','group'));
      for(const part of stack.parts)target.add(new Option('形状 '+part.id,String(part.id)));
      if(Array.from(target.options).some(o=>o.value===previous))target.value=previous;
      target.dataset.parts=key;
    }
  }
  function syncEffect(){
    const a=current();
    syncFrameTargets(a?.settings.compound_frame);
    effectPicker.sync();
    document.querySelector('[data-effect=opacity]').hidden=!!motionPart();
    if(motionPart())$('pixel-category-title').hidden=true;
    if(!a)return;const s=effectSettings(),m=activeMotion();
    $('flip').checked=s.flip.enabled;$('flip-y').checked=!!s.flip.vertical_enabled;$('note-rotation').checked=!!s.rotation?.enabled;$('note-rotation-row').hidden=!s.rotation?.enabled;$('note-rotation-angle').value=+(s.rotation?.angle_deg??90).toFixed(2);$('curve-sync-all').disabled=!m;$('four-step-flip').checked=!!s.flip.four_step_enabled;$('flip').disabled=$('flip-y').disabled=!!s.flip.four_step_enabled;$('ping-pong-row').hidden=effectTarget==='frame';$('ping-pong').checked=!!a.settings.playback.alternate_direction;$('ping-pong').disabled=a.kind!=='video';
    if(!m)return;
    if(activeEffect().type==='scale'){F.migrateScale(m);$('scale-lock').setAttribute('aria-pressed',String(m.locked));$('scale-lock-label').textContent=m.locked?'已锁定':'未锁定';$('scale-lock').querySelector('.lock-shackle').setAttribute('d',m.locked?'M8 10V7a4 4 0 0 1 8 0v3':'M8 10V7a4 4 0 0 1 8 0');$('scale-y-values').hidden=m.locked;for(const edge of ['start','end']){$('scale-'+edge+'-label').textContent=(m.locked?'':'X ')+(edge==='start'?'起始缩放':'结束缩放');$('scale-y-'+edge).value=m['y_'+edge]*100;$('scale-y-'+edge+'-number').value=+(m['y_'+edge]*100).toFixed(2);}}
    if(activeEffect().type==='opacity')for(const edge of ['start','end']){$('opacity-'+edge).value=m[edge];$('opacity-'+edge+'-number').value=+m[edge].toFixed(2);}
    if(activeEffect().type==='scale')for(const prefix of ['start','end']){$(prefix+'-number').value=+(m[prefix]*100).toFixed(2);$(prefix+'-scale').value=+(m[prefix]*100).toFixed(2);}
    for(const id of ['duration','duration-number']){$(id).max=Math.max(projectFps*3,m.duration_frames);$(id).value=m.duration_frames;}
    if(activeEffect().type==='translate')for(const axis of ['x','y'])for(const edge of ['start','end']){const id='translate-'+axis+'-'+edge,range=$(id),limit=(axis==='x'?a.source.width:a.source.height)||960;range.min=-limit;range.max=limit;range.value=m[axis+'_'+edge+'_px'];$(id+'-number').value=+m[axis+'_'+edge+'_px'].toFixed(2);}
    if(activeEffect().type==='rotate')for(const edge of ['start','end']){$('rotate-'+edge).value=m[edge+'_deg'];$('rotate-'+edge+'-number').value=+m[edge+'_deg'].toFixed(2);}
    if(activeEffect().type==='flash'){const legacy=m.offset_mode==='white-mix-srgb';for(const id of ['flash-amount','flash-amount-number'])$(id).min=legacy?0:-100;$('flash-amount').title=legacy?'旧配置兼容：与白色混合':'在线性光空间增加或减少亮度；100% 对应 +1';}
    for(const [id,type,key,mult] of transientInputs)if(activeEffect().type===type){$(id).value=m[key]*mult;$(id+'-number').value=+(m[key]*mult).toFixed(2);}
    curveEditor.sync();
  }
  function changed(a=current()){revision++;syncEffectTimeline();coverage.invalidate();if(!a)return;if(a===current()&&previewKind!=='source')geometry.layout();a.saved=false;setStatus();renderList();}
  function setStatus(){$('preview-limits').hidden=!X.incomplete(current()?.settings);$('save-state').textContent=current()?(current().saved?'已保存 · 本次会话':'未保存修改'):'尚未选择';}
  function renderList(){
    $('asset-count').textContent=assets.length+' 个';$('asset-list').replaceChildren();
    for(const a of assets){const wrap=document.createElement('div'),button=document.createElement('button');button.className='asset-item'+(a.id===selected?' selected':'');button.style.width='100%';button.setAttribute('aria-pressed',String(a.id===selected));const thumb=document.createElement('span');thumb.className='asset-thumb';if(a.url&&a.kind==='image'){const img=document.createElement('img');img.src=a.url;img.alt='';thumb.append(img);}else thumb.textContent=a.kind==='video'?'▷':'◇';const text=document.createElement('span');text.className='asset-meta';const title=document.createElement('strong');title.textContent=a.settings.name;const detail=document.createElement('small');detail.textContent=!a.url?'待关联原文件':(a.saved?'● 已保存':'○ 待保存')+' · '+(a.kind==='video'?'视频':'图片');text.append(title,detail);button.append(thumb,text);button.onclick=()=>select(a.id);wrap.dataset.assetId=a.id;wrap.className='asset-entry';const row=document.createElement('div');row.className='asset-row';const handle=document.createElement('button');handle.type='button';handle.className='asset-drag-handle';handle.textContent='⠿';handle.draggable=true;handle.title='拖动排序；也可用上下方向键';handle.setAttribute('aria-label','排序：'+a.settings.name);handle.ondragstart=e=>{e.dataTransfer.setData('application/x-ytpmv-material',a.id);e.dataTransfer.effectAllowed='move';};handle.onkeydown=e=>{if(!['ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();const i=assets.indexOf(a),j=i+(e.key==='ArrowUp'?-1:1);if(j<0||j>=assets.length)return;assets.splice(i,1);assets.splice(j,0,a);assets.forEach(x=>x.saved=false);setStatus();renderList();$('asset-list').children[j].querySelector('.asset-drag-handle').focus();};wrap.ondragover=e=>{if(!Array.from(e.dataTransfer.types).includes('application/x-ytpmv-material'))return;e.preventDefault();e.stopPropagation();const before=e.clientY<row.getBoundingClientRect().top+row.offsetHeight/2;wrap.dataset.drop=before?'before':'after';e.dataTransfer.dropEffect='move';};wrap.ondragleave=()=>delete wrap.dataset.drop;wrap.ondrop=e=>{const id=e.dataTransfer.getData('application/x-ytpmv-material');if(!id)return;e.preventDefault();e.stopPropagation();const from=assets.findIndex(x=>x.id===id),before=wrap.dataset.drop==='before';delete wrap.dataset.drop;if(from<0||id===a.id)return;const moved=assets.splice(from,1)[0],to=assets.indexOf(a)+(before?0:1);assets.splice(to,0,moved);assets.forEach(x=>x.saved=false);setStatus();renderList();};handle.ondragend=()=>{for(const el of $('asset-list').children)delete el.dataset.drop;};row.append(handle,button);wrap.append(row);
      if(a.id===selected){const actions=document.createElement('div');actions.className='asset-actions';const relink=document.createElement('button');relink.textContent='关联 / 更换';relink.onclick=()=>$('relink-input').click();const remove=document.createElement('button');remove.textContent='移除';remove.onclick=()=>removeAsset(a.id);const duplicate=document.createElement('button');duplicate.textContent='复制';duplicate.onclick=()=>duplicateAsset(a);actions.append(relink,duplicate,remove);wrap.append(actions);}
      $('asset-list').append(wrap);
    }
  }
  function stop(){transport.pause();}
  function cleanupPreview(){CompoundRenderer.hide();stop();notePreviewFrame=0;manualTriggerIndex=-1;pixelRenderer.reset();renderer?.dispose();renderer=null;if(video){video.pause();video.removeAttribute('src');video.load();}if(sourceAudio){sourceAudio.removeAttribute('src');sourceAudio.load();}sourceAudio=null;video=null;canvas=null;media=null;proxy=false;lastNote=null;noteIndex=-1;heldElapsed=null;sourceFrame=0;revision++;if(stillURL)URL.revokeObjectURL(stillURL);stillURL=null;$('material-content').replaceChildren();$('material-content').style.transform='none';$('material-window').style.visibility='visible';$('material-window').style.transform='none';strokeRenderer.hide();$('frame-compensator').style.transform='none';$('clip-error').hidden=true;$('video-toggle').disabled=true;}
  function select(id){cleanupPreview();delete $('compound-motion').dataset.parts;$('compound-motion').value='';selected=id;const a=current();renderList();setStatus();$('export-track-btn').disabled=!a;$('export-video-btn').disabled=!a;$('effect-controls').disabled=!a;$('material-details').disabled=!a;$('rename-material').disabled=!a;$('material-name').hidden=true;$('preview-title').hidden=false;$('material-notes').value=a?.settings.notes||'';motionPresetUI.sync();$('empty-state').hidden=!!a;$('material-window').hidden=!a;$('preview-readout').hidden=!a;$('play-btn').disabled=!a?.url;$('trigger-btn').disabled=!a?.url;$('video-controls').hidden=true;$('clip-end-behavior').disabled=true;$('still-mode').disabled=true;$('live-mode').classList.add('active');$('still-mode').classList.remove('active');$('still-mode').textContent='截取当前帧';transport.bindCurrent();setTab(previewKind);
    geometry.reset();effectPicker.close();if(!a){$('preview-title').textContent='素材预览';return;}
    const s=a.settings;$('preview-title').textContent=s.name;$('material-name').value=s.name;$('preview-title').title=a.source.filename;
    for(const [prefix,key,mult] of [['start','start',100],['end','end',100]]){$(prefix+'-number').value=+(s.scale[key]*mult).toFixed(2);$(prefix+'-scale').value=Math.round(s.scale[key]*mult);}
    $('duration').value=s.scale.duration_frames;$('duration-number').value=s.scale.duration_frames;geometry.sync();$('flip').checked=s.flip.enabled;
    syncEffect();strokeEditor.sync();coverage.invalidate();
    if(!a.url){const hint=document.createElement('div');hint.style.cssText='padding:25px;text-align:center;color:#a9b4bd;font-size:12px;line-height:2';hint.textContent='配置已载入。请点击左侧「关联 / 更换」，选择原素材：'+a.source.filename;$('material-content').append(hint);return;}
    media=document.createElement(a.kind==='video'?'video':'img');const target=media;target.style.objectFit='fill';target.onerror=()=>{if(media===target||video===target){toast('浏览器无法读取这个素材。视频请尝试 H.264 编码的 MP4，图片请尝试 PNG 或 JPEG。');$('play-btn').disabled=true;$('trigger-btn').disabled=true;}};
    if(a.kind==='video'){
      video=target;target.className='decoder';target.muted=true;target.loop=false;target.playsInline=true;target.preload='auto';canvas=document.createElement('canvas');canvas.style.objectFit='fill';media=canvas;$('material-content').append(canvas);
      sourceAudio=new Audio(a.url);sourceAudio.preload='auto';sourceAudio.volume=Number($('audio-volume').value)/100;
      $('video-controls').hidden=false;
      target.onloadedmetadata=()=>{if(video!==target)return;a.source.width=target.videoWidth;a.source.height=target.videoHeight;a.source.duration_seconds=Math.min(target.duration,a.timing?.duration??Infinity);initializeNewFrame(a);const p=s.playback;try{const b=F.bounds(p,clipDuration(),projectFps);sourceFrame=p.rate<0?b.last:b.start;}catch{sourceFrame=0;}syncClipControls();geometry.sync();syncEffect();coverage.invalidate();transport.refresh();};
      target.onloadeddata=()=>{if(video!==target||renderer)return;$('still-mode').disabled=false;renderer=createFrameRenderer(target,canvas,commitFrame,e=>{stop();toast(e.message);},{budgetMiB:Number($('cache-budget').value),timeline:()=>a.timing,timingReady:()=>C.inspect(a.file)});syncClipControls();revision++;};
    }
    else target.onload=()=>{if(media!==target)return;a.source.width=target.naturalWidth;a.source.height=target.naturalHeight;initializeNewFrame(a);geometry.sync();syncEffect();coverage.invalidate();revision++;};
    target.src=a.url;$('material-content').append(target);
  }
  function kindOf(file){if(file.type.startsWith('image/'))return'image';if(file.type.startsWith('video/'))return'video';const ext=file.name.split('.').pop().toLowerCase();if(['mp4','webm','mov','m4v','mkv','avi'].includes(ext))return'video';if(['png','jpg','jpeg','webp','gif','avif','bmp','svg'].includes(ext))return'image';return null;}
  // Bound simultaneous decoders and packet scans. Shared files need only one scan.
  const inspections=new WeakMap(),queue=[];
  let activeInspections=0;
  function pump(){
    while(activeInspections<3&&queue.length){
      activeInspections++;
      queue.shift()().finally(()=>{activeInspections--;pump();});
    }
  }
  function dimensions(file,kind){
    return new Promise((resolve,reject)=>{
      const isVideo=kind==='video',element=document.createElement(isVideo?'video':'img'),url=URL.createObjectURL(file);
      const timeout=setTimeout(()=>finish('读取素材超时'),30000);
      function finish(error){
        const width=isVideo?element.videoWidth:element.naturalWidth,height=isVideo?element.videoHeight:element.naturalHeight;
        clearTimeout(timeout);element.onload=element.onloadeddata=element.onerror=null;
        element.removeAttribute('src');if(isVideo)element.load();URL.revokeObjectURL(url);
        if(error||!width||!height)reject(Error(error||'素材尺寸无效'));
        else resolve({width,height});
      }
      if(isVideo){element.preload='auto';element.muted=true;element.onloadeddata=()=>finish();}
      else element.onload=()=>finish();
      element.onerror=()=>finish('浏览器无法读取这个素材，请检查文件或编码');
      element.src=url;
    });
  }
  function inspectFile(file,kind){
    if(inspections.has(file))return inspections.get(file);
    const task=new Promise((resolve,reject)=>{
      queue.push(async()=>{
        try{
          const source={filename:file.name,mime_type:file.type,size_bytes:file.size,last_modified:file.lastModified,kind,...await dimensions(file,kind)};
          const timing=kind==='video'?await C.inspect(file):null;
          if(timing)Object.assign(source,{duration_seconds:timing.duration,frame_count:timing.frameCount,average_frame_rate:timing.averageFps,nominal_frame_rate:timing.nominalFps,frame_rate_mode:timing.constant?'cfr':'vfr'});
          resolve({source,timing});
        }catch(e){inspections.delete(file);reject(e);}
      });
      pump();
    });
    inspections.set(file,task);return task;
  }
  function prepareNew(a,file){
    const kind=kindOf(file);
    Object.assign(a,{file,kind,url:URL.createObjectURL(file),source:{filename:file.name,kind},loadError:null});
    a.loading=inspectFile(file,kind).then(({source,timing})=>{
      if(a.file!==file||!assets.includes(a))return;
      Object.assign(a,{source:{...a.source,...source},timing});initializeNewFrame(a);
      if(a===current()){syncClipControls();geometry.sync();syncEffectTimeline();coverage.invalidate();revision++;}
    }).catch(e=>{
      if(a.file!==file||!assets.includes(a))return;
      a.loadError=e.message;toast(file.name+'：'+e.message);
    }).finally(()=>{if(a.file===file)a.loading=null;});
  }
  async function replaceFile(a,file,folder=false){
    const kind=kindOf(file);
    if(!kind)throw Error('请选择图片或视频');
    if(folder&&kind!==a.kind)throw Error('文件类型与原素材不一致');
    const pending=a.replacement=inspectFile(file,kind);
    try{
      const {source,timing}=await pending;
      if(a.replacement!==pending||!assets.includes(a))return false;
      const old=a.url,next={...source};
      if(folder)next.relative_path=X.pathOf(file);
      Object.assign(a,{file,kind,url:URL.createObjectURL(file),source:next,timing,loading:null,loadError:null});
      if(!folder)a.saved=false;
      initializeNewFrame(a);
      if(a===current())select(a.id);
      if(old)URL.revokeObjectURL(old);
      return true;
    }catch(e){
      if(a.replacement!==pending||!assets.includes(a))return false;
      throw e;
    }finally{if(a.replacement===pending)a.replacement=null;}
  }
  function addFiles(files){let first;for(const file of files){if(assets.length>=500){toast('当前项目已达到 500 份素材上限，其余文件未添加');break;}if(!kindOf(file)){toast('已跳过不支持的文件：'+file.name);continue;}const a={id:uuid(),settings:newSettings(),defaultFrame:clone(startup.get().frame.appearance),saved:false};prepareNew(a,file);a.settings.name=file.name.replace(/\.[^.]+$/,'');assets.push(a);first??=a.id;}if(first){setTab('source');select(first);setSidebar('materials');return current();}}
  function duplicateAsset(a){if(assets.length>=500){toast('当前项目已达到 500 份素材上限');return;}const b={id:uuid(),settings:clone(a.settings),source:clone(a.source),kind:a.kind,url:null,saved:false};if(a.file){prepareNew(b,a.file);b.source=clone(a.source);}if(a.defaultFrame)b.defaultFrame=clone(a.defaultFrame);b.settings.name+=' 副本';assets.splice(assets.indexOf(a)+1,0,b);projectContext.copies??={};projectContext.copies[b.id]=a.id;setTab('source');select(b.id);toast('已完整复制素材设置');}
  function removeAsset(id){const i=assets.findIndex(a=>a.id===id);if(i<0)return;const a=assets[i];if(a.id===selected)cleanupPreview();if(a.url)URL.revokeObjectURL(a.url);assets.splice(i,1);select(assets[Math.min(i,assets.length-1)]?.id||null);}
  function clipDuration(){return Math.min(video?.duration??Infinity,current()?.timing?.duration??Infinity);}
  function validClip(){try{if(video&&video.readyState>=1)F.bounds(current().settings.playback,clipDuration(),projectFps);else if(video)return false;$('clip-error').hidden=true;return true;}catch(e){$('clip-error').hidden=false;$('clip-error').textContent=e.message;return false;}}
  function syncClipControls(){
    const a=current();if(!a||!video||!Number.isFinite(clipDuration()))return;
    const p=a.settings.playback;$('clip-rate').value=p.rate;
    const controls=['video-seek','clip-end','clip-start-number','clip-end-number'];for(const id of controls)$(id).disabled=false;
    $('clip-end-behavior').value=p.end_behavior;
    try{
      const b=F.bounds(p,clipDuration(),projectFps);renderer?.setClip(b.start,b.end,projectFps,p);
      const v=C.display(p,clipDuration(),projectFps,a.timing);for(const id of controls)$(id).max=v.total-1;
      $('video-seek').value=$('clip-start-number').value=v.start;$('clip-end').value=$('clip-end-number').value=v.end;
      syncEffectTimeline();
      $('clip-length').textContent='选段 '+v.length+' 帧';$('clip-length').title=`${p.rate<0?'倒放：从原片末尾向开头选段；':'正放：从原片开头向末尾选段；'}完整素材按当前速度占 ${v.total} 个项目帧；项目 ${projectFps} fps；起止相同表示冻结该帧。`;
      $('clip-range').style.setProperty('--clip-start',100*v.start/Math.max(1,v.total-1)+'%');$('clip-range').style.setProperty('--clip-end',100*v.end/Math.max(1,v.total-1)+'%');
    }catch(e){const total=C.count(clipDuration(),projectFps,p.rate);for(const id of controls)$(id).max=total-1;$('clip-length').textContent='—';$('clip-error').hidden=false;$('clip-error').textContent=e.message;}
  }

  function setTab(kind){motionPresetUI.close();$('export-track-btn').hidden=kind!=='sync';$('export-video-btn').hidden=kind!=='sync';
    stop();effectPicker.close();if(kind==='effects'&&previewKind!==kind){notePreviewFrame=0;heldElapsed=0;noteIndex=0;manualTriggerIndex=-1;}previewKind=kind;revision++;
    for(const name of ['source','effects','sync']){const active=name===kind;$(name+'-tab').setAttribute('aria-selected',String(active));$(name+'-tab').tabIndex=active?0:-1;}
    $('source-panel').hidden=kind!=='source';$('effects-tab-panel').hidden=kind!=='effects';$('sync-tab-panel').hidden=kind!=='sync';
    $('source-settings').hidden=kind!=='source';$('sync-settings').hidden=kind==='source';$('settings-title').textContent=kind==='source'?'素材变换':'动效设置';
    $('video-toggle').hidden=kind!=='source';$('clip-policy').hidden=kind!=='source';$('play-btn').hidden=kind==='source';
    if(kind!=='source')transport.setMode(kind==='sync'?'midi':'bpm');
    geometry.closePicker();geometry.sync();refreshPlaybackLayout();coverage.invalidate();
  }
  function noteRange(){
    const a=current(),duration=clipDuration();
    let length=0;
    if(video&&a&&Number.isFinite(duration)){
      try{length=C.display(a.settings.playback,duration,projectFps,a.timing).length;}
      catch{/* Invalid or pending metadata is reported by syncClipControls. */}
    }
    return NotePreview.range(a?.settings,length);
  }
  function syncEffectTimeline(frame=notePreviewFrame){
    const a=current(),{last,period}=noteRange();notePreviewFrame=NotePreview.clamp(frame,last);if(previewKind==='effects'&&!playing&&!manualPlaying&&heldElapsed!==null)heldElapsed=NotePreview.clamp(heldElapsed,last);
    for(const id of ['effect-seek','effect-frame-number']){$(id).max=last;$(id).disabled=!a?.url;if(document.activeElement!==$(id)||id==='effect-seek')$(id).value=notePreviewFrame;}
    $('effect-time').textContent=period>last?'第 '+notePreviewFrame+' 帧 · 共 '+period+' 帧':last?notePreviewFrame+' / '+last+' 帧':'第 0 帧';
  }
  function seekEffect(value){const a=current(),n=Number(value);if(!a||previewKind!=='effects'||value===''||!Number.isInteger(n))return;stop();notePreviewFrame=NotePreview.clamp(n,noteRange().last);heldElapsed=notePreviewFrame;noteIndex=0;manualTriggerIndex=-1;revision++;syncEffectTimeline();}
  $('effect-seek').oninput=()=>seekEffect($('effect-seek').value);$('effect-seek').onpointerdown=()=>{if(previewKind==='effects')stop();};
  $('effect-frame-number').oninput=()=>seekEffect($('effect-frame-number').value);$('effect-frame-number').onchange=()=>{seekEffect($('effect-frame-number').value);$('effect-frame-number').value=notePreviewFrame;};
  $('effect-preview-mode').onchange=()=>{stop();effectPreviewMode=$('effect-preview-mode').value;notePreviewFrame=0;heldElapsed=0;noteIndex=0;manualTriggerIndex=-1;revision++;refreshPlaybackLayout();};
  function refreshPlayButton(){$('play-btn').textContent=starting?'Ⅱ 取消启动':previewKind==='effects'?(playing?'Ⅱ 暂停循环':'▶ 循环播放'):(playing?'Ⅱ 暂停对轨':'▶ 播放对轨');}
  function refreshPlaybackLayout(){
    refreshPlayButton();
    $('trigger-group').hidden=previewKind!=='effects';$('bpm-label').hidden=previewKind!=='effects';
    $('effect-preview-mode').hidden=previewKind!=='effects';$('effect-timeline').hidden=previewKind!=='effects';$('bpm-label').hidden=previewKind!=='effects'||effectPreviewMode!=='bpm';syncEffectTimeline();
    $('pause-behavior').hidden=previewKind!=='sync';$('audio-timeline').hidden=previewKind!=='sync';
  }
  function setEffectTab(kind){effectPicker.close();effectTarget=kind;motionPresetUI.sync();$(kind+'-effect-panel').append($('effect-controls'));revision++;syncEffect();for(const name of ['material','frame']){const active=name===kind;$(name+'-effect-tab').setAttribute('aria-selected',String(active));$(name+'-effect-tab').tabIndex=active?0:-1;$(name+'-effect-panel').hidden=!active;}}
  for(const name of ['material','frame']){$(name+'-effect-tab').onclick=()=>setEffectTab(name);$(name+'-effect-tab').onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();const other=name==='material'?'frame':'material';setEffectTab(other);$(other+'-effect-tab').focus();}};}
  const tabs=['source','effects','sync'];
  for(const [i,name] of tabs.entries()){$(name+'-tab').onclick=()=>setTab(name);$(name+'-tab').onkeydown=e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?2:(i+(e.key==='ArrowRight'?1:2))%3;setTab(tabs[next]);$(tabs[next]+'-tab').focus();}};}
  setTab('source');
  function showLive(){if(!video)return;proxy=false;$('material-content').querySelector('img')?.remove();canvas.hidden=false;media=canvas;canvas.style.objectFit='fill';$('live-mode').classList.add('active');$('still-mode').classList.remove('active');$('still-mode').textContent='截取当前帧';revision++;}
  async function preparePreview(epoch){
    const active=renderer;if(!active||proxy)return true;
    const b=F.bounds(current().settings.playback,clipDuration(),projectFps);
    try{
      await active.prepare(b.start,b.end,projectFps,p=>{if(epoch===playEpoch)cacheProgress=p;},{...current().settings.playback,alternate_direction:previewKind!=='source'&&current().settings.playback.alternate_direction});
      return epoch===playEpoch&&active===renderer;
    }catch(e){if(epoch===playEpoch&&e.name!=='AbortError'){starting=false;toast(e.message);}return false;}
    finally{if(epoch===playEpoch)cacheProgress=null;}
  }
  function updateCacheStatus(){
    const el=$('cache-status'),s=renderer?.stats();$('cache-options').hidden=!video;
    if(!s){el.textContent='';return;}
    el.textContent=proxy?'静帧预览':cacheProgress?`预缓存 ${cacheProgress.done} / ${cacheProgress.target}`:s.total?`${s.full?'已缓存':s.total>s.limit?'部分缓存':'缓存'} ${s.cached} / ${s.total} 帧`:'';
    el.title=`帧缓存约 ${Math.round(s.estimatedMiB)} MiB / ${s.budgetMiB} MiB；取帧均耗时 ${s.misses?(s.decodeMs/s.misses).toFixed(2):0} ms。`+(s.total>s.limit?'所选片段超过预算，优先预缓存片段起点与终点；其余边播边读。可增加预算、缩短选段或截取当前帧。':'第一次播放前缓存选段，再次播放复用；切换素材释放缓存。');
  }
  $('cache-budget').onchange=()=>{stop();renderer?.setBudget(Number($('cache-budget').value));updateCacheStatus();};
  $('play-btn').onclick=async()=>{if(playing||starting){transport.pause({user:true});return;}if(!validClip())return;setTab(previewKind);const epoch=playEpoch;starting=true;
    if(!await preparePreview(epoch))return;
    if(epoch!==playEpoch)return;if(transport.mode()==='midi'){if(await transport.play()&&epoch===playEpoch)playing=true;if(epoch===playEpoch)starting=false;return;}starting=false;playing=true;bpmStart=performance.now();if(effectPreviewMode==='note'){noteLoopStart=notePreviewFrame;noteIndex=0;heldElapsed=notePreviewFrame;}else{noteIndex=-1;heldElapsed=null;}};
  $('trigger-btn').onclick=async()=>{if(!validClip())return;setTab('effects');const epoch=playEpoch;starting=true;if(!await preparePreview(epoch)||epoch!==playEpoch)return;starting=false;noteIndex=++manualTriggerIndex;lastNote=performance.now();manualPlaying=true;heldElapsed=0;};
  $('bpm').onchange=()=>{const n=Number($('bpm').value);$('bpm').value=Number.isFinite(n)?Math.max(20,Math.min(300,n)):120;bpmStart=performance.now();noteIndex=-1;heldElapsed=null;revision++;};
  PreviewControls.installSpacePlayback(window,()=>{
    const button=$(previewKind==='source'?'video-toggle':'play-btn');if(!button.disabled)button.click();
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  function sourceReadout(frame){const a=current();if(!a||!Number.isFinite(frame))return '';const p=a.settings.playback,n=Math.max(0,Math.floor(frame/Math.abs(p.rate)+1e-7));return '第 '+(p.rate<0&&Number.isFinite(clipDuration())?C.count(clipDuration(),projectFps,p.rate)-1-n:n)+' 帧';}
  function commitFrame(state,present=()=>{}){
    const a=current();if(!a||state.epoch!==revision||state.key===lastCommittedKey)return;lastCommittedKey=state.key;present();const sample=state.effect,el=$('material-content');
    const win=$('material-window'),frameSample=a.settings.geometry.frame.mode==='unsupported'?{scale:1,mirror:1,translateX:0}:(state.frameEffect||{scale:1,mirror:1,translateX:0}),bounds=G.rect(a.settings.geometry,a.source.width||960,a.source.height||540);
    const kFrame=geometry.getLayout().k,pivot=(a.settings.geometry.frame.anchor||[.5,.5]).map((v,i)=>v*(i?bounds.h:bounds.w)),frameMatrix=G.effectMatrix(pivot,frameSample,a.settings.geometry.options_pivot==='frame-center'?[bounds.w/2,bounds.h/2]:null),cssMatrix=m=>'matrix('+m.map((n,i)=>i>3?n*kFrame:n).join(',')+')';
    win.style.transformOrigin='0 0';win.style.transform=cssMatrix(frameMatrix);
    const compensator=$('frame-compensator');compensator.style.transformOrigin='0 0';compensator.style.transform=cssMatrix((frameSample.scaleX===0||frameSample.scaleY===0)?G.identity():G.inverse(frameMatrix));
    win.dataset.rotation=frameSample.rotation||0;win.dataset.mirrorY=frameSample.mirrorY??1;win.dataset.scale=frameSample.scale;win.dataset.translateX=frameSample.translateX||0;win.dataset.translateY=frameSample.translateY||0;win.dataset.noteIndex=state.index;win.dataset.projectFrame=state.projectFrame;
    if(a.settings.compound_frame)strokeRenderer.hide();
    else {CompoundRenderer.hide();strokeRenderer.render(a,frameSample,geometry.getLayout(),state.kind==='source',state.visible);}
    win.style.visibility=state.visible&&frameSample.scaleX!==0&&frameSample.scaleY!==0?'visible':'hidden';const matrix=G.materialMatrix(CompoundFrame.basis(a.settings,a.source.width||960,a.source.height||540),a.source.width||960,a.source.height||540,sample),k=geometry.getLayout().k;el.style.opacity=sample.opacity??1;el.style.transformOrigin='0 0';el.style.transform='matrix('+matrix.map((n,i)=>i>3?n*k:n).join(',')+')';
    if(a.settings.compound_frame)CompoundRenderer.render(a,state,geometry.getLayout());
    el.dataset.rotation=sample.rotation||0;el.dataset.mirrorY=sample.mirrorY??1;el.dataset.projectFrame=state.projectFrame;el.dataset.sourceFrame=state.sourceFrame??'';el.dataset.elapsedFrames=state.elapsedFrames??'';el.dataset.noteIndex=state.index;el.dataset.scale=sample.scale;el.dataset.translateX=sample.translateX||0;el.dataset.translateY=sample.translateY||0;
    pixelRenderer.render(media,state.kind==='source'?[]:sample.pixelEffects,a.source.width||960,a.source.height||540,el);
    if(state.kind==='effects')syncEffectTimeline(state.elapsedFrames??0);
    const activeSample=motionPart()&&state.kind!=='source'?F.sample(effectSettings(),state.elapsedFrames,state.index,projectFps):effectTarget==='frame'&&state.frameEffect?state.frameEffect:sample;
    $('scale-readout').textContent=state.kind==='source'?'原片':(activeEffect()?.type==='translate'?'X '+(activeSample.translateX||0).toFixed(2)+' / Y '+(activeSample.translateY||0).toFixed(2)+' px':activeEffect()?.type==='rotate'?(activeSample.rotation||0).toFixed(2)+'°':activeEffect()?.type==='opacity'?((activeSample.opacity??1)*100).toFixed(2)+'%':activeEffect()?.type==='scale'&&activeMotion()?.locked===false?'X '+(activeSample.scaleX*100).toFixed(2)+' / Y '+(activeSample.scaleY*100).toFixed(2)+'%':(activeSample.scale*100).toFixed(2)+'%');$('note-readout').textContent=state.kind==='source'?sourceReadout(state.sourceFrame):(state.index<0?'等待触发':`第 ${state.index+1} 音 · 第 ${state.projectFrame} 帧`);
    curveEditor.progress(activeEffect()&&state.kind!=='source'?F.sampleEffect(activeEffect(),state.elapsedFrames,state.index,projectFps):activeSample);$('beat-indicator').classList.toggle('lit',state.kind==='effects'&&state.elapsedFrames!==null&&state.elapsedFrames<Math.ceil(projectFps/10));
  }
  function frame(now){if(now-cacheStatusTime>250){cacheStatusTime=now;updateCacheStatus();}const a=current();if(a){
    const clipOK=validClip();$('video-toggle').disabled=!video||!clipOK;$('clip-end-behavior').disabled=!video;$('video-toggle').textContent=sourcePlaying?'Ⅱ 暂停片段':starting&&previewKind==='source'?'Ⅱ 取消启动':'▶ 预览片段';refreshPlayButton();if(!clipOK){$('play-btn').disabled=true;$('trigger-btn').disabled=true;}
    let state={projectFrame:0,index:-1,elapsedFrames:null};
    if(previewKind==='source'){
      if(sourcePlaying&&clipOK){const b=F.bounds(a.settings.playback,clipDuration(),projectFps);const p=a.settings.playback,elapsed=p.rate<0?F.frameAt((performance.now()-sourceStart)/1000,projectFps):F.frameAt(Math.max(0,sourceAudio.currentTime-b.start/projectFps)/(p.rate??1),projectFps),clip=F.clip({...p,alternate_direction:false},elapsed,clipDuration(),projectFps);sourceFrame=clip.sourceFrame;if(!clip.active||elapsed>=Math.round(b.length/Math.abs(p.rate))||(p.rate>0&&sourceAudio.ended)){sourcePlaying=false;sourceAudio.pause();}}
      state={...state,sourceFrame,visible:true,effect:{scale:1,mirror:1,progress:1,eased:1}};
    }else{
      if(transport.mode()==='midi'){state=transport.sample();transport.updatePosition();}
      else if(playing&&effectPreviewMode==='note'){const elapsed=F.frameAt(Math.max(0,now-bpmStart)/1000,projectFps),at=NotePreview.loop(noteLoopStart,elapsed,noteRange().period);state={projectFrame:at,index:0,elapsedFrames:at};}
      else if(playing)state=F.bpm(Number($('bpm').value),F.frameAt(Math.max(0,now-bpmStart)/1000,projectFps),projectFps,a.settings.material_offset_frames);
      else {if(manualPlaying){const {last}=noteRange();heldElapsed=Math.min(last,F.frameAt(Math.max(0,now-lastNote)/1000,projectFps));if(heldElapsed>=last)manualPlaying=false;}if(heldElapsed===null){heldElapsed=notePreviewFrame;noteIndex=0;}state={projectFrame:heldElapsed,index:noteIndex,elapsedFrames:heldElapsed};}
      noteIndex=state.index;heldElapsed=state.elapsedFrames;F.sampleLayers(a.settings,state,projectFps,video&&clipOK?clipDuration():undefined);
    }
    state.fps=projectFps;state.kind=previewKind;state.epoch=revision;state.key=JSON.stringify([revision,previewKind,state.projectFrame,state.sourceFrame,state.index,state.elapsedFrames]);
    if(video&&!proxy){if(renderer&&clipOK)renderer.request(state);}else commitFrame(state);
  }requestAnimationFrame(frame);}
  requestAnimationFrame(frame);
  for(const [range,number,key,mult] of [['start-scale','start-number','start',100],['end-scale','end-number','end',100],['duration','duration-number','duration_frames',1]]){const apply=(value)=>{const a=current();if(!a||!activeMotion())return;const input=$(number),n=Number(value);if(value===''||!Number.isFinite(n)||(key==='duration_frames'&&!Number.isSafeInteger(n))||n<Number(input.min)||n>Number(input.max)){input.value=key==='duration_frames'?activeMotion()[key]:+(activeMotion()[key]*100).toFixed(2);return;}$(range).value=n;input.value=n;activeMotion()[key]=n/mult;if(activeEffect()?.type==='scale'&&activeMotion().locked!==false&&['start','end'].includes(key))activeMotion()['y_'+key]=n/mult;changed();};$(range).oninput=()=>apply($(range).value);$(number).oninput=()=>{const el=$(number),n=Number(el.value);if(el.value!==''&&Number.isFinite(n)&&n>=Number(el.min)&&n<=Number(el.max))apply(el.value);};$(number).onchange=()=>apply($(number).value);}
  function finishRename(cancel=false){const a=current();if($('material-name').hidden)return;const name=$('material-name').value.trim();$('material-name').hidden=true;$('preview-title').hidden=false;if(a&&!cancel&&name&&name!==a.settings.name){a.settings.name=name;$('preview-title').textContent=name;changed();}if(a)$('material-name').value=a.settings.name;}
  $('rename-material').onclick=()=>{if(!current())return;if(!$('material-name').hidden){finishRename();return;}$('material-name').value=current().settings.name;$('preview-title').hidden=true;$('material-name').hidden=false;$('material-name').focus();$('material-name').select();};
  $('material-name').onblur=()=>finishRename();
  $('material-name').onkeydown=e=>{if(e.isComposing||e.keyCode===229)return;if(e.key==='Enter'||e.key==='Escape'){e.preventDefault();finishRename(e.key==='Escape');$('rename-material').focus();}};
  $('material-notes').oninput=()=>{if(current()){current().settings.notes=$('material-notes').value;changed();}};
  for(const [id,key] of [['flip','enabled'],['flip-y','vertical_enabled']])$(id).onchange=()=>{if(current()){effectSettings().flip[key]=$(id).checked;changed();}};
  $('four-step-flip').onchange=()=>{if(!current())return;effectSettings().flip.four_step_enabled=$('four-step-flip').checked;changed();syncEffect();};
  $('ping-pong').onchange=()=>{if(!current())return;stop();current().settings.playback.alternate_direction=$('ping-pong').checked;changed();};
  $('note-rotation').onchange=()=>{if(current()){effectSettings().rotation.enabled=$('note-rotation').checked;$('note-rotation-row').hidden=!$('note-rotation').checked;changed();}};
  $('note-rotation-angle').oninput=()=>{const input=$('note-rotation-angle'),n=Number(input.value);if(current()&&input.value!==''&&Number.isFinite(n)&&Math.abs(n)<=360000){effectSettings().rotation.angle_deg=+n.toFixed(2);changed();}};$('note-rotation-angle').onchange=syncEffect;
  const vectorInputs=[...['x','y'].flatMap(axis=>['start','end'].map(edge=>['translate-'+axis+'-'+edge,'translate',axis+'_'+edge+'_px'])),...['start','end'].map(edge=>['rotate-'+edge,'rotate',edge+'_deg'])];
  for(const [id,type,key] of vectorInputs){const range=$(id),input=$(id+'-number');const apply=value=>{const n=Number(value);if(!current()||activeEffect()?.type!==type||value===''||!Number.isFinite(n)||n<Number(input.min)||n>Number(input.max))return;activeMotion()[key]=n;range.value=n;input.value=n;changed();};range.oninput=()=>apply(range.value);input.oninput=()=>apply(input.value);input.onchange=syncEffect;}

  for(const [id,type,key,mult] of transientInputs){const range=$(id),input=$(id+'-number');const apply=value=>{const n=Number(value);if(!current()||activeEffect()?.type!==type||value===''||!Number.isFinite(n)||n<Number(input.min)||n>Number(input.max))return;activeMotion()[key]=n/mult;range.value=n;input.value=n;changed();};range.oninput=()=>apply(range.value);input.oninput=()=>apply(input.value);input.onchange=syncEffect;}

  function editClip(key,value){
    if(!video)return;const a=current(),n=Number(value),edge=key==='start_frame'?'start':'end';
    try{
      if(value===''||!Number.isSafeInteger(n))return;
      let view;try{view=C.display(a.settings.playback,clipDuration(),projectFps,a.timing);}catch{}if(view&&n===view[edge])return;
      const candidate=C.edit(a.settings.playback,edge,n,clipDuration(),projectFps,a.timing);
      stop();a.settings.playback=candidate;showLive();const b=F.bounds(candidate,clipDuration(),projectFps);sourceFrame=(edge==='start')===(candidate.rate>0)?b.start:b.last;syncClipControls();transport.refresh();changed();
    }catch{}
  }
  for(const [range,number,key] of [['video-seek','clip-start-number','start_frame'],['clip-end','clip-end-number','end_frame']]){$(range).oninput=()=>{editClip(key,$(range).value);syncClipControls();};$(number).oninput=()=>editClip(key,$(number).value);$(number).onchange=()=>{editClip(key,$(number).value);syncClipControls();};}
  function editPlayback(){
    if(!video||!current())return;const rate=Number($('clip-rate').value);
    try{F.validate({...current().settings,playback:{...current().settings.playback,rate}});F.bounds(current().settings.playback,clipDuration(),projectFps);}catch(e){toast(e.message);syncClipControls();return;}
    stop();current().settings.playback=C.rescale(current().settings.playback,Math.abs(current().settings.playback.rate/rate),clipDuration(),projectFps,rate,current().timing);showLive();const b=F.bounds(current().settings.playback,clipDuration(),projectFps);sourceFrame=rate<0?b.end:b.start;syncClipControls();changed();
  }
  $('clip-rate').onchange=editPlayback;
  $('clip-end-behavior').onchange=()=>{if(current()){current().settings.playback.end_behavior=$('clip-end-behavior').value;changed();}};
  $('video-toggle').onclick=async()=>{if(!video||!validClip())return;if(sourcePlaying||starting){stop();return;}setTab('source');starting=true;showLive();const p=current().settings.playback;const b=F.bounds(p,clipDuration(),projectFps);sourceFrame=p.rate<0?b.end:b.start;if(b.start===b.end){starting=false;revision++;return;}const epoch=playEpoch;if(!await preparePreview(epoch)||epoch!==playEpoch)return;const audio=sourceAudio;if(p.rate<0){sourceStart=performance.now();starting=false;sourcePlaying=true;return;}audio.currentTime=sourceFrame/projectFps;try{audio.playbackRate=p.rate??1;await audio.play();if(epoch===playEpoch){starting=false;sourcePlaying=true;}else audio.pause();}catch{if(epoch===playEpoch){starting=false;toast('片段播放未启动，请重试');}}};
  $('still-mode').onclick=()=>{if(!canvas||!canvas.width)return;stop();const a=current(),sourceCanvas=canvas;canvas.toBlob(blob=>{if(!blob||current()!==a||canvas!==sourceCanvas)return;if(stillURL)URL.revokeObjectURL(stillURL);stillURL=URL.createObjectURL(blob);const img=new Image();img.src=stillURL;img.style.objectFit='fill';canvas.hidden=true;$('material-content').querySelector('img')?.remove();$('material-content').append(img);media=img;proxy=true;revision++;$('live-mode').classList.remove('active');$('still-mode').classList.add('active');$('still-mode').textContent='重新截帧';},'image/png');};
  $('live-mode').onclick=()=>{stop();showLive();};
  $('project-fps').onchange=()=>{if(assets.some(a=>X.incomplete(a.settings))){$('project-fps').value=projectFps;toast('含未支持数据，无法自动换算时间；请保留原项目帧率');return;}stop();const previous=projectFps;projectFps=Number($('project-fps').value);for(const a of assets){F.rescale(a.settings,previous,projectFps,a.source.duration_seconds,a.timing);a.saved=false;}sourceFrame=sourceFrame*projectFps/previous;if(video&&Number.isFinite(clipDuration())){const b=F.bounds(current().settings.playback,clipDuration(),projectFps);sourceFrame=Math.max(b.start,Math.min(b.last,sourceFrame));}$('duration').max=projectFps*3;$('duration-number').max=projectFps*3;if(current()){syncEffect();coverage.invalidate();}heldElapsed=null;noteIndex=-1;revision++;transport.changeFps(previous);syncClipControls();renderList();setStatus();};
  const fileInput=$('file-input');$('add-btn').onclick=()=>fileInput.click();fileInput.onchange=()=>{addFiles(fileInput.files);fileInput.value='';};
  let linkingFolder=null,importRequest=0;
  $('folder-link').onclick=()=>{$('import-menu').open=false;$('folder-input').click();};$('folder-report-close').onclick=()=>$('folder-report').close();
  async function linkFolder(files,silent=false){
    if(!files.length||linkingFolder===projectGeneration)return;
    linkingFolder=projectGeneration;$('folder-link').disabled=true;stop();const generation=projectGeneration,targets=[...assets],report=[];
    try{
      const other=await transport.relinkFolder(files);if(generation!==projectGeneration)return;
      const results=await Promise.all(targets.map(async a=>{
        if(!assets.includes(a))return null;
        const hit=X.match(a.source,files);let status=hit.status,message;
        if(status==='matched')try{if(!await replaceFile(a,hit.file,true))return null;}catch(e){status='error';message=e.message;}
        return {kind:'素材',name:a.settings.name+' · '+a.source.filename,status,message};
      }));
      if(generation!==projectGeneration)return;
      report.push(...results.filter(Boolean));
      report.push(...other);renderList();const labels={matched:'已关联',missing:'未找到',changed:'大小不符，请手动关联',ambiguous:'同名文件不唯一，请手动关联',error:'无法读取'};
      $('folder-report-text').textContent=report.length?report.map(r=>`${labels[r.status]}｜${r.kind}｜${r.name}${r.message?' · '+r.message:''}`).join('\n'):'请先导入配置或添加素材。';if(!silent||report.some(r=>r.status!=='matched'))$('folder-report').showModal();else toast('配置已导入，素材、音频和 MIDI 已自动关联。');return report;
    }catch(e){if(generation===projectGeneration)toast('关联失败：'+e.message);}
    finally{if(linkingFolder===generation){linkingFolder=null;$('folder-link').disabled=false;}}
  }
  $('folder-input').onchange=async()=>{const files=[...$('folder-input').files];$('folder-input').value='';await linkFolder(files);};
  $('relink-input').onchange=async()=>{
    const file=$('relink-input').files[0],a=current();$('relink-input').value='';
    if(file&&a)try{if(await replaceFile(a,file))renderList();}catch(e){toast('关联失败，已保留原素材：'+e.message);}
  };
  document.addEventListener('dragover',e=>{if(Array.from(e.dataTransfer.types).includes('application/x-ytpmv-material'))return;e.preventDefault();$('drop-zone').classList.add('dragging');});document.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('drop-zone').classList.remove('dragging');});document.addEventListener('drop',e=>{if(Array.from(e.dataTransfer.types).includes('application/x-ytpmv-material'))return;e.preventDefault();$('drop-zone').classList.remove('dragging');if(!$('track-export-dialog').open)addFiles(e.dataTransfer.files);});
  async function exportProject(single=false){single=single===true;const exporting=single?(current()?[current()]:[]):[...assets];if(!exporting.length){toast('请先添加至少一份素材。');return;}try{
    if(exporting.length>500)throw Error('最多支持 500 份素材，请分批导出');
    if(linkingFolder!==null)throw Error('正在关联文件夹，请稍后导出');
    const pending=exporting.flatMap(a=>[a.loading,a.replacement]).concat(transport.audioPending()).filter(Boolean);
    if(pending.length){
      toast('正在读取素材信息…');await Promise.all(pending);
      if(single?current()!==exporting[0]:assets.length!==exporting.length||assets.some((a,i)=>a!==exporting[i]))throw Error('素材列表已改变，请重新导出');
    }
    for(const a of exporting){
      if(a.loading||a.replacement||transport.audioPending())throw Error('正在读取素材，请稍后导出');
      if(a.loadError)throw Error(a.source.filename+'：'+a.loadError);
      if(a.url&&(!a.source.width||!a.source.height||(a.kind==='video'&&!a.timing)))throw Error('素材信息不完整，请重新关联：'+a.source.filename);
      F.validate(a.settings);if(a.settings.compound_frame)CompoundFrame.validate(a.settings);if(a.kind==='video'&&a.url&&Number.isFinite(a.source.duration_seconds))F.bounds(a.settings.playback,a.source.duration_seconds,projectFps);}const data={format:'ytpmv-material-effects',schema_version:33,project_context:X.next(projectContext,uuid),fps:projectFps,project_name:$('project-name').value,created_at:new Date().toISOString(),semantics:{pre_note:'virtual-note-minus-one-at-effect-end;clip-forward-terminal;four-step-phase-3',transient_effects:'v25;flash-linear-srgb-exposure-EV-plus-offset;legacy-white-mix-preserved;shake-seeded-paired-peaks;frequency-hz;envelope-to-zero;blur-symmetric-source-vector;pixel-effects-material-only-before-transforms',unsupported:'opaque-preserved-not-previewed',unsupported_frame:'material-only-preview;skip-mask-and-mask-effects;coverage-unknown',trigger:'note-on',chords:'one-trigger-per-project-frame-per-material',retrigger:'restart-selected-effects-on-both-layers',idle:'effect-endpoints-with-note-index-minus-one;source-forward-terminal-before-first-note',transform_layer:'independent-material-and-mask',window:'independent-animated-mask',geometry_model:'fixed-centered-frame;both-anchors-follow-frame-size;material-placement-does-not-move-anchors',polygon_bounds:'circumcircle-square',polystar_round_corners:'ae-round-corners-radius-px',star_bounds:'concentric-max-inner-outer-radius-square',frame_stroke:'source-pixel-width;inside-outside-center;independent-overlay;native-nonuniform-stroke;cancel-max-axis-if-not-scale_with_frame;does-not-expand-mask-or-coverage',transform_order:['source-pixels','static-material-scale-rotation-about-material-center-then-position','animated-scale-then-summed-effect-rotation-about-material-anchor','xy-translation-in-source-space','post-compose-material-xy-flips-then-note-rotation-about-frame-center','independent-frame-scale-then-effect-rotation-about-frame-anchor','frame-xy-translation-in-source-pixels','post-compose-frame-xy-flips-then-note-rotation-about-frame-center','intersect-transformed-material-with-transformed-shape-mask','fixed-base-frame-preview-placement'],note_off:'no-change',clip_end:'project-frames-inclusive;equal-endpoints-freeze',clip_idle:'freeze-direction-terminal-project-frame-or-hide;equal-endpoints-always-visible;pre-note-forward-terminal',clip_loop:false,clip_direction:'negative-rate-XOR-alternate-odd-note;restart-per-note;pre-note-forward-terminal;source-preview-base-direction',clip_rate:'source-time=selected-project-frame*abs(rate)/fps;floor-source-frame;no-frame-blending;MIDI-audio-and-effects-clock-unchanged',opacity_effect:'percent-start-to-end;per-note-restart;stack-products;material-content-only;frame-stroke-only;manual-alpha-multiplies',scale_effect:'start-end-for-x;y_start-y_end-for-y;locked-default-true;shared-curve-and-duration;axis-products',units:{opacity:'percent',scale:'ratio',time:'project-frames',clip:'project-frames-inclusive-after-rate',translation:'source-pixels',duration:'frames',anchor:'normalized-frame-bounds',material_transform:'position_px-relative-to-canvas-center;rotation_deg-clockwise;scale-ratio-about-material-center',frame_anchor:'normalized-frame-bounds',frame:'source-pixel-dimensions-and-normalized-center'},note_options:'first-note-original;xy-flips-alternate;four_step_enabled-overrides-individual-flips:original,x,xy,y;rotation=note-index-times-angle;positive-clockwise;hold-between-notes;options-applied-last-to-entire-layer-including-translation;pivot=base-frame-geometric-center-independent-of-editable-anchors;order=xy-flips-then-note-rotation',effect_stack:'settings.effects-and-settings.frame_effect.effects-authoritative;each-entry={id,type,params};xy-scale-products;opacity-products;effect-rotation-sums;xy-translation-sums;scale-then-effect-rotation-then-total-translation-then-note-options;shared-note-clock;legacy-effect_type-scale-translate-fields-are-unused-templates',material_effect:'empty-effects-defers-main-effect-to-AI;explicit-options-still-apply',frame_effect:'independent-settings.frame_effect;same-note-clock;transforms-mask-only;material-unaffected;anchor=geometry.frame.anchor',translation:'restart-on-every-note:always-start-to-end;never-swap-endpoints;endpoints=x_start_px,x_end_px,y_start_px,y_end_px;x-positive-right;y-positive-down;hold-at-endpoint;idle=end-offset-before-note-options',rotation_effect:'start_deg-to-end_deg-on-every-note;positive-clockwise;curve-and-duration-per-effect;idle=hold-end',zero_scale:'zero-area-invisible;zero-area-mask-has-no-coverage;positive-area-mask-over-zero-area-material-is-outside',preview_bpm:Number($('bpm').value)},preview:transport.exportState(),materials:exporting.map(a=>{const settings=clone(a.settings);if(settings.geometry.frame.units!=='source-pixels'&&settings.geometry.frame.mode!=='auto'&&(!a.source.width||!a.source.height))throw Error('请先关联素材以换算旧框尺寸：'+settings.name);G.toPixels(settings.geometry,a.source.width||960,a.source.height||540);return {id:a.id,source:clone(a.source),settings};})};const compound=exporting.some(a=>a.settings.compound_frame);
    if(exporting.some(a=>a.settings.compound_frame?.pivot_mode==='frame-offset')){
      data.schema_version=39;data.semantics.compound_frame=CompoundFrame.OFFSET_SEMANTICS;
      for(const m of data.materials)if(m.settings.compound_frame)m.settings.compound_frame.pivot_mode??='shape-center';
    }else if(compound){data.schema_version=37;data.semantics.compound_frame=CompoundFrame.SEMANTICS;}
    if(single){const binding=data.materials[0].settings.preview_midi;const midi=data.preview.midi_sources.filter(m=>m.id===binding?.file_id);if(midi.length!==1)throw Error('请先为当前素材绑定 MIDI 分轨');data.schema_version++;data.export_scope='single-track';data.project_context.scene=null;data.project_context.material_bindings=(data.project_context.material_bindings||[]).filter(b=>b.material_id===data.materials[0].id);data.project_context.copies=Object.fromEntries(Object.entries(data.project_context.copies||{}).filter(([id])=>id===data.materials[0].id));data.preview.midi_sources=midi;data.preview.audio_source=null;data.preview.audio_offset_frames=0;data.preview.position_frame=0;}const json=X.projectText(data);if(!single)projectContext=clone(data.project_context);$('export-json').dataset.filename=(single?data.materials[0].settings.name:($('project-name').value||'YTPMV'))+(single?'.track.effects.json':'.effects.json');$('export-json').value=json;$('export-dialog').showModal();if(!single)assets.forEach(a=>a.saved=true);renderList();setStatus();toast(single?'当前轨道配置已生成，请下载或复制 JSON。':'全部设置已生成，请下载或复制 JSON。');}catch(e){toast('无法导出：'+e.message);}}
  function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}
  $('close-export').onclick=()=>$('export-dialog').close();
  $('download-json').onclick=()=>download(new Blob([$('export-json').value],{type:'application/json'}),$('export-json').dataset.filename.replace(/[<>:"/\\|?*]/g,'_'));
  $('copy-json').onclick=async()=>{try{await navigator.clipboard.writeText($('export-json').value);toast('JSON 已复制。');}catch{$('export-json').focus();$('export-json').select();toast('请按 Ctrl+C 复制已选中的 JSON。');}};
  createTrackExportUI({current,stop,transport,fps:()=>projectFps,toast});
  $('export-btn').onclick=()=>exportProject();$('export-track-btn').onclick=()=>exportProject(true);$('import-btn').onclick=()=>$('project-folder-input').click();$('import-json-only').onclick=()=>{$('import-menu').open=false;$('config-input').click();};
  async function importConfig(f,folderFiles=null){if(!f)return;const request=++importRequest;try{if(f.size>20*1024*1024)throw Error('配置超过 20 MB，请把大型资源改为外部引用');const text=await f.text();if(request!==importRequest)return;const data=JSON.parse(text);X.projectData(data);if(data.schema_version>=23||data.project_context!==undefined)X.context(data.project_context);if(data.format!=='ytpmv-material-effects'||![1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40].includes(data.schema_version)||!Array.isArray(data.materials)||data.materials.length>500)throw Error('不是此版本支持的动效配置');if([32,34,36,38,40].includes(data.schema_version)&&(data.export_scope!=='single-track'||data.materials.length!==1||data.preview?.audio_source||data.preview?.audio_offset_frames!==0||data.preview?.midi_sources?.length!==1||data.preview.midi_sources[0].id!==data.materials[0].settings?.preview_midi?.file_id))throw Error('单轨配置范围或 MIDI 绑定无效');if(![32,34,36,38,40].includes(data.schema_version)&&data.export_scope!==undefined)throw Error('单轨配置需要 单轨格式');if(data.semantics?.trigger!=='note-on'||data.semantics?.retrigger!==(data.schema_version>=12?'restart-selected-effects-on-both-layers':data.schema_version>=11?'restart-selected-material-effect':'restart-from-start-scale')||!['one-trigger-per-distinct-timestamp-per-material','one-trigger-per-project-frame-per-material'].includes(data.semantics?.chords)||data.semantics?.window!==(data.schema_version>=13?'independent-animated-mask':data.schema_version>=12?'animated-clipped-group':'fixed-clipped'))throw Error('配置的触发或窗口规则不受此版本支持');if(data.schema_version>=26&&data.semantics?.pre_note!=='virtual-note-minus-one-at-effect-end;clip-forward-terminal;four-step-phase-3')throw Error('首音前准备状态规则不受此版本支持');const importedFps=data.schema_version>=4?data.fps:60;if(![30,60].includes(importedFps))throw Error('仅支持 30 / 60 帧项目');if(data.schema_version<4&&data.preview){const old=MidiTimeline.normalizePreview(data.preview);data.preview={...old,audio_offset_frames:F.round(old.audio_offset_ms*importedFps/1000),position_frame:F.round(old.position_seconds*importedFps),offset_rule:'midi_frame = audio_frame + audio_offset_frames'};delete data.preview.audio_offset_ms;delete data.preview.position_seconds;}transport.validateState(data.preview);if(data.schema_version>=35 && data.semantics.compound_frame!==(data.schema_version>=39?CompoundFrame.OFFSET_SEMANTICS:data.schema_version>=37?CompoundFrame.SEMANTICS:'two-geometric-operands-then-boolean-then-frame-motion'))throw Error('组合框规则无效');
    const ids=new Set();const incoming=data.materials.map(m=>{m.settings=data.schema_version<4?F.migrateSettings(m.settings,importedFps):data.schema_version<6?F.migrateExclusiveSettings(m.settings):m.settings;if(data.schema_version<5)G.normalize(m.settings);if(data.schema_version<9&&m.settings.geometry.frame.anchor===undefined)m.settings.geometry.frame.anchor=[.5,.5];if(data.schema_version>=9&&!Array.isArray(m.settings.geometry.frame.anchor))throw Error('缺少素材框锚点');if(data.schema_version<11)F.addMaterialEffect(m.settings,importedFps);else if(!m.settings.effect_type||!m.settings.translate)throw Error('缺少素材动效类型或平移参数');if(data.schema_version<12)F.addFrameEffect(m.settings,importedFps);else if(!m.settings.frame_effect)throw Error('缺少素材框动效设置');if(data.schema_version<14)m.settings.geometry.frame.stroke??=FrameStroke.defaults();else if(!m.settings.geometry.frame.stroke)throw Error('缺少素材框描边设置');if(data.schema_version<16){if(m.settings.geometry.coordinate_space!=='frame-normalized'&&m.settings.geometry.frame.mode!=='auto'&&(!m.source?.width||!m.source?.height))throw Error('旧自定义框配置缺少原素材宽高，无法准确转换取景；请先在旧版本关联素材并重新导出');G.toCanvas(m.settings.geometry,m.source?.width||960,m.source?.height||540);}else if(m.settings.geometry.coordinate_space!=='frame-normalized')throw Error('新版配置需要固定画布坐标');if(data.schema_version<17)F.addOptions(m.settings);else if(!m.settings.rotation||!m.settings.frame_effect.rotation||typeof m.settings.flip.vertical_enabled!=='boolean'||typeof m.settings.frame_effect.flip.vertical_enabled!=='boolean')throw Error('缺少动效选项');if(data.schema_version<18)F.addEffectStack(m.settings);else if(!Array.isArray(m.settings.effects)||!Array.isArray(m.settings.frame_effect.effects))throw Error('缺少叠加动效列表');if(data.schema_version<33)F.migrateEffectParams(m.settings);if(data.schema_version<21)F.addOptions(m.settings);else if(typeof m.settings.flip.four_step_enabled!=='boolean'||typeof m.settings.frame_effect.flip.four_step_enabled!=='boolean'||typeof m.settings.playback.alternate_direction!=='boolean')throw Error('缺少四步翻转或往返播放设置');if(data.schema_version<22)F.migrateRetrigger(m.settings);if(data.schema_version<25)TransientEffects.migrateFlash(m.settings);if(data.schema_version<27){m.settings.playback.rate=1;m.settings.playback.reverse=false;}else if(data.schema_version===27&&(typeof m.settings.playback.rate!=='number'||typeof m.settings.playback.reverse!=='boolean'))throw Error('缺少素材倍速或倒放设置');if(data.schema_version<28){F.validate(m.settings);m.settings.playback=C.migrate(m.settings.playback,importedFps,m.source?.duration_seconds);}else if(data.schema_version===28&&m.settings.playback.time_unit!=='source-seconds')throw Error('缺少源时间选段设置');if(data.schema_version<29)m.settings.playback=C.toProject(m.settings.playback,importedFps,m.source?.duration_seconds);else if(!C.grid(m.settings.playback))throw Error('缺少项目帧选段设置');if(m.settings.notes===undefined&&typeof m.settings.track==='string'&&m.settings.track.trim())m.settings.notes='原对应分轨：'+m.settings.track;if(data.schema_version<24&&[m.settings,m.settings.frame_effect].some(layer=>layer.effects.some(e=>TransientEffects.isType(e.type))))throw Error('震动、模糊和闪光需要 v24 配置');if(data.schema_version<30&&(m.settings.geometry.frame.shape==='star'||m.settings.geometry.frame.round_corners_px>0))throw Error('星形与多边形圆角需要 schema30 配置');if(data.schema_version<31)m.settings.geometry.options_pivot='frame-center';else if(m.settings.geometry.options_pivot!=='frame-center')throw Error('缺少框中心动效选项规则');if(m.settings.compound_frame!==undefined){
      if(data.schema_version<35)throw Error('组合框需要新版配置');
      const pivotMode=m.settings.compound_frame?.pivot_mode;
      if(data.schema_version>=39?!['frame-offset','shape-center'].includes(pivotMode):pivotMode!==undefined)throw Error('形状锚点与配置版本不匹配');
      if(pivotMode==='shape-center')delete m.settings.compound_frame.pivot_mode;
      if(data.schema_version<=36)CompoundFrame.migrate(m.settings);
      CompoundFrame.validate(m.settings);
    }
    G.validate(m.settings.geometry);if(data.schema_version>=7&&m.settings.geometry.frame.units!=='source-pixels')throw Error('新版素材框必须使用原素材像素');F.validate(m.settings);if(typeof m.id!=='string'||!m.id||ids.has(m.id)||!m.source||typeof m.source.filename!=='string'||!['video','image'].includes(m.source.kind))throw Error('素材标识或文件信息无效');ids.add(m.id);return {id:m.id,source:m.source,kind:m.source.kind,settings:m.settings,saved:true,url:null};});if(assets.length&&!confirm('导入将替换当前列表。请确认当前需要的设置已导出。'))return;cleanupPreview();for(const a of assets)if(a.url)URL.revokeObjectURL(a.url);assets.splice(0,assets.length,...incoming);projectGeneration++;linkingFolder=null;$('folder-link').disabled=false;projectContext=data.project_context?clone(data.project_context):X.fresh(uuid);projectFps=importedFps;$('project-fps').value=projectFps;$('duration').max=projectFps*3;$('duration-number').max=projectFps*3;transport.restore(data.preview);$('project-name').value=typeof data.project_name==='string'?data.project_name:'导入项目';const bpm=data.semantics?.preview_bpm;$('bpm').value=typeof bpm==='number'&&Number.isFinite(bpm)?Math.max(20,Math.min(300,bpm)):120;select(assets[0]?.id||null);setSidebar(assets.length?'materials':'project');toast(data.schema_version<29?'配置已导入，选段已按项目整数帧对齐；请关联本机原文件。':data.schema_version<31?'配置已导入；逐音翻转／旋转已改为框中心，请检查画面并关联原文件。':'配置已导入，请为素材关联本机原文件。');if(folderFiles)await linkFolder(folderFiles,true);return true;}catch(e){if(request===importRequest)toast('导入失败：'+e.message);return false;}}
  $('config-input').onchange=async()=>{const f=$('config-input').files[0];$('config-input').value='';await importConfig(f);};
  let folderImport=null;
  function filesBeside(config,files){const path=config.webkitRelativePath||config.name,prefix=path.slice(0,path.lastIndexOf('/')+1);return files.filter(f=>(f.webkitRelativePath||f.name).startsWith(prefix));}
  $('project-folder-input').onchange=async()=>{
    const files=[...$('project-folder-input').files];$('project-folder-input').value='';if(!files.length)return;
    const request=++importRequest;
    const json=files.filter(f=>/\.json$/i.test(f.name)&&f.size<=20*1024*1024);if(json.length>500){toast('目录中的 JSON 太多，请直接选择配置所在的子文件夹。');return;}
    const configs=[];for(const f of json){if(request!==importRequest)return;try{const c=JSON.parse(await f.text());if(c.format==='ytpmv-material-effects')configs.push(f);}catch{}}
    if(request!==importRequest)return;
    if(!configs.length){toast('这个文件夹中没有动效台配置 JSON。');return;}
    configs.sort((a,b)=>(a.webkitRelativePath||a.name).localeCompare(b.webkitRelativePath||b.name));
    if(configs.length===1){await importConfig(configs[0],filesBeside(configs[0],files));return;}
    folderImport={files,configs};$('project-config-choice').replaceChildren(...configs.map((f,i)=>{const option=document.createElement('option');option.value=i;option.textContent=f.webkitRelativePath||f.name;return option;}));$('project-config-dialog').showModal();
  };
  $('project-config-cancel').onclick=()=>$('project-config-dialog').close();$('project-config-dialog').onclose=()=>{folderImport=null;};
  $('project-config-open').onclick=async()=>{const chosen=folderImport;if(!chosen)return;const file=chosen.configs[Number($('project-config-choice').value)];$('project-config-dialog').close();await importConfig(file,filesBeside(file,chosen.files));};
  $('demo-btn').onclick=()=>{const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540"><defs><pattern id="g" width="60" height="60" patternUnits="userSpaceOnUse"><path d="M60 0H0V60" fill="none" stroke="#344641"/></pattern></defs><rect width="960" height="540" fill="#23372f"/><rect width="960" height="540" fill="url(#g)"/><rect x="25" y="25" width="910" height="490" rx="6" fill="none" stroke="#bada9e" stroke-width="3"/><circle cx="310" cy="270" r="132" fill="#c3ee87"/><path d="M268 194L361 270 268 346Z" fill="#24452e"/><text x="510" y="253" font-size="66" font-family="sans-serif" font-weight="bold" fill="#edf5e7">SCALE</text><text x="514" y="300" font-size="21" font-family="sans-serif" letter-spacing="5" fill="#a4bda6">NOTE / MOTION</text><path d="M450 270H510M480 240V300" stroke="#fff" opacity=".5"/><text x="45" y="66" font-size="17" font-family="sans-serif" fill="#bada9e">L</text><text x="900" y="492" font-size="17" font-family="sans-serif" fill="#bada9e">R</text></svg>`;const file=new File([svg],'demo-scale.svg',{type:'image/svg+xml'});const demo=addFiles([file]);if(!demo)return;demo.source.builtin='demo-scale';toast('测试图用于观察缩放和翻转；实际制作请添加自己的素材。');};
  if(!window.Mediabunny||!window.paper||!window.TrackExport||!window.ClipTiming||!window.ProjectFrames)return;
  $('startup-error').remove();
  window.addEventListener('beforeunload',e=>{if(assets.length||transport.exportState().audio_source||transport.exportState().midi_sources.length){e.preventDefault();e.returnValue='';}});
})();
