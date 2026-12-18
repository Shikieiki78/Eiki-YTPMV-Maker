(function(root){
  'use strict';
  root.createTrackExportUI=function({current,stop,transport,fps,toast}){
    const el=id=>document.getElementById('track-'+id);
    const dialog=el('export-dialog'),fields=el('export-fields'),form=el('export-form');
    const status=el('status'),progress=el('progress'),start=el('start'),cancel=el('cancel');
    let track,plan,scan,job;
    function message(text,error=false){
      status.hidden=!text;status.textContent=text;status.dataset.error=String(error);
    }
    function dimensions(){
      const size=el('size').value;
      if(size==='custom')return;
      const [w,h]=size==='source'?[track.W,track.H]:size.split('x');
      el('width').value=w;el('height').value=h;
    }
    function readOptions(){
      const format=el('format').value,background=el('background').value;
      const width=el('width').valueAsNumber,height=el('height').valueAsNumber;
      if(![width,height].every(n=>Number.isSafeInteger(n)&&n>=1&&n<=16384))
        throw Error('画布宽高须为 1 至 16384 的整数。');
      const all=el('range').value==='all';
      const start=all?0:el('first').valueAsNumber,end=all?track.total-1:el('last').valueAsNumber;
      if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||end<start||end>=track.total)
        throw Error('请输入 0 至 '+(track.total-1)+' 之间的项目帧，结束帧须大于或等于起始帧。');
      const fpsMode=el('fps').value;
      let rate=fpsMode==='project'?track.fps:Number(fpsMode);
      if(fpsMode==='custom')rate=el('rate').valueAsNumber;
      if(!Number.isFinite(rate)||rate<1||rate>120)throw Error('输出帧率须在 1 至 120 fps 之间。');
      const ntsc={23.976:24000,29.97:30000,59.94:60000};
      if(ntsc[rate])rate=ntsc[rate]/1001;
      return {width,height,start,end,rate,format,crop:el('crop').value==='crop',
        quality:el('quality').value,color:background==='custom'?el('color').value:background};
    }
    async function refresh(){
      scan?.abort();plan=null;start.disabled=true;
      const controller=new AbortController();scan=controller;
      const signal=controller.signal;
      message('');
      el('summary').textContent='';
      const format=el('format').value;
      el('quality-row').hidden=format==='png';el('background-row').hidden=format!=='solid';
      el('frames-row').hidden=el('range').value==='all';el('rate').hidden=el('fps').value!=='custom';
      try{
        const options=readOptions();
        const sequence=TrackRenderer.sequence(track,options);
        const view=await sequence.layout(signal,(i,n)=>{
          el('summary').textContent='计算裁切范围 · '+Math.floor(i*100/n)+'%';
        });
        if(signal.aborted)return;
        const units=format==='png'?sequence.count+' 张 PNG':(format==='pair'?'2 个 MP4':'1 个 MP4')+' · '+sequence.count+' 帧';
        el('summary').textContent=view.width+' × '+view.height+'　'+Number(options.rate.toFixed(3))+' fps　'+units+'　'+(sequence.count/options.rate).toFixed(2)+' 秒';
        if(!window.showDirectoryPicker)throw Error('请用桌面版 Chrome 或 Edge 在本机打开动效台，以便选择输出文件夹。');
        await TrackExport.checkOutput(view,options);
        if(signal.aborted)return;
        plan={sequence,view,options,track};start.disabled=false;
      }catch(e){if(!signal.aborted)message(e.message,true);}
    }
    fields.addEventListener('input',event=>{
      switch(event.target.id){
        case 'track-size':dimensions();break;
        case 'track-width':case 'track-height':el('size').value='custom';break;
        case 'track-color':el('background').value='custom';break;
        case 'track-background':if(el('background').value!=='custom')el('color').value=el('background').value;break;
      }
      refresh();
    });
    document.getElementById('export-video-btn').onclick=()=>{
      stop();
      try{
        track=TrackRenderer.snapshot(current(),transport.exportTimeline(),fps());
      }catch(e){toast(e.message);return;}
      el('export-name').textContent=track.s.name;
      el('fps').options[0].text='跟随项目（'+track.fps+'）';
      el('range').options[0].text='完整项目（0 – '+(track.total-1)+' 帧）';
      el('first').value=0;el('last').value=track.total-1;
      el('first').max=el('last').max=track.total-1;
      if(!el('rate').value)el('rate').value=track.fps;
      cancel.textContent='取消';el('range').value='all';dimensions();
      dialog.showModal();refresh();
    };
    function dismiss(){
      if(job){
        job.abort();cancel.disabled=true;message('正在取消并清理本次输出…');
      }else dialog.close();
    }
    cancel.onclick=el('export-close').onclick=dismiss;
    dialog.oncancel=e=>{e.preventDefault();dismiss();};
    dialog.onclose=()=>{scan?.abort();plan=null;track=null;};
    form.onsubmit=async event=>{
      event.preventDefault();
      if(!plan||job)return;
      const controller=new AbortController();job=controller;
      const signal=controller.signal;
      start.disabled=fields.disabled=el('export-close').disabled=true;
      cancel.textContent='取消导出';message('');
      try{
        const parent=await window.showDirectoryPicker({mode:'readwrite',id:'ytpmv-track-output'});
        signal.throwIfAborted();
        progress.hidden=false;progress.max=plan.sequence.count;progress.value=0;
        message('正在准备导出…');
        const folder=await TrackExport.run({...plan,parent,signal,progress:(done,total)=>{
          progress.value=done;
          message(done===total?'正在写入文件…':'正在导出　'+done+' / '+total+' 帧');
        }});
        message('已导出到 '+parent.name+' / '+folder);
      }catch(error){
        if(error.name==='AbortError')message(signal.aborted?'已取消导出。':'');
        else if(error.name==='PartialOutputError')message(error.message,true);
        else if(['NotAllowedError','SecurityError','NoModificationAllowedError'].includes(error.name))
          message('无法写入该文件夹，请选择有写入权限的普通文件夹，并允许浏览器保存文件。',true);
        else if(error.name==='QuotaExceededError')message('可用空间不足，请清理磁盘或更换输出目录。',true);
        else message('导出失败，'+error.message,true);
      }finally{
        job=null;progress.hidden=true;cancel.textContent='关闭';
        start.disabled=fields.disabled=cancel.disabled=el('export-close').disabled=false;
      }
    };
  };
})(window);
