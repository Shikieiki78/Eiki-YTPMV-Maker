/* Defaults are obtained from the same factories as Add Effect / New Material. */
(function(root){
  root.installResetControls=function({defaults,current,selectedFrame,effectSettings,fps,stop,changed,sync}){
    const $=id=>document.getElementById(id),F=ProjectFrames;
    function button(parent,id,title,action,text='↺'){if(!parent)return;const b=document.createElement('button');b.id='reset-'+id;b.type='button';b.className='reset-button';b.title=title;b.setAttribute('aria-label',title);b.textContent=text;b.onclick=e=>{e.preventDefault();e.stopPropagation();if(!current())return;document.activeElement?.blur();stop();action();changed();sync();};parent.append(b);return b;}
    function module(id,title,action){const el=$(id),row=document.createElement('div');row.className='reset-module-row';el.prepend(row);button(row,id,title,action,'重置');}
    function freshFrame(){const a=current(),g=F.defaults(fps()).geometry;return StartupDefaults.applyFrame(g,defaults().frame.appearance,a.source.width||960,a.source.height||540);}
    module('material-transform-controls','重置素材移动、旋转和缩放',()=>{current().settings.geometry.transform={position_px:[0,0],rotation_deg:0,scale:1};});
    module('frame-options','重置当前素材框的尺寸与形状参数',()=>{const f=selectedFrame?selectedFrame():current().settings.geometry.frame,d=freshFrame();const s=current().settings,part=s.compound_frame?.parts.find(p=>(p.frame||s.geometry.frame)===f);if(part){part.offset_px=[0,0];part.angle_deg=0;}for(const key of ['width_px','height_px','radius_px','aspect','locked','ratio','points','outer_radius_px','inner_radius_px','round_corners_px','rotation_deg']){if(d[key]!==undefined)f[key]=d[key];}if(f.shape==='star'&&d.shape!=='star'){f.points=5;f.inner_radius_px=f.outer_radius_px/2;f.rotation_deg=0;}f.round_corners_px=d.round_corners_px||0;});
    module('stroke-settings','重置描边',()=>{current().settings.geometry.frame.stroke=structuredClone(defaults().frame.stroke);});
    module('motion-options','重置当前层动效选项',()=>{const s=effectSettings(),d=StartupDefaults.settings(defaults(),fps()),layer=s===current().settings?d:d.frame_effect;s.flip=structuredClone(layer.flip);s.rotation=structuredClone(layer.rotation);if(s===current().settings)s.playback.alternate_direction=d.playback.alternate_direction;});
  };
})(window);
