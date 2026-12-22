/* Audio-clock preview controller. File contents stay on the user's device. */
(function(root){
  'use strict';
  root.createPreviewTransport=function({current,toast,onBindingChanged,onDiscontinuity,onStop,fps,onModeChanged=()=>{},defaultPauseBehavior='return'}){
    const $=id=>document.getElementById(id), audio=$('preview-audio'), library=[];
    let mode='bpm',audioURL=null,audioSource=null,times=[],eventFrames=[],offset=0,waiting=false,audioGeneration=0,midiGeneration=0,loadEpoch=0,playEpoch=0,savedPosition=0,midiTarget=null;
    let pauseBehavior=defaultPauseBehavior==='hold'?'hold':'return',startFrame=0,playSession=false;
    const meta=f=>({filename:f.name,size_bytes:f.size,last_modified:f.lastModified});
    const same=(a,b)=>a&&a.filename===b.filename&&a.size_bytes===b.size_bytes&&a.last_modified===b.last_modified;
    const clock=t=>ProjectFrames.eventFrame(t,fps())+' 帧';
    const binding=()=>current()?.settings.preview_midi;
    const file=()=>library.find(f=>f.id===binding()?.file_id);
    const ready=()=>!!(current()?.url&&audioURL&&audio.readyState>=1&&Number.isFinite(audio.duration)&&times.length);
    function status(){
      $('audio-name').textContent=audioSource?audioSource.filename+(audioURL?'':' · 待重新关联'):'尚未导入音频';
      const b=binding(),f=file();
      $('midi-info').textContent=f?.parsed?(times.length+' 次触发 · '+(f.parsed.timing==='ppq'?'保留 MIDI 速度变化':'SMPTE 计时')+(times.length?' · 首音 '+clock(times[0]):'')):f?'请重新导入此 MIDI 文件':'请为当前素材导入 MIDI';
      $('midi-import').disabled=!current();$('midi-track').disabled=!current()||!f?.parsed;$('material-offset').disabled=!current();$('material-offset-range').disabled=!current();
      $('audio-seek').disabled=!audioURL||!Number.isFinite(audio.duration);$('audio-position').disabled=$('audio-seek').disabled;
      $('sync-hint').textContent=ready()?'准备就绪 · 拖动进度可从曲中开始':!current()?.url?'请先添加或关联素材':!audioURL?'请导入音频':!times.length?'请导入 MIDI 并选择有音符的分轨':'正在读取音频…';
      $('play-btn').disabled=!current()?.url||(mode==='midi'&&!ready());$('trigger-btn').disabled=!current()?.url||mode==='midi';
    }
    function pause({user=false}={}){const rewind=user&&playSession&&pauseBehavior==='return';playEpoch++;audio.pause();playSession=false;onStop();if(rewind)seek(startFrame);}
    function pauseUI(){$('pause-behavior').textContent='暂停时回到起点';$('pause-behavior').setAttribute('aria-pressed',String(pauseBehavior==='return'));$('pause-behavior').disabled=mode!=='midi';$('pause-behavior').title=mode!=='midi'?'音频 + MIDI 模式可用':(pauseBehavior==='return'?'暂停时返回本次开始播放的位置；点击切换为停在当前位置':'暂停时停在当前位置；点击切换为返回播放起点');}
    $('pause-behavior').onclick=()=>{pauseBehavior=pauseBehavior==='hold'?'return':'hold';pauseUI();};pauseUI();
    function updatePosition(){const t=audioURL&&Number.isFinite(audio.currentTime)?ProjectFrames.frameAt(audio.currentTime,fps()):savedPosition;$('audio-seek').value=t;if(document.activeElement!==$('audio-position'))$('audio-position').value=t;$('audio-time').textContent=t+' / '+(Number.isFinite(audio.duration)?ProjectFrames.eventFrame(audio.duration,fps()):0)+' 帧';}
    function rebuild(){
      const b=binding(),f=file();times=f?.parsed&&b?MidiTimeline.triggers(f.parsed,b.track_index,b.channel):[];
      eventFrames=ProjectFrames.events(times,fps());
      $('midi-name').textContent=f?f.source.filename+(f.parsed?'':'（待重新关联）'):'当前素材尚未导入 MIDI';$('midi-track').replaceChildren();
      if(f?.parsed)for(const track of f.parsed.tracks.filter(t=>t.notes.length)){
        $('midi-track').append(new Option(`${track.index+1}. ${track.name} · ${track.notes.length} 音`,track.index+':-1'));
        if(track.channels.length>1)for(const ch of track.channels)$('midi-track').append(new Option(`　↳ 通道 ${ch+1}`,track.index+':'+ch));
      }
      $('midi-track').value=b?b.track_index+':'+b.channel:'';status();onDiscontinuity();
    }
    function assign(entry,a=current()){if(!a||!entry)return;const track=entry.parsed?.tracks.find(t=>t.notes.length);a.settings.preview_midi={file_id:entry.id,track_index:track?.index??0,channel:-1};onBindingChanged(a);}
    function bindCurrent(){materialOffsetUI.sync();rebuild();}
    function setMode(value){pause();mode=value==='midi'?'midi':'bpm';$('sync-panel').hidden=mode!=='midi';$('bpm-label').hidden=mode==='midi';onDiscontinuity();status();pauseUI();onModeChanged();}

    $('audio-import').onclick=()=>$('audio-input').click();
    let pendingAudio=null;
    function checkAudio(file){
      return new Promise((resolve,reject)=>{
        const test=new Audio(),url=URL.createObjectURL(file);
        const timer=setTimeout(()=>finish('音频读取超时'),30000);
        function finish(error){
          clearTimeout(timer);test.onloadeddata=test.onerror=null;
          test.removeAttribute('src');test.load();URL.revokeObjectURL(url);
          if(error)reject(Error(error));else resolve();
        }
        test.preload='auto';test.muted=true;
        test.onloadeddata=()=>finish(Number.isFinite(test.duration)&&test.duration>0?'':'音频时长无效');
        test.onerror=()=>finish('浏览器无法解码这份音频，请检查文件或编码');
        test.src=url;
      });
    }
    function replaceAudio(file,source,retain){
      const next=URL.createObjectURL(file),old=audioURL;
      if(!retain)savedPosition=0;
      else if(old&&Number.isFinite(audio.currentTime))savedPosition=ProjectFrames.frameAt(audio.currentTime,fps());
      audioGeneration++;audioURL=next;audioSource=source;audio.src=next;audio.load();
      if(old)URL.revokeObjectURL(old);
      waiting=false;status();onDiscontinuity();
    }
    $('audio-input').onchange=async()=>{
      const f=$('audio-input').files[0];$('audio-input').value='';if(!f)return;
      pause();const generation=++audioGeneration,task=pendingAudio=checkAudio(f);
      try{
        await task;if(generation!==audioGeneration)return;
        const source=meta(f);replaceAudio(f,source,same(audioSource,source));
      }catch(e){if(generation===audioGeneration)toast('音频关联失败：'+e.message);}
      finally{if(pendingAudio===task)pendingAudio=null;}
    };
    audio.onloadedmetadata=()=>{if(!Number.isFinite(audio.duration)){toast('音频时长无法读取，请换用 WAV、MP3 等常见格式');return;}$('audio-seek').max=ProjectFrames.eventFrame(audio.duration,fps());$('audio-position').max=$('audio-seek').max;audio.currentTime=Math.min(savedPosition/fps(),audio.duration);status();updatePosition();onDiscontinuity();};
    audio.onerror=()=>{pause();const old=audioURL;audioURL=null;if(old)URL.revokeObjectURL(old);status();toast('浏览器无法解码这份音频，请转换为 WAV 或 MP3 后重试');};
    audio.onwaiting=()=>waiting=true;audio.onplaying=()=>waiting=false;
    audio.onseeking=()=>onDiscontinuity();audio.onseeked=()=>{waiting=false;updatePosition();onDiscontinuity();};
    audio.onended=()=>{pause();updatePosition();onDiscontinuity();};
    audio.ontimeupdate=updatePosition;
    $('midi-import').onclick=()=>{midiTarget=current();if(midiTarget)$('midi-input').click();};
    $('midi-input').onchange=async()=>{
      const files=[...$('midi-input').files],target=midiTarget;$('midi-input').value='';if(!target)return;pause();const generation=++midiGeneration,epoch=loadEpoch;let first;
      for(const f of files){try{if(f.size>20*1024*1024)throw Error('MIDI 超过 20 MB，请先导出所需分轨');const parsed=MidiTimeline.parse(await f.arrayBuffer());if(generation!==midiGeneration||epoch!==loadEpoch)return;if(!parsed.tracks.some(t=>t.notes.length))throw Error('此 MIDI 没有有效的 Note On 音符');const source=meta(f);let entry=library.find(e=>same(e.source,source));if(entry){entry.parsed=parsed;entry.source=source;}else{if(library.length>=500)throw Error('最多支持 500 份 MIDI');entry={id:crypto.randomUUID(),source,parsed};library.push(entry);}first??=entry;}catch(e){toast(f.name+'：'+e.message);}}
      if(first&&target.settings.preview_midi?.file_id!==first.id)assign(first,target);rebuild();
    };
    $('midi-track').onchange=()=>{pause();const b=binding();if(b){const [track_index,channel]=$('midi-track').value.split(':').map(Number);Object.assign(b,{track_index,channel});onBindingChanged();rebuild();}};
    function offsetControl(prefix,get,set){
      const input=$(prefix),slider=$(prefix+'-range'),hint=$(prefix+'-hint');
      function sync(){const n=get(),limit=fps()/2;slider.min=-limit;slider.max=limit;const scale=slider.nextElementSibling;scale.firstElementChild.textContent='−'+limit+' / 提前';scale.lastElementChild.textContent='+'+limit+' / 延后';input.value=n;slider.value=Math.max(-limit,Math.min(limit,n));hint.textContent=(n===0?'与 MIDI 同步':(n<0?'提前 ':'延后 ')+Math.abs(n)+' 帧')+(Math.abs(n)>limit?' · 超出滑条范围，按输入值生效':'');slider.setAttribute('aria-valuetext',n+' 帧'+(Math.abs(n)>limit?'，超出滑条范围':''));}
      input.oninput=()=>{const n=Number(input.value);if(input.value!==''&&Number.isSafeInteger(n)){set(n);const raw=input.value;sync();input.value=raw;}};
      input.onchange=sync;slider.oninput=()=>{set(Number(slider.value));sync();};sync();return {sync};
    }
    const audioOffsetUI=offsetControl('audio-offset',()=>offset,n=>{offset=n;onDiscontinuity();});
    const materialOffsetUI=offsetControl('material-offset',()=>current()?.settings.material_offset_frames||0,n=>{if(current()){current().settings.material_offset_frames=n;onBindingChanged();onDiscontinuity();}});
    function seek(value){if(!audioURL||!Number.isFinite(audio.duration))return;const n=Number(value);if(!Number.isSafeInteger(n))return;audio.currentTime=Math.max(0,Math.min(audio.duration,n/fps()));savedPosition=ProjectFrames.frameAt(audio.currentTime,fps());updatePosition();onDiscontinuity();}
    $('audio-seek').oninput=()=>seek($('audio-seek').value);
    $('audio-position').oninput=()=>seek($('audio-position').value);
    $('audio-rewind').onclick=()=>seek(0);
    $('audio-volume').oninput=()=>audio.volume=Number($('audio-volume').value)/100;audio.volume=.7;
    async function play(){if(!ready()){toast('请先导入音频、MIDI，并选择分轨');return false;}if(audio.ended||audio.currentTime>=audio.duration)seek(0);startFrame=ProjectFrames.frameAt(audio.currentTime,fps());audio.currentTime=startFrame/fps();playSession=true;const token=++playEpoch,generation=audioGeneration;try{await audio.play();if(token!==playEpoch||generation!==audioGeneration)return false;return true;}catch{if(token===playEpoch){playSession=false;toast('音频播放未启动，请再次点击播放');}return false;}}
    function exportState(){return {mode,pause_behavior:pauseBehavior,audio_source:audioSource,audio_offset_frames:offset,offset_rule:'midi_frame = audio_frame + audio_offset_frames',material_offset_rule:'material_event_frame = midi_note_frame + material_offset_frames',positive_offset:'later-on-midi-timeline',position_frame:audioURL?ProjectFrames.frameAt(audio.currentTime,fps()):savedPosition,midi_sources:library.map(f=>({id:f.id,source:f.source}))};}
    function validateState(s){if(s===undefined)return;if(!s||!['bpm','midi'].includes(s.mode)||!Number.isSafeInteger(s.audio_offset_frames)||!Number.isSafeInteger(s.position_frame)||s.position_frame<0||s.offset_rule!=='midi_frame = audio_frame + audio_offset_frames'||!Array.isArray(s.midi_sources)||s.midi_sources.length>500)throw Error('音频 / MIDI 预览配置无效');if(s.pause_behavior!==undefined&&!['hold','return'].includes(s.pause_behavior))throw Error('暂停模式无效');const ids=new Set();for(const f of s.midi_sources){if(!f||typeof f.id!=='string'||ids.has(f.id)||typeof f.source?.filename!=='string')throw Error('MIDI 文件标识无效');ids.add(f.id);}if(s.audio_source!==null&&typeof s.audio_source?.filename!=='string')throw Error('音频文件信息无效');}
    function restore(s){validateState(s);pause();pauseBehavior=s?.pause_behavior||'hold';pauseUI();loadEpoch++;midiGeneration++;audioGeneration++;pendingAudio=null;audio.removeAttribute('src');audio.load();if(audioURL)URL.revokeObjectURL(audioURL);audioURL=null;audioSource=s?.audio_source||null;savedPosition=s?.position_frame||0;offset=s?.audio_offset_frames||0;library.splice(0,library.length,...(s?.midi_sources||[]).map(f=>({...f,parsed:null})));audioOffsetUI.sync();setMode(s?.mode||'bpm');rebuild();updatePosition();}
    async function relinkFolder(files){
      pause();const epoch=loadEpoch,audioToken=audioGeneration,midiToken=midiGeneration,report=[],jobs=[];
      const entries=library.map(entry=>({kind:'MIDI',entry,source:entry.source}));
      if(audioSource)entries.unshift({kind:'音频',source:audioSource});
      for(const job of entries){const hit=ProjectExchange.match(job.source,files);if(hit.status!=='matched'){report.push({...job,status:hit.status});continue;}
        try{let parsed=null;if(job.entry){if(hit.file.size>20*1024*1024)throw Error('MIDI 超过 20 MB');parsed=MidiTimeline.parse(await hit.file.arrayBuffer());if(!parsed.tracks.some(t=>t.notes.length))throw Error('MIDI 没有有效音符');}else await checkAudio(hit.file);
          if(epoch!==loadEpoch)throw Error('工程已切换，取消文件关联');jobs.push({...job,file:hit.file,parsed});
        }catch(e){report.push({...job,status:'error',message:e.message});}
      }
      if(epoch!==loadEpoch)return [];
      for(const job of jobs){const source={...job.source,...meta(job.file),relative_path:ProjectExchange.pathOf(job.file)};
        if(job.entry?midiGeneration!==midiToken:audioGeneration!==audioToken||pendingAudio){
          report.push({...job,status:'error',message:'已选择其他文件，跳过此次自动关联'});continue;
        }
        if(job.entry){job.entry.parsed=job.parsed;job.entry.source=source;}
        else replaceAudio(job.file,source,true);
        report.push({...job,status:'matched'});
      }
      rebuild();return report.map(({kind,source,status,message})=>({kind,name:source.filename,status,message}));
    }
    function exportTimeline(){
      if(!eventFrames.length)throw Error('请先为当前素材关联 MIDI，并选择有音符的分轨。');
      if(audioSource&&(!audioURL||!Number.isFinite(audio.duration)))throw Error('请先关联项目音频并等待读取完成。');
      return {
        events:eventFrames.slice(), offset,
        audioFrames:audioURL?ProjectFrames.eventFrame(audio.duration,fps()):null,
        midiFrames:ProjectFrames.eventFrame(file().parsed.duration,fps())
      };
    }
    return {audioPending:()=>pendingAudio,exportTimeline,relinkFolder,setPauseBehavior:value=>{pauseBehavior=value==='hold'?'hold':'return';pauseUI();},bindCurrent,pause,play,setMode,mode:()=>mode,running:()=>!audio.paused&&!audio.seeking&&!waiting,sample:()=>ProjectFrames.at(eventFrames,ProjectFrames.frameAt(audio.currentTime||0,fps())+offset,current()?.settings.material_offset_frames||0),changeFps:(old)=>{offset=ProjectFrames.round(offset*fps()/old);savedPosition=ProjectFrames.round(savedPosition*fps()/old);audioOffsetUI.sync();materialOffsetUI.sync();if(Number.isFinite(audio.duration)){$('audio-seek').max=ProjectFrames.eventFrame(audio.duration,fps());$('audio-position').max=$('audio-seek').max;}rebuild();updatePosition();},refresh:status,updatePosition,exportState,validateState,restore};
  };
})(window);
