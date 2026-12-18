(function (root) {
  const $ = id => document.getElementById(id);
  const G = root.MaterialGeometry, cache = {};
  function matrix(m) { return 'matrix('+m.join(' ')+')'; }
  function render(asset, state, layout) {
    const s = asset.settings, g = s.geometry, source = state.kind === 'source';
    const W = asset.source.width || 960, H = asset.source.height || 540;
    const merged = CompoundFrame.merge(s,W,H,state.elapsedFrames,state.index,state.fps,source,cache);
    if (cache.drawnShape !== merged) {
      cache.drawnShape=merged;
      cache.pathData=merged?.pathData || '';
    }
    const path = cache.pathData || '';
    const camera = [layout.k,0,0,layout.k,layout.sourceLeft,layout.sourceTop];
    const motion = source ? G.identity() : G.frameMatrix(CompoundFrame.basis(s,W,H),W,H,state.frameEffect);
    const screen = G.multiply(camera,motion);
    const win = $('material-window');
    if (!source) {
      Object.assign(win.style,{left:'0',top:'0',width:'100%',height:'100%',borderRadius:'0',transform:'none',
        clipPath:'url(#compound-clip)',visibility:state.visible && path ? 'visible' : 'hidden'});
      $('frame-compensator').style.transform='none';
      Object.assign($('material-content').style,{left:layout.sourceLeft+'px',top:layout.sourceTop+'px'});
    }
    const clip = $('compound-clip-path');
    clip.setAttribute('d',path);
    clip.setAttribute('transform',matrix(screen));
    const overlay = $('compound-overlay');
    overlay.style.display='block';
    $('compound-world').setAttribute('transform',matrix(screen));
    $('compound-outline').setAttribute('d',source ? path : '');
    const stroke = g.frame.stroke, scale = source ? 1 : Math.max(state.frameEffect.scaleX,state.frameEffect.scaleY);
    const edge = $('compound-stroke'), width = FrameStroke.pathWidth(stroke,scale || 1);
    edge.setAttribute('d',state.visible && width && scale ? path : '');
    edge.setAttribute('stroke',FrameStroke.hex(stroke.color));
    edge.setAttribute('stroke-width',width);
    edge.setAttribute('opacity',source ? 1 : state.frameEffect.opacity);
    edge.setAttribute('clip-path',stroke.alignment==='inside'?'url(#compound-inner)':'none');
    edge.setAttribute('mask',stroke.alignment==='outside'?'url(#compound-outer)':'none');
    if (stroke.alignment!=='center' && path && width) {
      $(stroke.alignment==='inside'?'compound-inner-path':'compound-outer-path').setAttribute('d',path);
      if (stroke.alignment==='outside') {
        const b=merged.bounds, pad=width+1;
        for(const id of ['compound-outer','compound-background']){
          const el=$(id);
          for(const [name,value] of Object.entries({x:b.x-pad,y:b.y-pad,width:b.width+2*pad,height:b.height+2*pad}))el.setAttribute(name,value);
        }
      }
    }
  }
  root.CompoundRenderer = {render, hide(){ $('compound-overlay').style.display='none'; }};
})(window);
