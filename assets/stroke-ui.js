(function(root){
  root.createStrokeEditor=function({current,changed,applyAll,toast}){
    const $=id=>document.getElementById(id),S=FrameStroke;let dragging=false;
    const settings=()=>current()?.settings.geometry.frame.stroke;
    function sync(){const s=settings();if(!s)return;const c=s.color;
      $('stroke-width').value=s.width_px;if(document.activeElement!==$('stroke-width-number'))$('stroke-width-number').value=+s.width_px.toFixed(2);$('stroke-alignment').value=s.alignment;$('stroke-scale').checked=s.scale_with_frame;
      $('stroke-color-mode').value=c.mode;$('stroke-gray-panel').hidden=c.mode!=='gray';$('stroke-custom-panel').hidden=c.mode!=='custom';$('stroke-gray').value=c.gray;$('stroke-gray-value').textContent=c.gray;
      for(const [i,k] of ['h','s','v'].entries()){$('stroke-'+k).value=c.hsv[i];$('stroke-'+k+'-value').textContent=+(c.hsv[i]).toFixed(2)+(i?'%':'°');}
      const [h,sat,v]=c.hsv;$('stroke-sv').style.setProperty('--hue',h);$('stroke-eye').style.left=sat+'%';$('stroke-eye').style.top=100-v+'%';$('stroke-sv').setAttribute('aria-label',`颜色选择：饱和度 ${sat.toFixed(2)}%，明度 ${v.toFixed(2)}%`);
      $('stroke-hex').value=S.hex(c);$('stroke-hex').removeAttribute('aria-invalid');$('stroke-swatch').style.background=S.hex(c);
    }
    function apply(){changed();sync();}
    for(const id of ['stroke-width','stroke-width-number']){$(id).oninput=()=>{const s=settings(),n=Number($(id).value);if(s&&$(id).value!==''&&Number.isFinite(n)&&n>=0&&n<=50){s.width_px=n;apply();}};$(id).onchange=sync;}
    $('stroke-alignment').onchange=()=>{settings().alignment=$('stroke-alignment').value;apply();};$('stroke-scale').onchange=()=>{settings().scale_with_frame=$('stroke-scale').checked;apply();};
    $('stroke-color-mode').onchange=()=>{settings().color.mode=$('stroke-color-mode').value;apply();};
    $('stroke-gray').oninput=()=>{settings().color.gray=Number($('stroke-gray').value);apply();};
    ['h','s','v'].forEach((k,i)=>$('stroke-'+k).oninput=()=>{settings().color.hsv[i]=Number($('stroke-'+k).value);apply();});
    function pick(e){if(!settings())return;const r=$('stroke-sv').getBoundingClientRect(),c=settings().color;c.hsv[1]=S.clamp((e.clientX-r.left)/r.width*100,0,100);c.hsv[2]=100-S.clamp((e.clientY-r.top)/r.height*100,0,100);apply();}
    $('stroke-sv').onpointerdown=e=>{if(e.button!==0||!settings())return;e.preventDefault();dragging=true;e.currentTarget.focus();e.currentTarget.setPointerCapture(e.pointerId);pick(e);};
    $('stroke-sv').onpointermove=e=>{if(dragging)pick(e);};$('stroke-sv').onpointerup=$('stroke-sv').onpointercancel=e=>{dragging=false;if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);};
    $('stroke-sv').onkeydown=e=>{const d={ArrowLeft:[1,-1],ArrowRight:[1,1],ArrowUp:[2,1],ArrowDown:[2,-1]}[e.key];if(d&&settings()){e.preventDefault();const h=settings().color.hsv;h[d[0]]=S.clamp(h[d[0]]+d[1]*(e.shiftKey?10:1),0,100);apply();}};
    $('stroke-hex').oninput=()=>{const s=settings(),hex=S.parseHex($('stroke-hex').value);if(!s||!hex)return;s.color.mode='custom';s.color.hsv=S.hexToHsv(hex,s.color.hsv[0]);const typed=$('stroke-hex').value;apply();$('stroke-hex').value=typed;};
    $('stroke-hex').onchange=()=>{if(!S.parseHex($('stroke-hex').value))toast('请输入 #RRGGBB 或 #RGB 颜色值');sync();};
    $('stroke-copy').onclick=async()=>{if(!settings())return;const value=S.hex(settings().color);try{await navigator.clipboard.writeText(value);toast('已复制 '+value);}catch{$('stroke-hex').focus();$('stroke-hex').select();toast('请按 Ctrl+C 复制颜色值');}};
    $('stroke-apply-all').onclick=()=>{if(settings())applyAll(settings().color);};
    return {sync};
  };
})(window);
