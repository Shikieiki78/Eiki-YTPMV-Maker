/* Bézier handles and a browser-local library; applied curves remain self-contained. */
(function(root){
  const NS='http://www.w3.org/2000/svg',KEY='ytpmv.curves.v1';
  const valid=p=>Array.isArray(p)&&p.length===4&&p.every(n=>Number.isFinite(n)&&n>=0&&n<=1);
  const path=(p,pad=24,size=232)=>`M${pad} ${pad+size} C${pad+p[0]*size} ${pad+(1-p[1])*size} ${pad+p[2]*size} ${pad+(1-p[3])*size} ${pad+size} ${pad}`;
  root.createCurveEditor=function({getCurve,getPresets,getContext,onChange,toast}){
    const $=id=>document.getElementById(id),svg=$('curve-svg');let mine=[],filter='library',drag=null;
    try{const saved=JSON.parse(localStorage.getItem(KEY)||'[]');if(!Array.isArray(saved)||saved.length>200||saved.some(p=>typeof p.id!=='string'||!p.id.startsWith('user:')||typeof p.name!=='string'||!p.name||p.name.length>60||!valid(p.control_points))||new Set(saved.map(p=>p.id)).size!==saved.length)throw Error('invalid');mine=saved;}catch{toast('本机曲线库未能读取；仍可使用内置曲线。');}
    const all=()=>[...getPresets(),...mine];
    function store(){try{localStorage.setItem(KEY,JSON.stringify(mine));return true;}catch{toast('浏览器未能保存曲线库，目前仅在本次页面有效；可导出备份。');return false;}}
    function apply(points,preset){if(!getCurve())return;onChange({type:'cubic-bezier',id:preset?.id||'custom',name:preset?.name||'自定义 Bézier',control_points:[...points]});sync();}
    function same(p,c){
      if(!c||!p.control_points.every((n,i)=>n===c.control_points[i]))return false;
      if(p.id===c.id)return true;
      // Older built-ins used a namespace. Keep user presets distinct even for identical handles.
      return typeof c.id==='string'&&!p.id.startsWith('user:')&&!c.id.startsWith('user:')&&
        p.name===c.name&&(c.id.endsWith(':'+p.id)||p.id.endsWith(':'+c.id));
    }
    function sync(){const c=getCurve();if(!c)return;const p=c.control_points;
      $('curve-path').setAttribute('d',path(p));
      for(let i=0;i<2;i++){const x=24+p[i*2]*232,y=256-p[i*2+1]*232,line=$('curve-tangent-'+i),handle=$('curve-handle-'+i);line.setAttribute('x2',x);line.setAttribute('y2',y);handle.setAttribute('cx',x);handle.setAttribute('cy',y);handle.setAttribute('aria-label',`${i?'终点':'起点'}手柄：X ${p[i*2].toFixed(2)}，Y ${p[i*2+1].toFixed(2)}；方向键微调`);}
      p.forEach((v,i)=>{if(document.activeElement!==$('cp-'+i))$('cp-'+i).value=+v.toFixed(2);});
      for(const b of $('curve-library').querySelectorAll('[data-curve-id]')){const preset=all().find(p=>p.id===b.dataset.curveId);b.setAttribute('aria-pressed',String(!!preset&&same(preset,c)));}
      if(drag&&drag.context!==getContext())drag=null;
    }
    function renderLibrary(){
      const container=$('curve-library');container.replaceChildren();const presets=filter==='mine'?mine:getPresets();
      for(const p of presets){
        const cell=document.createElement('div');cell.className='curve-preset-cell';const b=document.createElement('button');b.type='button';b.className='curve-preset';b.dataset.curveId=p.id;b.title=p.name+' · '+p.control_points.join(', ');b.setAttribute('aria-label','应用曲线：'+p.name);
        const thumb=document.createElementNS(NS,'svg');thumb.setAttribute('viewBox','0 0 64 64');thumb.setAttribute('aria-hidden','true');const guide=document.createElementNS(NS,'path');guide.setAttribute('d','M8 8V56H56');guide.setAttribute('class','preset-grid');const curve=document.createElementNS(NS,'path');curve.setAttribute('d',path(p.control_points,8,48));thumb.append(guide);
        for(let i=0;i<2;i++){const x=8+p.control_points[i*2]*48,y=56-p.control_points[i*2+1]*48,tangent=document.createElementNS(NS,'line');tangent.setAttribute('class','preset-tangent '+(i?'end':'start'));for(const [key,value] of Object.entries({x1:i?56:8,y1:i?8:56,x2:x,y2:y}))tangent.setAttribute(key,value);thumb.append(tangent);}
        thumb.append(curve);
        for(let i=0;i<2;i++){const handle=document.createElementNS(NS,'circle');handle.setAttribute('class','preset-handle '+(i?'end':'start'));handle.setAttribute('cx',8+p.control_points[i*2]*48);handle.setAttribute('cy',56-p.control_points[i*2+1]*48);handle.setAttribute('r',2.5);thumb.append(handle);}const label=document.createElement('span');label.textContent=p.name;b.append(thumb,label);b.onclick=()=>apply(p.control_points,p);cell.append(b);
        if(filter==='mine'){const remove=document.createElement('button');remove.type='button';remove.className='curve-preset-remove';remove.textContent='×';remove.title='删除预设：'+p.name;remove.setAttribute('aria-label',remove.title);remove.onclick=()=>{mine=mine.filter(x=>x.id!==p.id);store();renderLibrary();};cell.append(remove);}container.append(cell);
      }
      $('curve-library-empty').hidden=presets.length>0;$('curve-library-export').disabled=!mine.length;
      for(const k of ['library','mine'])$('curve-filter-'+k).setAttribute('aria-pressed',String(filter===k));sync();
    }
    for(const k of ['library','mine'])$('curve-filter-'+k).onclick=()=>{filter=k;renderLibrary();};
    for(let i=0;i<4;i++){const label=document.createElement('label');label.textContent=['x₁','y₁','x₂','y₂'][i];const input=document.createElement('input');Object.assign(input,{type:'number',min:0,max:1,step:.01,id:'cp-'+i});input.setAttribute('aria-label','曲线控制点 '+label.textContent);label.append(input);$('bezier-inputs').append(label);input.oninput=()=>{if(!getCurve()||input.value==='')return;const n=Number(input.value);if(Number.isFinite(n)&&n>=0&&n<=1){const p=[...getCurve().control_points];p[i]=n;apply(p);}};input.onchange=()=>{if(getCurve())input.value=+getCurve().control_points[i].toFixed(2);};}
    function move(e){if(!drag||drag.context!==getContext()||!getCurve())return;const matrix=svg.getScreenCTM();if(!matrix)return;const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse()),p=[...getCurve().control_points];p[drag.index*2]=Math.round(Math.max(0,Math.min(1,(point.x-24)/232))*1000)/1000;p[drag.index*2+1]=Math.round(Math.max(0,Math.min(1,(256-point.y)/232))*1000)/1000;apply(p);}
    for(let i=0;i<2;i++){const handle=$('curve-handle-'+i);handle.onpointerdown=e=>{if(e.button!==0||!getCurve())return;e.preventDefault();handle.focus();drag={index:i,context:getContext()};handle.setPointerCapture(e.pointerId);};handle.onpointermove=move;handle.onpointerup=handle.onpointercancel=e=>{drag=null;if(handle.hasPointerCapture(e.pointerId))handle.releasePointerCapture(e.pointerId);};handle.onlostpointercapture=()=>{drag=null;};handle.onkeydown=e=>{const d={ArrowLeft:[0,-1],ArrowRight:[0,1],ArrowUp:[1,1],ArrowDown:[1,-1]}[e.key];if(d&&getCurve()){e.preventDefault();const p=[...getCurve().control_points],j=i*2+d[0];p[j]=Math.round(Math.max(0,Math.min(1,p[j]+d[1]*(e.shiftKey?0.1:0.01)))*1000)/1000;apply(p);}};}
    $('curve-save').onclick=()=>{const c=getCurve();if(!c)return;if(mine.length>=200){toast('曲线库最多保存 200 条，请先导出或删除不需要的预设');return;}const base=$('curve-preset-name').value.trim()||'我的曲线';let name=base,n=2;while(mine.some(p=>p.name===name))name=base+' ('+(n++)+')';const p={id:'user:'+(globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2)),name,control_points:[...c.control_points]};mine.push(p);const saved=store();filter='mine';apply(p.control_points,p);renderLibrary();$('curve-preset-name').value='';if(saved)toast('曲线已保存到本机预设：'+name);};
    $('curve-library-export').onclick=()=>{if(!mine.length)return;const data={id:'user-library',name:'我的曲线',curves:mine.map(p=>({...p,control_points:[...p.control_points]}))},url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='我的曲线.presets.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);};
    renderLibrary();
    return {sync,refreshPresets:renderLibrary,progress(sample){$('curve-dot').setAttribute('cx',24+232*sample.progress);$('curve-dot').setAttribute('cy',256-232*sample.eased);}};
  };
})(window);
