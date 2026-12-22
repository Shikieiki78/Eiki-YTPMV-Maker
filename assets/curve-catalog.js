// Public built-ins. Keep the original order, handles and effect defaults.
(function(root){
  const curves=[
    ['linear','预设一',[0,0,1,1]],
    ['long-settle-out','预设二',[0,0,0,1]],
    ['punch-out','预设三',[0,.8,.2,1]],
    ['dramatic-s','预设四',[.8,0,.2,1]],
    ['snap-s','预设五',[1,0,0,1]],
    ['middle-drift','预设六',[0,1,1,0]]
  ].map(([id,name,control_points])=>({type:'cubic-bezier',id,name,control_points}));
  const catalog={curves,motion:curves[1],flash:curves[2]};
  if(typeof module==='object')module.exports=catalog;else root.CurveCatalog=catalog;
})(typeof window==='object'?window:globalThis);
