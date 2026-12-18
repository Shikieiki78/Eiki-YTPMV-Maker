// Standard CSS easing curves plus a symmetric smoothstep.
(function(root){
  const curves=[
    ['linear','线性',[0,0,1,1]],
    ['ease','缓动',[.25,.1,.25,1]],
    ['ease-in','缓入',[.42,0,1,1]],
    ['ease-out','缓出',[0,0,.58,1]],
    ['ease-in-out','缓入缓出',[.42,0,.58,1]],
    ['smoothstep','平滑过渡',[1/3,0,2/3,1]]
  ].map(([id,name,control_points])=>({type:'cubic-bezier',id,name,control_points}));
  const catalog={curves,motion:curves[3],flash:curves[3]};
  if(typeof module==='object')module.exports=catalog;else root.CurveCatalog=catalog;
})(typeof window==='object'?window:globalThis);
