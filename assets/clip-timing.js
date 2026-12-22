/* Source-time trims; editor frame units never mutate the stored interval. */
(function(root){
  'use strict';
  const P=typeof module==='object'?require('./project-timing.js'):root.ProjectTiming;
  const grid=p=>p?.time_unit==='project-frames';
  const modern=p=>grid(p)||p?.time_unit==='source-seconds';
  function toProject(p,fps,duration){
    if(grid(p)){P.valid(p);return {...p};}
    const old=p.time_unit==='source-seconds'?p:migrate(p,fps,duration),rate=Math.abs(old.rate),total=Number.isFinite(duration)?count(duration,fps,rate):Infinity;
    const start=Math.min(total-1,Math.max(0,Math.round(old.start_seconds*fps/rate))),freeze=old.start_seconds===old.end_seconds;
    const out={...old,time_unit:'project-frames',start_frame:start,end_frame:old.end_seconds===null?null:freeze?start:Math.max(start,Math.min(total-1,Math.ceil(old.end_seconds*fps/rate-1e-7)-1))};
    delete out.start_seconds;delete out.end_seconds;delete out.frame_display;P.valid(out);return out;
  }
  // Keep the exact selection while editing rates. An explicit trim creates
  // a new playback object and starts a new interval. No extra JSON fields.
  const origins=new WeakMap();
  function rescale(p,ratio,duration,fps,rate=p.rate,timeline){
    const step=Math.abs(rate)/fps,oldStep=step*ratio;
    const original=origins.get(p)??{start:p.start_frame*oldStep,stop:p.end_frame===null?null:(p.end_frame+1)*oldStep,frozen:p.start_frame===p.end_frame};
    const last=Number.isFinite(duration)?count(duration,fps,rate)-1:Infinity;
    const roundFrame=t=>Math.round(snap(t/step));
    let start=Math.min(last,roundFrame(original.start));
    if(original.frozen&&timeline){
      const index=t=>timeline.constant?P.sourceIndex(t,timeline.nominalFps,timeline.frameCount):indexAt(timeline,t);
      const target=index(original.start);
      // At most one adjacent grid point can be closer on the other side.
      if(index(start*step)!==target){
        const neighbor=start+(start*step>original.start?-1:1);
        if(neighbor>=0&&neighbor<=last&&index(neighbor*step)===target)start=neighbor;
      }
    }
    const end=original.stop===null?null:original.frozen?start:Math.min(last,Math.max(start,roundFrame(original.stop)-1));
    const out={...p,rate,start_frame:start,end_frame:end};
    origins.set(out,original);return out;
  }
  function seekTime(timeline,time){
    if(!timeline)throw Error('正在读取视频帧时间表，请稍候');
    const i=timeline.constant?P.sourceIndex(time,timeline.nominalFps,timeline.frameCount):indexAt(timeline,time),lo=timeline.timestamps[i],hi=timeline.timestamps[i+1]??timeline.duration;
    return lo+(hi-lo)/2;
  }
  const snap=n=>Math.round(n*1e9)/1e9;
  const count=(seconds,fps,rate=1)=>Math.max(1,Math.ceil(seconds*fps/Math.abs(rate)-1e-7));
  function validate(p){
    if(grid(p)){P.valid(p);if(["start_seconds","end_seconds","reverse","frame_display"].some(k=>k in p))throw Error("项目帧配置不能混用源秒或旧显示字段");return;}
    if(!Number.isFinite(p.rate)||Math.abs(p.rate)<.1||Math.abs(p.rate)>8||Math.abs(p.rate*100-Math.round(p.rate*100))>1e-7)throw Error('播放速度须为 ±0.10–±8.00 倍，最多两位小数，不能为 0');
    if(!Number.isFinite(p.start_seconds)||p.start_seconds<0||(p.end_seconds!==null&&(!Number.isFinite(p.end_seconds)||p.end_seconds<=p.start_seconds)))throw Error('素材时间区间无效');
    if(!['source','project'].includes(p.frame_display))throw Error('帧数单位无效');
    if(['start_frame','end_frame','reverse'].some(k=>k in p))throw Error('新版素材时间不能混用旧起止帧或倒放字段');
  }
  function migrate(p,fps,duration){
    if(modern(p))return p;
    const out={...p,time_unit:'source-seconds',start_seconds:p.start_frame/fps,end_seconds:p.end_frame===null?null:(p.end_frame+1)/fps,rate:(p.rate??1)*(p.reverse?-1:1),frame_display:'project'};
    if(out.end_seconds!==null&&Number.isFinite(duration)&&out.end_seconds>duration&&out.end_seconds-duration<1/fps+1e-7)out.end_seconds=duration;
    delete out.start_frame;delete out.end_frame;delete out.reverse;return out;
  }
  function bounds(p,duration,fps){
    if(grid(p)){const b=P.bounds(p,duration,fps),rate=Math.abs(p.rate);return {start:b.start*rate,end:b.end*rate,last:b.end*rate,length:b.length*rate,total:b.total,startSeconds:b.start*rate/fps,endSeconds:b.end*rate/fps};}
    const end=p.end_seconds??duration,start=p.start_seconds;
    if(!Number.isFinite(duration)||duration<=0||!Number.isFinite(start)||start<0||!Number.isFinite(end)||end<=start||end>duration+1e-7)throw Error('片段起止点超出原片范围，请重新设置');
    const stop=Math.min(end,duration),last=stop-Math.min(1e-6,(stop-start)/2);
    return {start:start*fps,end:snap(last*fps),last:snap(last*fps),length:(stop-start)*fps,total:count(duration,fps),startSeconds:start,endSeconds:stop};
  }
  function clip(p,elapsed,duration,fps,index=0){
    if(grid(p)){const b=P.bounds(p,duration,fps),s=P.position(b.start,b.end,p.rate,elapsed,index,!!p.alternate_direction,p.end_behavior==='hide');return {sourceFrame:snap(s.frame*Math.abs(p.rate)),visible:s.visible,active:s.active};}
    const b=bounds(p,duration,fps),reverse=(p.rate<0)!==(!!p.alternate_direction&&index>=0&&index%2===1),d=elapsed===null?null:Math.max(0,elapsed)*Math.abs(p.rate);
    const active=d!==null&&d<b.length-1e-7,terminal=elapsed===null?b.last:reverse?b.start:b.last;
    return {sourceFrame:snap(active?(reverse?Math.max(b.start,b.last-d):Math.min(b.last,b.start+d)):terminal),visible:active||p.end_behavior==='freeze',active};
  }
  function indexAt(timeline,time){
    const ts=timeline.timestamps;let lo=0,hi=ts.length;
    while(lo<hi){const mid=(lo+hi)>>1;if(ts[mid]<=time+1e-9)lo=mid+1;else hi=mid;}
    return Math.max(0,Math.min(ts.length-1,lo-1));
  }
  function display(p,duration,fps,timeline){
    if(grid(p)){const b=P.bounds(p,duration,fps);return p.rate<0?{...b,start:b.total-1-b.end,end:b.total-1-b.start}:b;}
    const b=bounds(p,duration,fps),source=p.frame_display==='source';
    if(source&&!timeline)throw Error('尚未读取到原素材帧信息');
    const total=source?timeline.timestamps.length:count(duration,fps,p.rate);
    const start=source?indexAt(timeline,b.startSeconds):Math.floor(b.startSeconds*fps/Math.abs(p.rate)+1e-7);
    const end=source?indexAt(timeline,b.endSeconds-1e-6):Math.ceil(b.endSeconds*fps/Math.abs(p.rate)-1e-7)-1;
    return {start:Math.min(total-1,start),end:Math.max(0,Math.min(total-1,end)),total,length:source?end-start+1:count(b.endSeconds-b.startSeconds,fps,p.rate)};
  }
  function edit(p,edge,frame,duration,fps,timeline){
    if(grid(p)){const total=count(duration,fps,p.rate);if(!Number.isSafeInteger(frame)||frame<0||frame>=total)throw Error('帧数超出范围');const key=p.rate<0?(edge==='start'?'end':'start'):edge,out={...p,[key+'_frame']:p.rate<0?total-1-frame:frame};P.bounds(out,duration,fps);return out;}
    const total=p.frame_display==='source'?timeline?.timestamps.length:count(duration,fps,p.rate);if(!total||!Number.isSafeInteger(frame)||frame<0||frame>=total)throw Error('帧数超出范围');
    const source=p.frame_display==='source',t=source?(edge==='start'?timeline.timestamps[frame]:timeline.timestamps[frame+1]??duration):(edge==='start'?frame:frame+1)*Math.abs(p.rate)/fps;
    const out={...p,[edge==='start'?'start_seconds':'end_seconds']:Math.min(duration,t)};bounds(out,duration,fps);return out;
  }
  const pending=new WeakMap();
  function inspect(file){
    if(pending.has(file))return pending.get(file);
    const task=(async()=>{
      const M=root.Mediabunny||(typeof module==='object'?require('./vendor/mediabunny/mediabunny.cjs'):null);
      const input=new M.Input({formats:[M.MP4,M.QTFF,M.WEBM,M.MATROSKA,M.OGG,M.MPEG_TS],source:new M.BlobSource(file)});
      try{
        const track=await input.getPrimaryVideoTrack();if(!track)throw Error('没有视频轨道');
        const sink=new M.EncodedPacketSink(track),rows=[];
        for await(const packet of sink.packets(undefined,undefined,{metadataOnly:true})){
          if(rows.length>=2000000)throw Error('原素材帧数超过当前读取上限');
          if(packet.timestamp>=-1e-9)rows.push([Math.max(0,packet.timestamp),packet.duration]);
          if(rows.length%4096===0)await new Promise(resolve=>setTimeout(resolve,0));
        }
        rows.sort((a,b)=>a[0]-b[0]);if(!rows.length)throw Error('没有可显示的视频帧');
        if(rows.some((r,i)=>i>0&&r[0]<=rows[i-1][0]))throw Error('素材含重复画面时间戳，无法可靠编号');
        const timestamps=Float64Array.from(rows,r=>r[0]),last=rows.at(-1),duration=await track.computeDuration();
        const end=Math.max(duration,last[0]+last[1]);if(!Number.isFinite(end)||end<=last[0])throw Error('无法读取末帧时长');
        const metrics=await track.computeFrameRateMetrics({targetPacketCount:256}),resolution=await track.getTimeResolution();
        const constant=metrics.frameRateIsConstant&&timestamps[0]<1e-7&&timestamps.every((t,i)=>Math.abs(t-i/metrics.bestGuessFrameRate)<=1/resolution+1e-7);
        return {timestamps,duration:end,frameCount:rows.length,averageFps:rows.length/(end-timestamps[0]),nominalFps:metrics.bestGuessFrameRate,constant};
      }finally{input.dispose();}
    })();pending.set(file,task);return task;
  }
  const api={grid,toProject,rescale,seekTime,modern,snap,count,validate,migrate,bounds,clip,indexAt,display,edit,inspect};
  if(typeof module==='object')module.exports=api;else root.ClipTiming=api;
})(typeof window==='object'?window:globalThis);
