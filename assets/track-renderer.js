/* Deterministic, silent rendering of one selected MIDI binding at source resolution. */
(function(root){
  'use strict';
  const F=root.ProjectFrames,G=root.MaterialGeometry,C=root.CompoundFrame;
  const pause=()=>new Promise(resolve=>setTimeout(resolve,0));

  function snapshot(asset,timeline,fps){
    if(asset?.loadError)throw Error(asset.loadError);
    if(asset?.loading||asset?.replacement)throw Error('正在读取素材，请稍后再试。');
    if(!asset?.url||!asset.source.width||!asset.source.height)throw Error('请先关联素材并等待读取尺寸。');
    const s=structuredClone(asset.settings);
    if(ProjectExchange.incomplete(s)||s.compound_frame?.parts.some(p=>p.motion.unsupported_effects?.length))
      throw Error('当前素材含有网页无法渲染的形状或动效。');
    F.validate(s);
    if(s.compound_frame)C.validate(s);
    let duration,clipLength=1;
    if(asset.kind==='video'){
      if(!asset.timing)throw Error('正在读取原视频帧信息，请稍后再试。');
      duration=Math.min(asset.timing.duration,asset.source.duration_seconds);
      clipLength=ClipTiming.display(s.playback,duration,fps,asset.timing).length;
    }
    const lastNote=timeline.events.at(-1)+s.material_offset_frames-timeline.offset;
    const total=timeline.audioFrames??Math.max(1,timeline.midiFrames-timeline.offset,
      lastNote+Math.max(clipLength,NotePreview.end(s)+1));
    return {s,fps,timeline,total,duration,timing:asset.timing,url:asset.url,W:asset.source.width,H:asset.source.height};
  }
  function sequence(track,options){
    const {s,fps,timeline,W,H,duration}=track;
    const {start,end,rate,width,height}=options;
    const count=Math.ceil((end-start+1)*rate/fps-1e-8);
    const scale=Math.min(width/W,height/H);
    const camera=[scale,0,0,scale,(width-W*scale)/2,(height-H*scale)/2];
    const ctx=FrameCoverage.prepare(s,W,H,fps);
    const stroke=s.geometry.frame.stroke;
    const fixed=s.compound_frame?null:new Path2D(G.outline(s.geometry,W,H));
    // Rate conversion resamples the original grid, never the MIDI or the effect curves.
    function stateAt(i){
      const n=start+Math.floor(i*fps/rate+1e-8);
      const state=F.at(timeline.events,n+timeline.offset,s.material_offset_frames);
      F.sampleLayers(s,state,fps,duration);
      const f=state.frameEffect;
      if(!state.visible||!f.scaleX||!f.scaleY)return null;
      if(s.compound_frame){
        state.path=C.merge(s,W,H,state.elapsedFrames,state.index,fps,false,ctx.booleanCache);
        if(!state.path)return null;
      }else if(ctx.empty)return null;
      state.mask=G.frameMatrix(ctx.basis,W,H,f);
      state.strokeWidth=FrameStroke.pathWidth(stroke,Math.max(f.scaleX,f.scaleY));
      return state;
    }
    function extent(state){
      const m=G.multiply(camera,state.mask);
      const [a,b,c,d,x,y]=m;
      let left,top,right,bottom;
      if(state.path){
        ({left,top,right,bottom}=C.transformedBounds(state.path,m));
      }else{
        const support=(dx,dy)=>FrameCoverage.support(s.geometry,ctx.crop,dx,dy,ctx.vertices);
        left=x-support(-a,-c);right=x+support(a,c);
        top=y-support(-b,-d);bottom=y+support(b,d);
      }
      const pad=stroke.alignment==='inside'?0:state.strokeWidth/2;
      const px=pad*Math.hypot(a,c),py=pad*Math.hypot(b,d);
      return {left:left-px,right:right+px,top:top-py,bottom:bottom+py};
    }
    async function layout(signal,progress){
      let x=0,y=0,w=width,h=height;
      if(options.crop){
        let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
        let tick=performance.now();
        for(let i=0;i<count;i++){
          signal.throwIfAborted();
          const state=stateAt(i);
          if(state){
            const b=extent(state);
            left=Math.min(left,b.left);top=Math.min(top,b.top);
            right=Math.max(right,b.right);bottom=Math.max(bottom,b.bottom);
          }
          if(performance.now()-tick>22){
            progress(i+1,count);await pause();tick=performance.now();
          }
        }
        if(!Number.isFinite(left))throw Error('所选范围内没有可见的素材框，请调整范围或使用完整画布。');
        x=Math.floor(left+1e-6);y=Math.floor(top+1e-6);
        w=Math.ceil(right-1e-6)-x;h=Math.ceil(bottom-1e-6)-y;
      }
      if(options.format!=='png'){
        w+=w%2;h+=h%2;
      }
      if(!(w>0&&h>0&&w<=16384&&h<=16384&&w*h<=67108864))throw Error('输出尺寸超出画布范围，请调整分辨率或裁切设置。');
      return {width:w,height:h,camera:[scale,0,0,scale,camera[4]-x,camera[5]-y]};
    }
    let lastPath,lastShape;
    function draw(context,view,state,source){
      const {width:w,height:h}=view;
      context.resetTransform();context.clearRect(0,0,w,h);
      if(!state)return;
      const {effect,frameEffect}=state;
      let path=fixed;
      let mask=G.multiply(view.camera,state.mask);
      if(state.path){
        if(lastShape!==state.path){
          lastShape=state.path;lastPath=new Path2D(state.path.pathData);
        }
        path=lastPath;
      }else{
        mask=G.multiply(mask,[1,0,0,1,ctx.crop.x,ctx.crop.y]);
      }
      if(effect.opacity>0&&effect.scaleX&&effect.scaleY&&s.geometry.transform.scale){
        context.save();
        context.setTransform(...mask);context.clip(path);
        context.setTransform(...G.multiply(view.camera,G.materialMatrix(ctx.basis,W,H,effect)));
        context.globalAlpha=effect.opacity;
        context.drawImage(source,0,0,W,H);
        context.restore();
      }
      if(state.strokeWidth&&frameEffect.opacity){
        context.save();
        if(stroke.alignment==='outside'){
          const outside=new Path2D();
          outside.rect(0,0,w,h);outside.addPath(path,new DOMMatrix(mask));
          context.clip(outside,'evenodd');
        }
        context.setTransform(...mask);
        if(stroke.alignment==='inside')context.clip(path);
        context.globalAlpha=frameEffect.opacity;
        context.lineJoin='round';context.lineWidth=state.strokeWidth;
        context.strokeStyle=FrameStroke.hex(stroke.color);
        context.stroke(path);context.restore();
      }
    }
    return {count,stateAt,layout,draw};
  }

  // A separate decoder keeps preview seeks and low-resolution cache entries out of the export.
  async function openSource(track,signal){
    const {W,H,url,timing,duration,fps}=track;
    const media=document.createElement(duration===undefined?'img':'video');
    let decoder,pixels,gpuError;
    function close(){
      decoder?.dispose();pixels?.dispose();
      media.removeAttribute('src');
      if(duration!==undefined)media.load();
    }
    try{
      if(duration===undefined){
        media.src=url;await media.decode();
      }else{
        media.muted=true;media.preload='auto';
        await new Promise((resolve,reject)=>{
          const abort=()=>reject(signal.reason);
          const timer=setTimeout(()=>reject(Error('读取原视频超时。')),15000);
          const finish=fn=>()=>{
            clearTimeout(timer);signal.removeEventListener('abort',cancel);
            media.onloadeddata=media.onerror=null;fn();
          };
          const cancel=finish(abort);
          signal.addEventListener('abort',cancel,{once:true});
          media.onloadeddata=finish(resolve);
          media.onerror=finish(()=>reject(Error('读取原视频失败。')));
          media.src=url;
        });
        decoder=createFrameRenderer(media,null,null,null,{maxWidth:W,budgetMiB:128,timeline:()=>timing});
      }
      async function read(state){
        if(!state)return null;
        const source=decoder?await decoder.warm(state.sourceFrame,fps):media;
        signal.throwIfAborted();
        if(!state.effect.pixelEffects?.length)return source;
        pixels??=createPixelRenderer(message=>{gpuError=Error(message);},W);
        const result=pixels.render(source,state.effect.pixelEffects,W,H);
        if(gpuError)throw gpuError;
        return result||source;
      }
      return {read,close};
    }catch(error){close();throw error;}
  }
  root.TrackRenderer={snapshot,sequence,openSource};
})(window);
