/* Shared, renderer-independent timing and configuration contract. */
(function(root){
  'use strict';
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  function bezier(t,p){
    t=clamp(t,0,1);if(t===0||t===1)return t;
    const c=(u,a,b)=>3*(1-u)*(1-u)*u*a+3*(1-u)*u*u*b+u*u*u;
    let lo=0,hi=1;
    // Bounded inversion also handles Flow's (1,0,0,1) stationary X tangent.
    for(let i=0;i<54;i++){const u=(lo+hi)/2;if(c(u,p[0],p[2])<t)lo=u;else hi=u;}
    return c((lo+hi)/2,p[1],p[3]);
  }
  function defaults(){return {name:'',track:'',scale:{start:1.3,end:1,duration_ms:350,anchor:[0.5,0.5],curve:{type:'cubic-bezier',id:'ease-out',name:'柔和减速',control_points:[0,0,0.58,1]}},flip:{enabled:false,first_note:'original',mode:'alternate-on-note-on'},fit:'cover',material_offset_ms:0,playback:{restart_on_note:true,start_seconds:0,end_seconds:null,end_behavior:'freeze'}};}
  function sample(settings,elapsedMs,noteIndex){const p=elapsedMs===null?1:clamp(elapsedMs/settings.scale.duration_ms,0,1);const q=bezier(p,settings.scale.curve.control_points);return {progress:p,eased:q,scale:settings.scale.start+(settings.scale.end-settings.scale.start)*q,mirror:settings.flip.enabled&&noteIndex%2===1?-1:1};}
  function validateSettings(s){
    const number=(x,a,b)=>typeof x==='number'&&Number.isFinite(x)&&x>=a&&x<=b;
    if(!s||typeof s.name!=='string'||typeof s.track!=='string'||!s.scale||!s.flip||!s.playback)throw Error('缺少素材设置字段');
    if(!number(s.scale.start,0,3)||!number(s.scale.end,0,3)||!number(s.scale.duration_ms,20,3000))throw Error('缩放比例或时长超出支持范围');
    const p=s.scale.curve?.control_points;
    if(s.scale.curve?.type!=='cubic-bezier'||!Array.isArray(p)||p.length!==4||!p.every(v=>number(v,0,1)))throw Error('此版曲线的四个控制点必须在 0～1 之间');
    if(!Array.isArray(s.scale.anchor)||s.scale.anchor.length!==2||!s.scale.anchor.every(v=>number(v,0,1)))throw Error('缩放中心无效');
    if(!['0.5,0.5','0.5,0','0.5,1','0,0.5','1,0.5'].includes(s.scale.anchor.join(',')))throw Error('此版暂不支持这个缩放中心');
    if(!['cover','contain'].includes(s.fit)||typeof s.flip.enabled!=='boolean'||s.flip.first_note!=='original'||s.flip.mode!=='alternate-on-note-on'||s.playback.restart_on_note!==true||!number(s.playback.start_seconds,0,86400))throw Error('素材播放或翻转设置无效');
    if(s.playback.end_seconds!==null&&(!number(s.playback.end_seconds,0,86400)||s.playback.end_seconds<=s.playback.start_seconds))throw Error('片段结束位置必须晚于起始位置');
    if(!['freeze','hide'].includes(s.playback.end_behavior))throw Error('片段结束行为无效');
    if(s.preview_midi!==undefined){const b=s.preview_midi;if(!b||typeof b.file_id!=='string'||!Number.isInteger(b.track_index)||b.track_index<0||!Number.isInteger(b.channel)||b.channel< -1||b.channel>15)throw Error('MIDI 分轨绑定无效');}
    if(!Number.isFinite(s.material_offset_ms))throw Error('素材时间偏移无效');
    return s;
  }
  function normalizeSettings(s){const out=JSON.parse(JSON.stringify(s));if(out.playback){out.playback.restart_on_note=true;out.playback.end_seconds??=null;out.playback.end_behavior??='freeze';}out.material_offset_ms??=0;return out;}
  function clipBounds(playback,duration){
    const start=playback.start_seconds,end=playback.end_seconds??duration;
    if(!Number.isFinite(duration)||duration<=0||!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start||end>duration+1e-7)throw Error('片段起止点超出原片范围，请重新设置');
    // End is an exclusive cut boundary. Offline renderers must use the last PTS < end.
    return {start,end:Math.min(end,duration),length:Math.min(end,duration)-start,terminal:Math.max(start,Math.min(end,duration)-.000001)};
  }
  function clipSample(playback,elapsedMs,duration){
    const b=clipBounds(playback,duration),idle=elapsedMs===null;
    const seconds=idle?0:Math.max(0,elapsedMs/1000),ended=!idle&&seconds>=b.length;
    const active=!idle&&!ended,visible=active||playback.end_behavior==='freeze';
    return {time:active?Math.min(b.start+seconds,b.terminal):b.terminal,visible,active,ended,idle};
  }
  const api={bezier,defaults,sample,validateSettings,normalizeSettings,clipBounds,clipSample};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.MotionEngine=api;
})(typeof window!=='undefined'?window:globalThis);
