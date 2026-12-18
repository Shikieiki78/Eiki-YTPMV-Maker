(function(root){
  root.createStrokeRenderer=function(){
    const $=id=>document.getElementById(id),svg=$('frame-stroke'),path=$('frame-stroke-path');let pathKey='';
    function render(a,e,L,source,visible){
      const g=a.settings.geometry,s=g.frame.stroke,r=L.crop,W=a.source.width||960,H=a.source.height||540;
      svg.style.display=g.frame.mode!=='unsupported'&&s.width_px>0&&r.w>0&&r.h>0&&(source||((e.scaleX??e.scale)>0&&(e.scaleY??e.scale)>0))&&visible?'block':'none';if(svg.style.display==='none')return;
      const key=JSON.stringify([W,H,g.frame]);if(key!==pathKey){pathKey=key;const d=MaterialGeometry.outline(g,W,H);for(const id of ['frame-stroke-path','stroke-inside-path','stroke-outside-path'])$(id).setAttribute('d',d);}
      const scale=source?1:Math.max(e.scaleX??e.scale,e.scaleY??e.scale),pivot=(g.frame.anchor||[.5,.5]).map((v,i)=>v*(i?r.h:r.w)),matrix=MaterialGeometry.effectMatrix(pivot,source?{scale:1,mirror:1}:e,g.options_pivot==='frame-center'?[r.w/2,r.h/2]:null);
      Object.assign(svg.style,{opacity:source?1:(e.opacity??1),left:L.sourceLeft+r.x*L.k+'px',top:L.sourceTop+r.y*L.k+'px',width:r.w*L.k+'px',height:r.h*L.k+'px',transformOrigin:'0 0',transform:'matrix('+matrix.map((n,i)=>i>3?n*L.k:n).join(',')+')'});
      svg.setAttribute('viewBox',`0 0 ${r.w} ${r.h}`);
      const width=FrameStroke.pathWidth(s,scale),pad=width+1;
      for(const id of ['stroke-outside-mask','stroke-mask-background']){const el=$(id);el.setAttribute('x',-pad);el.setAttribute('y',-pad);el.setAttribute('width',r.w+2*pad);el.setAttribute('height',r.h+2*pad);}
      path.setAttribute('stroke',FrameStroke.hex(s.color));path.setAttribute('stroke-width',width);
      path.setAttribute('clip-path',s.alignment==='inside'?'url(#stroke-inside-clip)':'none');path.setAttribute('mask',s.alignment==='outside'?'url(#stroke-outside-mask)':'none');
      svg.dataset.widthPx=s.width_px*(s.scale_with_frame?scale:1);svg.dataset.alignment=s.alignment;
    }
    return {render,hide:()=>{svg.style.display='none';}};
  };
})(window);
