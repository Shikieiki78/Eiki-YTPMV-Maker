/* Integer project-frame timeline shared by browser, Node and AE 2021 (ES3). */
(function(root){
 function valid(p){
  if(!p||p.time_unit!=='project-frames'||typeof p.start_frame!=='number'||!isFinite(p.start_frame)||p.start_frame<0||Math.floor(p.start_frame)!==p.start_frame||p.start_frame>6480000||(p.end_frame!==null&&(typeof p.end_frame!=='number'||!isFinite(p.end_frame)||p.end_frame<p.start_frame||Math.floor(p.end_frame)!==p.end_frame||p.end_frame>6480000)))throw Error('选段起止须为非负整数项目帧，终点不能早于起点');
  if(typeof p.rate!=='number'||!isFinite(p.rate)||Math.abs(p.rate)<.1||Math.abs(p.rate)>8||Math.abs(p.rate*100-Math.round(p.rate*100))>1e-7)throw Error('速度须为 ±0.10–±8.00，最多两位小数');
 }
 function bounds(p,duration,fps){
  valid(p);if(!(duration>0)||!isFinite(duration)||(fps!==30&&fps!==60))throw Error('素材时长或项目帧率无效');
  var total=Math.max(1,Math.ceil(duration*fps/Math.abs(p.rate)-1e-7)),end=p.end_frame===null?total-1:Math.min(p.end_frame,total-1);
  if(p.start_frame>=total||end<p.start_frame)throw Error('选段起点超出素材项目帧范围');
  return {start:p.start_frame,end:end,total:total,length:end-p.start_frame+1};
 }
 function ytpmvPosition(start,end,rate,elapsed,index,alternate,hide){
  var freeze=start===end,reverse=(rate<0)!==(alternate&&index>=0&&index%2===1),active=freeze||(elapsed!==null&&elapsed<end-start+1),offset=Math.min(end-start,Math.max(0,elapsed===null?0:Math.floor(elapsed+1e-7)));
  var frame=elapsed===null?end:reverse?start:end;
  if(active)frame=reverse?end-offset:start+offset;
  if(freeze)frame=start;
  return {frame:frame,visible:freeze||active||!hide,active:active};
 }
 function sourceIndex(time,sourceFps,count){return Math.max(0,Math.min(count-1,Math.floor(time*sourceFps+1e-7)));}
 var api={valid:valid,bounds:bounds,position:ytpmvPosition,sourceIndex:sourceIndex};if(typeof module==='object'&&module.exports)module.exports=api;else root.ProjectTiming=api;
})(this);
