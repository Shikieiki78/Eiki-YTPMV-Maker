/* Decode the selected interval before starting the audio clock; reuse exact frames. */
(function(root){
  root.createFrameRenderer=function(video,canvas,onCommit,onError,options={}){
    let disposed=false,cancelSeek=null,generation=0,preparing=false,plan=null;
    const cache=new Map();let pinned=new Set();
    const width=Math.min(options.maxWidth??960,video.videoWidth||960),height=Math.max(1,Math.round(width*(video.videoHeight||540)/(video.videoWidth||960)));
    const bytesPerFrame=width*height*4;
    let budgetMiB=options.budgetMiB||512,limit=Math.max(2,Math.floor(budgetMiB*1024*1024/bytesPerFrame));
    const counters={hits:0,misses:0,seeks:0,decodeMs:0,draws:0};
    const keyOf=(frame,fps)=>fps+':'+frame;
    function samplingPlan(start,end,fps,playback={}){
      if(typeof playback==='boolean')playback={alternate_direction:playback};
      if(playback.time_unit==='source-seconds'||playback.time_unit==='project-frames'){
        const step=Math.abs(playback.rate),span=end-start,reverse=playback.rate<0,alternate=!!playback.alternate_direction;
        const steps=span/step,onGrid=Math.abs(steps-Math.round(steps))<1e-7,count=Math.ceil(steps-1e-7)+1;
        const total=alternate&&!onGrid?2*(Math.floor(steps)+1):count,snap=n=>Math.round(n*1e9)/1e9;
        const sample=(i,backward=reverse)=>snap(backward?Math.max(start,end-i*step):Math.min(end,start+i*step));
        const grid=k=>Math.abs(k/step-Math.round(k/step))<1e-7;
        const contains=n=>n>=start-1e-8&&n<=end+1e-8&&(Math.abs(n-start)<1e-8||Math.abs(n-end)<1e-8||grid(reverse?end-n:n-start)||(alternate&&grid(reverse?n-start:end-n)));
        return {start,end,fps,total,count,alternate,reverse,sample,contains};
      }
      const step=Math.round((playback.rate??1)*100),span=(end-start)*100,reverse=!!playback.reverse,alternate=!!playback.alternate_direction;
      const count=Math.ceil(span/step)+1,total=alternate&&span%step!==0?2*(Math.floor(span/step)+1):count;
      const sample=(i,backward=reverse)=>Math.round((backward?end*100-Math.min(span,i*step):start*100+Math.min(span,i*step)))/100;
      const contains=n=>{const raw=(n-start)*100,k=Math.round(raw);return Math.abs(raw-k)<1e-6&&k>=0&&k<=span&&(k===0||k===span||(reverse?(span-k)%step===0:k%step===0)||(alternate&&(reverse?k%step===0:(span-k)%step===0)));};
      return {start,end,fps,total,count,alternate,reverse,sample,contains};
    }
    const cancelled=()=>Object.assign(Error('已取消预缓存'),{name:'AbortError'});
    function trim(){
      while(cache.size>limit){const key=[...cache.keys()].find(k=>!pinned.has(k))??cache.keys().next().value;cache.delete(key);}
    }
    async function load(s){
      if(disposed)throw cancelled();
      if(!s.visible)return null;
      const key=keyOf(s.sourceFrame,s.fps);
      if(cache.has(key)){counters.hits++;const found=cache.get(key);cache.delete(key);cache.set(key,found);return found;}
      counters.misses++;const started=performance.now();
      const timeline=options.timeline?.()||await options.timingReady?.();
      const selectedTime=timeline?root.ClipTiming.seekTime(timeline,s.sourceFrame/s.fps):s.sourceFrame/s.fps;
      const time=Math.min(selectedTime,Math.max(0,video.duration-.000001));
      video.pause();
      if(video.seeking||video.readyState<2||Math.abs(video.currentTime-time)>.000001){await new Promise((resolve,reject)=>{
        let timeout;const cleanup=()=>{clearTimeout(timeout);video.removeEventListener('seeked',ready);video.removeEventListener('error',fail);cancelSeek=null;};
        const ready=()=>{cleanup();resolve();},fail=()=>{cleanup();reject(Error('视频帧读取失败，请尝试静帧预览或兼容的 MP4'));};
        cancelSeek=()=>{cleanup();reject(cancelled());};video.addEventListener('seeked',ready);video.addEventListener('error',fail);timeout=setTimeout(fail,5000);counters.seeks++;video.currentTime=time;
      });}
      if(disposed)throw cancelled();
      const frame=document.createElement('canvas');frame.width=width;frame.height=height;frame.getContext('2d').drawImage(video,0,0,width,height);
      cache.set(key,frame);trim();counters.decodeMs+=performance.now()-started;return frame;
    }
    let decoding=Promise.resolve();
    const serial=s=>{const next=decoding.then(()=>load(s));decoding=next.catch(()=>{});return next;};
    const queue=new ProjectFrames.AtomicQueue(serial,(pixels,state)=>{
      // Pixels and transforms still commit atomically, guarded by the owner's revision.
      onCommit(state,()=>{if(pixels){if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}canvas.getContext('2d').drawImage(pixels,0,0);counters.draws++;}});
    },onError);
    function coverage(){
      if(!plan)return {cached:0,total:0,full:false};
      let cached=0;for(const key of cache.keys()){const [fps,frame]=key.split(':').map(Number);if(fps===plan.fps&&plan.contains(frame))cached++;}
      return {cached,total:plan.total,full:cached===plan.total};
    }
    function stats(){return {...counters,...coverage(),preparing,frames:cache.size,limit,width,height,budgetMiB,estimatedMiB:cache.size*bytesPerFrame/1024/1024};}
    async function prepare(start,end,fps,onProgress=()=>{},playback={}){
      const token=++generation;preparing=true;plan=samplingPlan(start,end,fps,playback);
      for(const key of cache.keys()){const [f,n]=key.split(':').map(Number);if(f!==fps||n<start||n>end)cache.delete(key);}
      const total=plan.total,full=total<=limit;
      // Oversized intervals pin the onset and terminal frames, leaving half for streaming.
      const count=full?plan.count:Math.max(1,Math.floor(limit/2)),selected=new Set();
      for(let i=0;i<count;i++){
        if(full){selected.add(plan.sample(i));if(plan.alternate)selected.add(plan.sample(i,!plan.reverse));}
        else selected.add(plan.sample(plan.alternate?Math.floor(i/2):i,plan.alternate&&i%2?!plan.reverse:plan.reverse));
      }
      selected.add(end);selected.add(start);const frames=[...selected];
      pinned=new Set(frames.map(f=>keyOf(f,fps)));trim();
      try{
        for(let i=0;i<frames.length;i++){
          if(disposed||token!==generation)throw cancelled();
          await serial({sourceFrame:frames[i],fps,visible:true});
          if(disposed||token!==generation)throw cancelled();
          onProgress({done:i+1,target:frames.length,...stats()});
        }
        return stats();
      }finally{if(token===generation)preparing=false;}
    }
    return {
      request:s=>{if(!preparing&&!disposed)queue.request(s);},
      prepare,stats,cancelPrepare:()=>{generation++;preparing=false;},
      setClip:(start,end,fps,playback)=>{plan=samplingPlan(start,end,fps,playback);pinned.clear();},
      setBudget:miB=>{generation++;preparing=false;budgetMiB=miB;limit=Math.max(2,Math.floor(miB*1024*1024/bytesPerFrame));pinned.clear();trim();},
      dispose:()=>{disposed=true;generation++;preparing=false;queue.dispose();cancelSeek?.();cache.clear();},
      warm:(sourceFrame,fps)=>serial({sourceFrame,fps,visible:true})
    };
  };
})(window);
