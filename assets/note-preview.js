/* Preview-only clock. Does not change MIDI timing, clip bounds or effect curves. */
(function(root){
  const F=typeof module==='object'?require('./frames.js'):root.ProjectFrames;
  const end=s=>Math.max(0,F.effectDuration(s||{effects:[]}),...F.activeFrameLayers(s).map(F.effectDuration));
  // An effect has a scrub-only endpoint. Every selected video frame is playable.
  function range(s,clipFrames=0){
    const duration=end(s);
    if(duration>0)return {last:duration,period:duration};
    return {last:Math.max(0,clipFrames-1),period:clipFrames};
  }
  const clamp=(frame,last)=>Math.max(0,Math.min(last,Math.round(frame)));
  // Duration D is D frame intervals; the endpoint D remains available to scrub.
  const loop=(start,elapsed,period)=>period>0?(clamp(start,period-1)+Math.max(0,elapsed))%period:0;
  const api={end,range,clamp,loop};if(typeof module==='object')module.exports=api;else root.NotePreview=api;
})(typeof window==='object'?window:globalThis);
