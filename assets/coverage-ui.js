(function(root){
  root.createCoverageIndicator=function({current,getKind,fps=()=>60}){
    const indicator=document.getElementById('coverage-check'),icon=document.getElementById('coverage-icon');
    let token=0,timer;
    function display(state,message){indicator.dataset.state=state;icon.textContent={pending:'…',checking:'…',safe:'✓',warning:'!',unknown:'?'}[state];indicator.title=message;indicator.setAttribute('aria-label','出框检测：'+message);}
    function invalidate(delay=120){
      clearTimeout(timer);const id=++token,a=current(),unavailable=!a?.source.width||!a?.source.height;
      display(unavailable?'unknown':'pending',unavailable?'请先添加或关联素材。':'等待更新。');
      if(ProjectExchange.incomplete(a?.settings)){display('unknown','包含未支持的效果或素材框，无法完整检测出框。');delete indicator.dataset.checked;return;}
      if(unavailable||getKind()!=='effects')return;
      timer=setTimeout(()=>{
        const start=performance.now(),scan=FrameCoverage.createScan(JSON.parse(JSON.stringify(a.settings)),a.source.width,a.source.height,fps());
        display('checking','正在检查全部翻转及旋转方向。');
        function chunk(){
          if(id!==token)return;
          if(!scan.step()){timer=setTimeout(chunk,0);return;}
          const r=scan.result,ms=performance.now()-start;indicator.dataset.durationMs=ms.toFixed(2);indicator.dataset.checked=r.checked;
          display(r.outside?'warning':'safe',(r.outside?('检测到当前动效设置存在素材框超出素材的帧。'+(r.first.frame===null?'首音前':`第 ${r.first.index+1} 种方向的第 ${r.first.frame} 帧`)+`，最大超出 ${r.worst_px.toFixed(2)} px。`):r.empty?'当前框无面积。':'当前动效未发现出框。'));
        }
        chunk();
      },delay);
    }

    return {invalidate};
  };
})(window);
