/* Incremental PNG and H.264 output using the bundled Mediabunny browser distribution. */
(function(root){
  'use strict';
  function canvas(view,options={}){
    const element=document.createElement('canvas');
    element.width=view.width;element.height=view.height;
    const context=element.getContext('2d',options);
    if(!context)throw Error('无法创建导出画布，请降低分辨率。');
    context.imageSmoothingQuality='high';
    return context;
  }

  function fileStem(name){
    const clean=name.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').trim().slice(0,80).replace(/[. ]+$/,'');
    return clean||'轨道';
  }

  async function createDestination(parent,stem){
    // Every run owns a fresh directory. Rollback only removes files opened by this run.
    const name=stem+'-'+crypto.randomUUID().slice(0,12);
    try{
      await parent.getDirectoryHandle(name);
      throw Error('输出目录已存在，请重新导出。');
    }catch(error){if(error.name!=='NotFoundError')throw error;}
    const folder=await parent.getDirectoryHandle(name,{create:true});
    const created=[];
    async function open(filename){
      const file=await folder.getFileHandle(filename,{create:true});
      created.push(filename);
      return file.createWritable();
    }
    async function rollback(){
      for(const filename of created)await folder.removeEntry(filename);
      await parent.removeEntry(name);
    }
    return {name,open,rollback};
  }

  async function writePng(ctx,destination,filename){
    const blob=await new Promise(resolve=>ctx.canvas.toBlob(resolve,'image/png'));
    if(!blob)throw Error('PNG 编码失败，请降低分辨率。');
    const file=await destination.open(filename);
    try{
      await file.write(blob);await file.close();
    }catch(error){
      await file.abort().catch(()=>{});throw error;
    }
  }

  async function mp4(ctx,destination,filename,options){
    const M=root.Mediabunny;
    const file=await destination.open(filename);
    let output;
    try{
      const target=new M.StreamTarget(file,{chunked:true,chunkSize:2*1024*1024});
      output=new M.Output({target,format:new M.Mp4OutputFormat({fastStart:false})});
      const source=new M.CanvasSource(ctx.canvas,{
        codec:'avc',quality:options.quality,keyFrameInterval:2
      });
      output.addVideoTrack(source,{frameRate:options.rate});
      await output.start();
      return {
        add:i=>source.add(i/options.rate,1/options.rate),
        finish:()=>output.finalize(),
        cancel:()=>output.cancel()
      };
    }catch(error){
      await output?.cancel().catch(()=>{});
      await file.abort().catch(()=>{});throw error;
    }
  }

  // getImageData returns straight RGB. Compositing on black here would apply alpha
  // twice in the editor. Extend edge color within each 4:2:0 chroma block.
  function splitMatte(ctx,color,matte,gray){
    const {width,height}=ctx.canvas;
    const image=ctx.getImageData(0,0,width,height);
    const rgb=image.data,mask=gray.data,stride=width*4;
    for(let y=0;y<height;y+=2){
      for(let x=0;x<width;x+=2){
        const a=y*stride+x*4,b=a+4,c=a+stride,d=c+4;
        let pick=a;
        if(rgb[b+3]>rgb[pick+3])pick=b;
        if(rgb[c+3]>rgb[pick+3])pick=c;
        if(rgb[d+3]>rgb[pick+3])pick=d;
        for(let k=0;k<4;k++){
          const j=a+(k&1)*4+(k>>1)*stride;
          const alpha=rgb[j+3];
          mask[j]=mask[j+1]=mask[j+2]=alpha;mask[j+3]=255;
          if(!alpha){rgb[j]=rgb[pick];rgb[j+1]=rgb[pick+1];rgb[j+2]=rgb[pick+2];}
          rgb[j+3]=255;
        }
      }
    }
    color.putImageData(image,0,0);matte.putImageData(gray,0,0);
  }

  async function checkOutput(view,options){
    if(options.format==='png')return;
    const M=root.Mediabunny;
    if(!M||!root.VideoEncoder)throw Error('当前浏览器没有可用的视频编码器，请选择 PNG 序列。');
    const quality={standard:M.QUALITY_MEDIUM,high:M.QUALITY_HIGH,maximum:M.QUALITY_VERY_HIGH}[options.quality];
    const supported=await M.canEncodeVideo('avc',{width:view.width,height:view.height,frameRate:options.rate,quality}).catch(()=>false);
    if(!supported)throw Error('无法按此尺寸和帧率编码 H.264，请降低分辨率或帧率，或选择 PNG 序列。');
    return quality;
  }

  async function run({track,sequence,view,options,parent,signal,progress}){
    const {format,rate}=options;
    const png=format==='png',dual=format==='pair';
    const stem=fileStem(track.s.name);
    const quality=await checkOutput(view,options);
    signal.throwIfAborted();
    const ctx=canvas(view,{willReadFrequently:dual});
    const color=dual?canvas(view,{alpha:false}):ctx;
    const matte=dual?canvas(view,{alpha:false}):null;
    const gray=matte?.createImageData(view.width,view.height);
    let source,destination;
    const writers=[];
    try{
      source=await TrackRenderer.openSource(track,signal);
      signal.throwIfAborted();
      destination=await createDestination(parent,stem);
      if(!png){
        const encoding={rate,quality};
        const name=dual?stem+'-画面.mp4':stem+'-纯色底.mp4';
        writers.push(await mp4(color,destination,name,encoding));
        if(dual)writers.push(await mp4(matte,destination,stem+'-亮度遮罩.mp4',encoding));
      }
      let tick=performance.now();
      for(let i=0;i<sequence.count;i++){
        signal.throwIfAborted();
        const state=sequence.stateAt(i);
        const frame=await source.read(state);
        signal.throwIfAborted();
        sequence.draw(ctx,view,state,frame);
        if(png){
          const number=String(i).padStart(6,'0');
          await writePng(ctx,destination,stem+'-'+Number(rate.toFixed(3))+'fps-'+number+'.png');
        }else{
          if(dual)splitMatte(ctx,color,matte,gray);
          else{
            ctx.save();ctx.globalCompositeOperation='destination-over';
            ctx.fillStyle=options.color;ctx.fillRect(0,0,view.width,view.height);ctx.restore();
          }
          for(const writer of writers)await writer.add(i);
        }
        if(performance.now()-tick>50||i===sequence.count-1){
          progress(i+1,sequence.count);
          await new Promise(resolve=>setTimeout(resolve,0));tick=performance.now();
        }
      }
      for(const writer of writers){signal.throwIfAborted();await writer.finish();}
      signal.throwIfAborted();
      return destination.name;
    }catch(error){
      await Promise.allSettled(writers.map(writer=>writer.cancel()));
      if(destination){
        try{await destination.rollback();}
        catch(cause){
          const status=signal.aborted?'已取消导出':'导出中断';
          const failure=Error(status+'，部分文件未能清理，请检查目录「'+destination.name+'」。',{cause});
          failure.name='PartialOutputError';throw failure;
        }
      }
      throw error;
    }finally{
      source?.close();
      ctx.canvas.width=color.canvas.width=0;
      if(matte)matte.canvas.width=0;
    }
  }
  root.TrackExport={checkOutput,run};
})(window);
