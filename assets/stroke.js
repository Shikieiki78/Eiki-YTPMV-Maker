/* Source-pixel stroke contract and HSV color conversion. */
(function(root){
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  function hsvToHex([h,s,v]){h=((h%360)+360)%360/60;s/=100;v/=100;const c=v*s,x=c*(1-Math.abs(h%2-1)),m=v-c;const rgb=[[c,x,0],[x,c,0],[0,c,x],[0,x,c],[x,0,c],[c,0,x]][Math.floor(h)];return '#'+rgb.map(n=>Math.round((n+m)*255).toString(16).padStart(2,'0')).join('').toUpperCase();}
  function parseHex(text){let h=text.trim().replace(/^#/,'');if(/^[\da-f]{3}$/i.test(h))h=h.split('').map(c=>c+c).join('');return /^[\da-f]{6}$/i.test(h)?'#'+h.toUpperCase():null;}
  function hexToHsv(hex,previousHue=0){const rgb=hex.slice(1).match(/../g).map(n=>parseInt(n,16)/255),max=Math.max(...rgb),min=Math.min(...rgb),d=max-min;let h=previousHue;if(d){const i=rgb.indexOf(max);h=60*(i===0?((rgb[1]-rgb[2])/d+6)%6:i===1?(rgb[2]-rgb[0])/d+2:(rgb[0]-rgb[1])/d+4);}return [h,max?d/max*100:0,max*100];}
  function defaults(){return {width_px:0,alignment:'center',scale_with_frame:false,color:{mode:'gray',gray:255,hsv:[0,0,100]}};}
  function hex(color){return color.mode==='gray'?'#'+Math.round(color.gray).toString(16).padStart(2,'0').repeat(3).toUpperCase():hsvToHex(color.hsv);}
  function validate(s){const c=s?.color,h=c?.hsv;if(!s||!Number.isFinite(s.width_px)||s.width_px<0||s.width_px>50||!['inside','outside','center'].includes(s.alignment)||typeof s.scale_with_frame!=='boolean'||!c||!['gray','custom'].includes(c.mode)||!Number.isInteger(c.gray)||c.gray<0||c.gray>255||!Array.isArray(h)||h.length!==3||!h.every(Number.isFinite)||h[0]<0||h[0]>360||h[1]<0||h[1]>100||h[2]<0||h[2]>100)throw Error('素材框描边设置无效');return s;}
  function pathWidth(stroke,scale){return stroke.width_px*(stroke.alignment==='center'?1:2)/(stroke.scale_with_frame?1:scale);}
  const api={clamp,defaults,validate,hex,hsvToHex,hexToHsv,parseHex,pathWidth};if(typeof module==='object')module.exports=api;else root.FrameStroke=api;
})(typeof window==='object'?window:globalThis);
