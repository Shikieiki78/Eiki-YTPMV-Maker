/* Lightweight catalogue demos: no media decoding and no per-frame JS loop. */
(function(root){
  root.createEffectPicker=function({settings,target,active,onSelect,onActivate,onRemove,onReset,curve,unsupportedActive}){
    const $=id=>document.getElementById(id),picker=$('effect-picker'),editor=$('effect-editor');
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');let opened=false,inView=false,animations=[],listKey=null;
    function stop(){for(const a of animations)a.cancel();animations=[];}
    function animate(){
      stop();if(!opened||!inView||document.hidden||reduced.matches)return;
      const easing='cubic-bezier('+curve().join(',')+')';
      animations.push($('demo-pulse').animate([
        {transform:'scale(1.25)',offset:0,easing},
        {transform:'scale(1)',offset:.7},{transform:'scale(1)',offset:1}
      ],{duration:500,iterations:Infinity}));
      animations.push($('demo-translate').animate([
        {transform:'translateX(-25%)',offset:0,easing},
        {transform:'translateX(25%)',offset:.7},{transform:'translateX(25%)',offset:1}
      ],{duration:500,iterations:Infinity}));
      animations.push($('demo-opacity').animate([{opacity:1},{opacity:0,offset:.85},{opacity:0}],{duration:1000,iterations:Infinity,easing:'linear'}));
      animations.push($('demo-rotate').animate([{transform:'rotate(-30deg)',offset:0,easing},{transform:'rotate(30deg)',offset:.7},{transform:'rotate(30deg)',offset:1}],{duration:500,iterations:Infinity}));
      animations.push($('demo-shake').animate([{transform:'translate(5px,-4px)'},{transform:'translate(-5px,4px)'},{transform:'translate(3px,3px)'},{transform:'translate(-2px,-2px)'},{transform:'translate(0,0)',offset:.34},{transform:'translate(0,0)'}],{duration:500,iterations:Infinity}));
      if(target()!=='frame'){animations.push($('demo-blur').animate([{filter:'blur(4px)',transform:'scaleX(1.2)'},{filter:'blur(0px)',transform:'scaleX(1)',offset:.34},{filter:'blur(0px)',transform:'scaleX(1)'}],{duration:500,iterations:Infinity}));animations.push($('demo-flash').animate([{backgroundColor:'#fff',easing:'cubic-bezier(0,.8,.2,1)'},{backgroundColor:'#c3ee87',offset:.34},{backgroundColor:'#c3ee87'}],{duration:500,iterations:Infinity}));}
    }
    function setOpen(open){opened=open;picker.hidden=!open;editor.hidden=open;$('effect-picker-open').setAttribute('aria-expanded',String(open));if(open)animate();else stop();}
    function sync(){
      const opaque=settings()?.unsupported_effects||[],unknown=opaque.length>0&&unsupportedActive();const entries=settings()?.effects||[],selected=active(),type=selected?.type,frame=target()==='frame';
      $('effect-controls').classList.toggle('frame-motion',frame);
      $('effect-picker-title').textContent=frame?'添加素材框动效':'添加素材动效';
      picker.querySelector('[role=group]').setAttribute('aria-label',frame?'素材框动效类型':'素材动效类型');
      for(const t of ['shake','blur','flash','opacity'])$(t+'-values').hidden=type!==t;
      for(const t of ['blur','flash'])picker.querySelector('[data-effect='+t+']').hidden=frame;$('pixel-category-title').hidden=false;
      $('motion-options').hidden=false;$('effect-parameters').hidden=!selected;$('scale-values').hidden=type!=='scale';$('translate-values').hidden=type!=='translate';$('rotate-values').hidden=type!=='rotate';$('effect-empty').hidden=unknown||opaque.length>0||entries.length>0;
      // Keep one live editor (including its input handlers) and move it under the expanded row.
      const key=JSON.stringify([frame,selected?.id,unknown,opaque.length,entries.map(e=>[e.id,e.type])]);
      if(key!==listKey){listKey=key;
      const list=$('effect-list'),parameters=$('effect-parameters');
      editor.insertBefore(parameters,$('motion-options'));list.replaceChildren();
      entries.forEach((e,i)=>{
        const expanded=e.id===selected?.id,item=document.createElement('div'),header=document.createElement('div');
        item.className='effect-list-item';header.className='effect-list-header';
        const b=document.createElement('button');b.type='button';b.className='effect-list-select';b.dataset.effectId=e.id;
        b.setAttribute('aria-pressed',String(expanded));b.setAttribute('aria-expanded',String(expanded));if(expanded)b.setAttribute('aria-controls','effect-parameters');
        const icon=document.createElement('i');icon.className=e.type==='scale'?'motion-circle':e.type==='rotate'?'motion-triangle':'motion-square';if(e.type==='opacity')icon.classList.add('motion-opacity');icon.setAttribute('aria-hidden','true');
        if(['shake','blur','flash'].includes(e.type)){icon.className='effect-symbol';const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS(svg.namespaceURI,'path');svg.setAttribute('viewBox','0 0 24 24');path.setAttribute('d',{shake:'M4 7L7 3L10 7M7 3V21M4 17L7 21L10 17M14 7L17 3L20 7M17 3V21M14 17L17 21L20 17',blur:'M3 7Q7.5 3 12 7T21 7M3 12Q7.5 8 12 12T21 12M3 17Q7.5 13 12 17T21 17',flash:'M12 2L14.7 9.3L22 12L14.7 14.7L12 22L9.3 14.7L2 12L9.3 9.3Z'}[e.type]);svg.append(path);icon.append(svg);}
        if(e.type==='rotate'){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),polygon=document.createElementNS(svg.namespaceURI,'polygon');svg.setAttribute('viewBox','0 0 100 100');polygon.setAttribute('points','50,6 95,92 5,92');svg.append(polygon);icon.append(svg);}
        const label=document.createElement('span');label.textContent=(i+1)+'. '+({scale:'缩放',translate:'平移',rotate:'旋转',shake:'屏幕震动',blur:'线性模糊',flash:'闪光',opacity:'不透明度'}[e.type]);
        const arrow=document.createElement('span');arrow.className='effect-chevron';arrow.textContent=expanded?'⌃':'⌄';arrow.setAttribute('aria-hidden','true');
        b.append(icon,label,arrow);b.onclick=()=>{onActivate(e.id);list.querySelectorAll('.effect-list-select')[i]?.focus({preventScroll:true});};
        const remove=document.createElement('button');remove.type='button';remove.className='effect-list-remove';remove.textContent='×';remove.title='移除此动效';remove.setAttribute('aria-label','移除'+label.textContent);
        remove.onclick=()=>{onRemove(e.id);const buttons=list.querySelectorAll('.effect-list-select');(buttons[Math.min(i,buttons.length-1)]||$('effect-picker-open')).focus({preventScroll:true});};
        const reset=document.createElement('button');reset.type='button';reset.className='effect-list-reset';reset.textContent='↺';reset.title='重置此动效的参数、时长和曲线';reset.setAttribute('aria-label','重置'+label.textContent);reset.onclick=()=>onReset(e.id);header.append(b,reset,remove);item.append(header);if(expanded)item.append(parameters);list.append(item);
      });
      if(opaque.length){const item=document.createElement('div'),b=document.createElement('button');item.className='effect-list-item unsupported-item';b.type='button';b.className='effect-list-select';b.dataset.effectId='__unsupported__';b.setAttribute('aria-expanded',String(unknown));b.title=opaque.length+' 个效果已保留；当前网页无法预览或编辑';const q=document.createElement('i');q.className='unsupported-icon';q.textContent='?';const label=document.createElement('span');label.textContent='未支持的效果';b.append(q,label);b.onclick=()=>onActivate('__unsupported__');item.append(b);if(unknown){const empty=document.createElement('div');empty.className='unsupported-empty';item.append(empty);}list.append(item);}
      }
      for(const b of picker.querySelectorAll('[data-effect]'))b.removeAttribute('aria-pressed');
    }
    $('effect-picker-open').onclick=()=>{sync();setOpen(true);$('effect-picker-back').focus();};
    $('effect-picker-back').onclick=()=>{setOpen(false);$('effect-picker-open').focus();};
    picker.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();setOpen(false);$('effect-picker-open').focus();}};
    for(const b of picker.querySelectorAll('[data-effect]'))b.onclick=()=>{onSelect(b.dataset.effect);sync();setOpen(false);$('effect-picker-open').focus();};
    new IntersectionObserver(entries=>{inView=entries[0].isIntersecting;animate();}).observe(picker);
    document.addEventListener('visibilitychange',animate);reduced.addEventListener('change',animate);
    return {sync,close:()=>setOpen(false)};
  };
})(window);
