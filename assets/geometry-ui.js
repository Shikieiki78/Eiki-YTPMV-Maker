(function(root){
  root.createGeometryEditor=function({current,changed,stop,getKind,onCompoundChange=()=>{},onLayout=()=>{}}){
    const $=id=>document.getElementById(id),G=MaterialGeometry;let lastLayout=null,drag=null,anchorTarget='frame',transformTool='move',fitKey='',fitBounds=null,sourceZoom=1;
    let shapeId=1,listKey='',listOwner;
    const shapeNames={rectangle:'矩形',ellipse:'圆形',polygon:'正多边形',star:'多边星形'};
    function selectedPart(){
      const parts=current()?.settings.compound_frame?.parts;
      return parts?.find(p=>p.id===shapeId)||parts?.[0];
    }
    function selectedFrame(){return selectedPart()?.frame||current().settings.geometry.frame;}
    function stackChanged(){stop();onCompoundChange();apply();}
    let addingShape=false;
    $('compound-toggle').onclick=()=>picker(true,true);
    function revealSelection(){
      const list=$('shape-stack-list'),row=list.querySelector('[aria-pressed=true]')?.parentElement;
      if(row && row.getBoundingClientRect().bottom>list.getBoundingClientRect().bottom)
        list.scrollTop+=row.getBoundingClientRect().bottom-list.getBoundingClientRect().bottom;
    };
    function showStack(s,ready){
      const custom=s.geometry.frame.mode==='custom',stack=s.compound_frame;
      const parts=stack?.parts||(custom?[{id:1}]:[]);
      $('frame-picker-open').hidden=custom;
      $('compound-toggle').hidden=!custom;
      $('compound-toggle').disabled=!ready;
      if(!stack)shapeId=1;
      else shapeId=selectedPart().id;
      const rows=parts.map(part=>[part.id,(part.frame||s.geometry.frame).shape]);
      const key=JSON.stringify([shapeId,rows,stack?.operators]);
      const list=$('shape-stack-list'),owner=stack||s;
      if(key!==listKey||owner!==listOwner){
        listOwner=owner;listKey=key;list.replaceChildren();
        parts.forEach((part,index)=>{
          if(index){
            const op=document.createElement('select');op.className='shape-operator';
            op.setAttribute('aria-label','与形状 '+part.id+' 的合并方式');
            for(const [value,label] of [['union','并集'],['intersection','交集'],['subtract','相减（上方结果 − 此形状）'],['xor','排除重叠']])op.add(new Option(label,value));
            op.value=stack.operators[index-1];
            op.onchange=()=>{stack.operators[index-1]=op.value;stop();apply();};
            list.append(op);
          }
          const row=document.createElement('div');row.className='shape-stack-row';
          function button(label,title,action){
            const b=document.createElement('button');b.type='button';b.textContent=label;b.title=title;b.setAttribute('aria-label',title);
            b.onclick=action;row.append(b);return b;
          }
          const active=part.id===shapeId;
          const select=button('形状 '+part.id+' · '+shapeNames[rows[index][1]],(active?'更换':'编辑')+'形状 '+part.id,()=>{
            if(active){picker(true);return;}
            shapeId=part.id;stop();sync();
          });
          select.className='shape-select';select.dataset.shapeId=part.id;
          select.setAttribute('aria-pressed',String(active));
          if(parts.length>1)for(const [delta,label] of [[-1,'↑'],[1,'↓']]){
            const btn=button(label,(delta<0?'上移':'下移')+'形状 '+part.id,()=>{
              CompoundFrame.move(s,index,delta);shapeId=part.id;stackChanged();
            });
            btn.disabled=index+delta<0||index+delta>=parts.length;
          }
          button('×','移除形状 '+part.id,()=>{
            const message=parts.length===1?'移除最后一个形状，恢复原素材范围？':'移除形状 '+part.id+' 和它的动效？';
            if(!confirm(message))return;
            CompoundFrame.remove(s,index);
            shapeId=s.compound_frame?.parts[Math.min(index,s.compound_frame.parts.length-1)].id||1;
            stackChanged();focusPickerButton();
          });
          list.append(row);
        });
      }
      const {W,H}=dimensions(),values=shapeValues();
      shapeControls.forEach(([id,rangeId],i)=>{
        const value=values[i],input=$(id),range=$(rangeId),max=Math.max([W,H,360][i],Math.ceil(Math.abs(value)));
        range.min=-max;range.max=max;range.value=value;
        if(document.activeElement!==input)input.value=+value.toFixed(4);
      });
    }
    const shapeControls=[['shape-offset-x','shape-offset-x-range'],['shape-offset-y','shape-offset-y-range'],['polygon-rotation-number','polygon-rotation']];
    function shapeValues(){
      const part=selectedPart(),f=selectedFrame();
      return [...(part?.offset_px||[0,0]),(part?.angle_deg||0)+(G.isPolystar(f)?f.rotation_deg||0:0)];
    }
    shapeControls.forEach((ids,i)=>ids.forEach(id=>{
      const input=$(id);
      input.oninput=()=>{
        const value=Number(input.value);
        if(!current()||input.value===''||!Number.isFinite(value))return;
        const s=current().settings,f=selectedFrame();
        if(i===2&&G.isPolystar(f)){
          // Previously saved polygon angles may include a separate group rotation.
          f.rotation_deg=value-(selectedPart()?.angle_deg||0);
        }else{
          const {W,H}=dimensions();
          const stack=CompoundFrame.ensure(s,W,H,Number($('project-fps').value)),part=selectedPart();
          if(i===2)part.angle_deg=value;
          else{stack.pivot_mode='frame-offset';part.offset_px[i]=value;}
        }
        stop();apply();
      };
      input.onchange=()=>{input.value=shapeValues()[i];sync();};
      input.onblur=()=>{if(current())sync();};
    }));
    function focusPickerButton(){
      const selected=$('shape-stack-list').querySelector('[aria-pressed=true]');
      ($('frame-picker-open').hidden&&selected?selected:$('frame-picker-open')).focus();
    }
    function picker(open,adding=false){
      addingShape=open&&adding;
      $('frame-editor').hidden=open;$('frame-picker').hidden=!open;
      $('frame-picker-open').setAttribute('aria-expanded',String(open&&!adding));
      $('compound-toggle').setAttribute('aria-expanded',String(addingShape));
      if(open){sync();$('frame-picker-back').focus();}
    }
    function cancelPick(){
      const adding=addingShape;
      picker(false);if(adding)$('compound-toggle').focus();else focusPickerButton();
    }
    $('frame-picker-open').onclick=()=>picker(true);
    $('frame-picker-back').onclick=cancelPick;
    $('frame-picker').onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();cancelPick();}};
    function anchorOwner(){
      const s=current().settings;
      if(anchorTarget!=='frame')return s.geometry;
      if(s.compound_frame)s.compound_frame.pivot_mode='frame-offset';
      return s.geometry.frame;
    }
    function setAnchorTarget(target){anchorTarget=target;stop();sync();}
    $('material-anchor-tab').onclick=()=>setAnchorTarget('material');$('frame-anchor-tab').onclick=()=>setAnchorTarget('frame');
    $('material-pivot-to-frame').onclick=()=>{
      if(!current())return;
      stop();
      const s=current().settings,{W,H}=dimensions(),basis=CompoundFrame.basis(s,W,H);
      const r=G.rect(basis,W,H),p=G.frameAnchor(basis,W,H);
      s.geometry.anchor=[r.w?(p[0]-r.x)/r.w:s.geometry.frame.anchor[0],r.h?(p[1]-r.y)/r.h:s.geometry.frame.anchor[1]];
      apply();
    };
    const names=['左上','上方','右上','左方','中心','右方','左下','下方','右下'];
    names.forEach((name,i)=>{const b=document.createElement('button');b.type='button';b.title=name;b.setAttribute('aria-label','锚点：'+name);b.dataset.x=(i%3)/2;b.dataset.y=Math.floor(i/3)/2;b.textContent=i===4?'⊙':'•';b.onclick=()=>{if(!current())return;stop();anchorOwner().anchor=[Number(b.dataset.x),Number(b.dataset.y)];apply();};$('anchor-grid').append(b);});
    names.forEach((name,i)=>{const b=document.createElement('button');b.type='button';b.title='素材对齐：'+name;b.setAttribute('aria-label',b.title);b.textContent=i===4?'⊙':'•';b.onclick=()=>{const a=current();if(!a)return;stop();const {W,H}=dimensions();G.alignMaterial(CompoundFrame.basis(a.settings,W,H),W,H,(i%3)/2,Math.floor(i/3)/2);apply();};$('frame-grid').append(b);});
    $('frame-to-anchor').onclick=()=>{if(!current())return;stop();const {W,H}=dimensions();G.materialToFrameAnchor(CompoundFrame.basis(current().settings,W,H),W,H);apply();};
    function dimensions(){const s=current()?.source;return {W:s?.width||960,H:s?.height||540};}
    function apply(){const a=current();if(!a)return;const {W,H}=dimensions();G.constrain(a.settings.geometry,W,H);changed();sync();}
    function sync(){const a=current(),ready=!!(a?.source?.width&&a?.source?.height);$('source-zoom-controls').hidden=getKind()!=='source'||!a;for(const id of ['source-zoom-out','source-zoom-in','source-zoom-reset'])$(id).disabled=!ready;$('geometry-controls').disabled=!ready;$('material-transform-controls').disabled=!ready;$('frame-settings-controls').disabled=!ready;$('frame-alignment-controls').disabled=!ready;$('geometry-overlay').hidden=!a||getKind()!=='source';$('frame-anchor-tab').disabled=!ready;$('material-anchor-tab').setAttribute('aria-pressed',String(anchorTarget==='material'));$('frame-anchor-tab').setAttribute('aria-pressed',String(anchorTarget==='frame'));$('material-pivot-to-frame').hidden=anchorTarget!=='material';$('drop-zone').dataset.transformTool=getKind()==='source'?transformTool:'';for(const b of document.querySelectorAll('[data-transform-tool]'))b.setAttribute('aria-pressed',String(b.dataset.transformTool===transformTool));if(!a)return;const {W,H}=dimensions();if(ready)G.toPixels(a.settings.geometry,W,H);const g=a.settings.geometry,f=selectedFrame(),combined=a.settings.compound_frame;
      showStack(a.settings,ready);
      for(const key of ['auto','unsupported']){const button=$('frame-picker').querySelector('[data-frame="'+key+'"]');if(button)button.hidden=addingShape||combined?.parts.length>1;}
      const anchor=(anchorTarget==='frame'?g.frame.anchor:g.anchor)||[.5,.5];
      for(const [id,value,max] of [['x',g.transform.position_px[0],W],['y',g.transform.position_px[1],H],['rotation',g.transform.rotation_deg,180],['scale',g.transform.scale*100,300]]){const range=$('material-'+id),input=$('material-'+id+'-number');range.max=max;range.min=id==='scale'?0:-max;range.value=value;if(document.activeElement!==input)input.value=+value.toFixed(2);}
      for(const [i,id] of ['anchor-x','anchor-y'].entries()){const input=$(id);input.value=+(anchor[i]*100).toFixed(2);input.removeAttribute('min');input.removeAttribute('max');input.setAttribute('aria-label',(anchorTarget==='frame'?'素材框锚点 ':'素材锚点 ')+(i?'Y':'X'));}
      for(const b of $('anchor-grid').children)b.setAttribute('aria-pressed',String(Math.abs(Number(b.dataset.x)-anchor[0])<1e-6&&Math.abs(Number(b.dataset.y)-anchor[1])<1e-6));
      $('frame-options').disabled=f.mode!=='custom'||!ready;$('frame-options').hidden=f.mode!=='custom'||!ready;$('stroke-settings').hidden=f.mode==='unsupported';$('frame-alignment-controls').disabled=!ready||f.mode==='unsupported';
      for(const b of $('frame-picker').querySelectorAll('[data-frame]'))b.setAttribute('aria-pressed',String(!addingShape&&b.dataset.frame===(f.mode==='unsupported'?'unsupported':f.mode==='auto'?'auto':f.shape)));
      $('rectangular-options').hidden=G.isPolystar(f);$('polygon-options').hidden=!G.isPolystar(f);$('frame-roundness').hidden=f.shape==='ellipse';$('star-inner-radius-row').hidden=f.shape!=='star';
      if(f.units==='source-pixels'){
        for(const b of $('frame-ratios').children)b.setAttribute('aria-pressed',String(b.dataset.aspect===f.aspect));
        $('frame-lock').setAttribute('aria-pressed',String(f.locked));$('frame-lock-label').textContent=f.locked?'已锁定':'未锁定';$('frame-lock').querySelector('.lock-shackle').setAttribute('d',f.locked?'M8 10V7a4 4 0 0 1 8 0v3':'M8 10V7a4 4 0 0 1 8 0');$('frame-lock').title=f.locked?'解除比例锁定（切换为自定义）':'锁定当前宽高比例';$('frame-lock').disabled=!f.locked&&((f.width_px===0)!==(f.height_px===0));
        for(const [id,value,max] of [['width',f.width_px,Math.max(W,H)],['height',f.height_px,Math.max(W,H)],['radius',f.radius_px,Math.min(W,H)/2]]){const range=$('frame-'+id),input=$('frame-'+id+'-number');range.max=max;range.value=Math.min(value,max);if(document.activeElement!==input)input.value=+value.toFixed(2);}
        if(G.isPolystar(f))for(const [id,value,max] of [['points',f.points,20],['radius',f.outer_radius_px,Math.max(W,H)/2],['inner-radius',f.inner_radius_px??f.outer_radius_px/2,Math.max(W,H)/2],['round-corners',f.round_corners_px||0,Math.max(W,H)/2]]){const range=$('polygon-'+id),input=$('polygon-'+id+'-number');range.max=max;range.value=Math.min(value,max);if(document.activeElement!==input)input.value=+value.toFixed(2);}

      }layout();
    }
    function layout(){const a=current();if(!a)return;const {W,H}=dimensions(),stage=$('drop-zone'),source=getKind()==='source',g=a.settings.geometry;let L=drag?.L||G.layout(g,W,H,stage.clientWidth,stage.clientHeight,source);
      if(source&&!drag&&a.settings.compound_frame){
        const basis=CompoundFrame.basis(a.settings,W,H);
        const extent=[L.view,...a.settings.compound_frame.parts.map(part=>CompoundFrame.operand(a.settings,part,W,H,null).extent)];
        if(basis.frameAnchorRect){
          const [x,y]=CompoundFrame.operand(a.settings,selectedPart(),W,H).pivot;
          extent.push({x,y,w:0,h:0});
        }
        for(const [x,y] of [G.frameAnchor(basis,W,H),G.materialAnchor(basis,W,H)])extent.push({x,y,w:0,h:0});
        const rx=Math.max(...extent.map(r=>Math.max(W/2-r.x,r.x+r.w-W/2)));
        const ry=Math.max(...extent.map(r=>Math.max(H/2-r.y,r.y+r.h-H/2)));
        const view={x:W/2-rx,y:H/2-ry,w:2*rx,h:2*ry,radius:0};
        L={...L,view,k:Math.min(stage.clientWidth*.82/Math.max(1,view.w),stage.clientHeight*.82/Math.max(1,view.h))};
        L.left=(stage.clientWidth-view.w*L.k)/2;L.top=(stage.clientHeight-view.h*L.k)/2;
        L.sourceLeft=L.left-view.x*L.k;L.sourceTop=L.top-view.y*L.k;
      }
      if(!source){const s=a.settings,key=JSON.stringify([W,H,g,s.effects,s.flip,s.rotation,s.frame_effect,s.compound_frame]);if(key!==fitKey){fitKey=key;fitBounds=PreviewFit.bounds(s,W,H);}L=PreviewFit.fit(L,fitBounds,stage.clientWidth,stage.clientHeight);}else if(!drag){const cx=stage.clientWidth/2,cy=stage.clientHeight/2;L={...L,k:L.k*sourceZoom,left:cx+(L.left-cx)*sourceZoom,top:cy+(L.top-cy)*sourceZoom,sourceLeft:cx+(L.sourceLeft-cx)*sourceZoom,sourceTop:cy+(L.sourceTop-cy)*sourceZoom};}lastLayout=L;
      // The camera view and the physical mask are separate rectangles.
      const unsupported=g.frame.mode==='unsupported',mask=source||unsupported?L.view:L.crop;
      const win=$('material-window'),content=$('material-content');Object.assign(win.style,{position:'absolute',left:L.sourceLeft+mask.x*L.k+'px',top:L.sourceTop+mask.y*L.k+'px',width:mask.w*L.k+'px',height:mask.h*L.k+'px',aspectRatio:'auto',borderRadius:mask.radius*L.k+'px',clipPath:source||unsupported?'none':G.mask(g,L.k),overflow:unsupported?'visible':''});
      Object.assign(content.style,{position:'absolute',left:-mask.x*L.k+'px',top:-mask.y*L.k+'px',width:W*L.k+'px',height:H*L.k+'px',transformOrigin:'0 0'});
      const basis=CompoundFrame.basis(a.settings,W,H);const overlay=$('geometry-overlay');overlay.hidden=!source;const dot=$('anchor-handle'),materialPivot=G.materialAnchor(basis,W,H);dot.style.left=L.sourceLeft+materialPivot[0]*L.k+'px';dot.style.top=L.sourceTop+materialPivot[1]*L.k+'px';dot.title='拖动素材锚点（相对素材框定位，素材位置不变）';
      const part=a.settings.compound_frame && CompoundFrame.operand(a.settings,selectedPart(),W,H), editRect=part?part.rect:L.crop;
      const box=$('crop-outline');box.classList.toggle('compound-edit',!!part);box.style.transform=part?'rotate('+part.angle+'deg)':'none';box.hidden=!source||unsupported;$('crop-resize').hidden=g.frame.mode!=='custom';Object.assign(box.style,{left:L.sourceLeft+editRect.x*L.k+'px',top:L.sourceTop+editRect.y*L.k+'px',width:editRect.w*L.k+'px',height:editRect.h*L.k+'px',borderRadius:'0'});
      $('crop-shape').setAttribute('viewBox',`0 0 ${Math.max(editRect.w,.001)} ${Math.max(editRect.h,.001)}`);$('crop-shape-path').setAttribute('d',G.outline(part?part.geometry:g,W,H));
      const marker=$('shape-pivot'),pivot=G.frameAnchor(basis,W,H);
      marker.hidden=!source||!part||!basis.frameAnchorRect||anchorTarget!=='frame'||Math.hypot(part.pivot[0]-pivot[0],part.pivot[1]-pivot[1])<1e-6;
      if(!marker.hidden){marker.style.left=L.sourceLeft+part.pivot[0]*L.k+'px';marker.style.top=L.sourceTop+part.pivot[1]*L.k+'px';}
      const handle=$('frame-anchor-handle');handle.hidden=!source||unsupported||anchorTarget!=='frame';handle.style.left=L.sourceLeft+pivot[0]*L.k+'px';handle.style.top=L.sourceTop+pivot[1]*L.k+'px';dot.style.opacity=anchorTarget==='frame'?'.45':'1';dot.style.pointerEvents=anchorTarget==='frame'?'none':'auto';onLayout();

    }
    for(const [axis,id] of ['anchor-x','anchor-y'].entries()){const el=$(id);el.oninput=()=>{const a=current(),n=Number(el.value);if(!a||el.value===''||!Number.isFinite(n))return;stop();anchorOwner().anchor[axis]=n/100;apply();};el.onchange=sync;}
    for(const b of document.querySelectorAll('[data-transform-tool]'))b.onclick=()=>{transformTool=b.dataset.transformTool;sync();};
    for(const id of ['x','y','rotation','scale'])for(const suffix of ['','-number']){const el=$('material-'+id+suffix);el.oninput=()=>{const a=current(),n=Number(el.value);if(!a||el.value===''||!Number.isFinite(n)||(id==='scale'&&n<0))return;stop();const t=a.settings.geometry.transform;if(id==='x'||id==='y')t.position_px[id==='x'?0:1]=n;else t[id==='scale'?'scale':'rotation_deg']=id==='scale'?n/100:n;apply();};el.onchange=sync;}
    for(const button of $('frame-picker').querySelectorAll('[data-frame]'))button.onclick=()=>{const a=current();if(!a)return;
      const shape=button.dataset.frame,stack=a.settings.compound_frame;
      if(addingShape){
        if(!Object.hasOwn(shapeNames,shape))return;
        const s=a.settings,{W,H}=dimensions();
        shapeId=s.geometry.frame.mode==='auto'?1:CompoundFrame.add(s,shapeId,W,H,Number($('project-fps').value));
        G.selectShape(selectedFrame(),shape);
        if(G.isPolystar(selectedFrame()))selectedFrame().rotation_deg=0;
        picker(false);stackChanged();revealSelection();$('compound-toggle').focus();return;
      }
      if(stack && (shape==='auto'||shape==='unsupported')){
        if(stack.parts.length!==1)return;
        if(!confirm('替换当前形状并清除它的偏移和旋转？'))return;
        if(stack.motion_mode==='individual')a.settings.frame_effect=stack.parts[0].motion;
        delete a.settings.compound_frame;shapeId=1;
      }
      stop();if(selectedPart()&&shape!==selectedFrame().shape)selectedPart().angle_deg=0;
      G.selectShape(selectedFrame(),shape);picker(false);apply();onCompoundChange();focusPickerButton();};
    for(const button of $('frame-ratios').children)button.onclick=()=>{if(!current())return;stop();const {W,H}=dimensions();G.setAspect(selectedFrame(),button.dataset.aspect,W,H);apply();};
    $('frame-lock').onclick=()=>{if(!current())return;stop();G.toggleLock(selectedFrame());apply();};
    $('frame-swap').onclick=()=>{if(!current())return;stop();G.swapXY(selectedFrame());apply();};
    for(const [name,key] of [['points','points'],['radius','outer_radius_px'],['inner-radius','inner_radius_px'],['round-corners','round_corners_px']])for(const suffix of ['','-number']){const el=$('polygon-'+name+suffix);el.oninput=()=>{const a=current(),n=Number(el.value);if(!a||el.value===''||!Number.isFinite(n)||(name==='points'&&(!Number.isSafeInteger(n)||n<3||n>1000))||(['radius','inner-radius','round-corners'].includes(name)&&n<0))return;stop();selectedFrame()[key]=n;apply();};el.onchange=()=>{el.value=selectedFrame()[key];sync();};}
    for(const axis of ['width','height','radius'])for(const suffix of ['','-number']){const el=$('frame-'+axis+suffix);el.oninput=()=>{const a=current(),v=Number(el.value);if(!a||el.value===''||!Number.isFinite(v)||v<0)return;stop();const {W,H}=dimensions(),f=selectedFrame();if(axis==='radius')f.radius_px=v;else G.resize(f,axis,v,W,H,suffix==='');apply();};el.onchange=()=>{el.value=+selectedFrame()[axis==='radius'?'radius_px':axis+'_px'].toFixed(2);sync();};}
    function begin(e,type){if(e.button!==0||!current()||!lastLayout||getKind()!=='source')return;if(type==='material'&&e.target.closest('button'))return;e.preventDefault();e.stopPropagation();if(document.activeElement instanceof HTMLInputElement)document.activeElement.blur();stop();const {W,H}=dimensions(),r=$('drop-zone').getBoundingClientRect(),g=current().settings.geometry,t=g.transform,center=[r.left+lastLayout.sourceLeft+(W/2+t.position_px[0])*lastLayout.k,r.top+lastLayout.sourceTop+(H/2+t.position_px[1])*lastLayout.k];drag={type:type==='material'?transformTool:type,L:lastLayout,W,H,left:r.left,top:r.top,x:e.clientX,y:e.clientY,position:[...t.position_px],scale:t.scale,rotation:t.rotation_deg,angle:Math.atan2(e.clientY-center[1],e.clientX-center[0]),distance:Math.max(10,Math.hypot(e.clientX-center[0],e.clientY-center[1])),center};e.currentTarget.setPointerCapture(e.pointerId);}
    function move(e){if(!drag)return;e.stopPropagation();const a=current();if(!a)return;const d=drag,g=a.settings.geometry,t=g.transform,x=(e.clientX-d.left-d.L.sourceLeft)/d.L.k,y=(e.clientY-d.top-d.L.sourceTop)/d.L.k;
      if(d.type==='anchor'||d.type==='frame-anchor'){const owner=d.type==='anchor'?g:anchorOwner(),basis=CompoundFrame.basis(a.settings,d.W,d.H),r=(d.type==='frame-anchor'&&basis.frameAnchorRect)||G.rect(basis,d.W,d.H);if(r.w&&r.h)owner.anchor=[(x-r.x)/r.w,(y-r.y)/r.h];}
      else if(d.type==='move'){let dx=e.clientX-d.x,dy=e.clientY-d.y;if(e.shiftKey){if(!d.axis&&Math.max(Math.abs(dx),Math.abs(dy))>=3)d.axis=Math.abs(dx)>=Math.abs(dy)?'x':'y';if(d.axis==='x')dy=0;else if(d.axis==='y')dx=0;else dx=dy=0;}else d.axis=null;t.position_px=[d.position[0]+dx/d.L.k,d.position[1]+dy/d.L.k];}
      else if(d.type==='rotate'){const angle=Math.atan2(e.clientY-d.center[1],e.clientX-d.center[0]),delta=Math.atan2(Math.sin(angle-d.angle),Math.cos(angle-d.angle));t.rotation_deg+=delta*180/Math.PI;d.angle=angle;}
      else if(d.type==='scale')t.scale=Math.max(0,d.scale*Math.hypot(e.clientX-d.center[0],e.clientY-d.center[1])/d.distance);
      else if(selectedFrame().mode!=='auto'){const f=selectedFrame(),part=selectedPart(),offset=part?.offset_px||[0,0],angle=(part?.angle_deg||0)*Math.PI/180,
        dx=x-d.W/2-offset[0],dy=y-d.H/2-offset[1],lx=dx*Math.cos(angle)+dy*Math.sin(angle),ly=dy*Math.cos(angle)-dx*Math.sin(angle);if(G.isPolystar(f))f.outer_radius_px=Math.max(0,lx,ly);else{const w=Math.max(0,lx*2),h=Math.max(0,ly*2);if(f.locked)G.resize(f,'width',Math.max(w,h*f.ratio),d.W,d.H);else{f.width_px=w;f.height_px=h;}}}
      apply();
    }
    for(const [id,type] of [['anchor-handle','anchor'],['frame-anchor-handle','frame-anchor'],['drop-zone','material'],['crop-resize','resize']]){const el=$(id);el.onpointerdown=e=>begin(e,type);el.onpointermove=move;el.onpointerup=el.onpointercancel=e=>{if(!drag)return;drag=null;if(el.hasPointerCapture(e.pointerId))el.releasePointerCapture(e.pointerId);sync();};el.onlostpointercapture=()=>{if(drag){drag=null;sync();}};}
    for(const [id,target] of [['anchor-handle','material'],['frame-anchor-handle','frame']])$(id).onkeydown=e=>{const d={ArrowLeft:[-.01,0],ArrowRight:[.01,0],ArrowUp:[0,-.01],ArrowDown:[0,.01]}[e.key];if(d&&current()){e.preventDefault();stop();const g=current().settings.geometry,obj=target==='frame'?g.frame:g;obj.anchor=(obj.anchor||[.5,.5]).map((v,i)=>v+d[i]);apply();}};

    function zoom(value){if(!current()?.source?.width||getKind()!=='source'||drag)return;sourceZoom=Math.max(.25,Math.min(8,value));$('source-zoom-reset').textContent=Math.round(sourceZoom*100)+'%';layout();}
    $('source-zoom-out').onclick=()=>zoom(sourceZoom/1.25);$('source-zoom-in').onclick=()=>zoom(sourceZoom*1.25);$('source-zoom-reset').onclick=()=>zoom(1);
    $('drop-zone').addEventListener('wheel',e=>{if(getKind()!=='source'||!current()?.source?.width||e.ctrlKey||e.metaKey||!e.deltaY)return;e.preventDefault();if(!drag)zoom(sourceZoom*Math.exp(-Math.max(-100,Math.min(100,e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?300:1)))*.002));},{passive:false});
    new ResizeObserver(layout).observe($('drop-zone'));
    return {sync,layout,selectedFrame,getLayout:()=>lastLayout,closePicker:()=>picker(false),reset:()=>{shapeId=1;listKey='';sourceZoom=1;$('source-zoom-reset').textContent='100%';drag=null;anchorTarget='frame';transformTool='move';picker(false);sync();}};
  };
})(window);
