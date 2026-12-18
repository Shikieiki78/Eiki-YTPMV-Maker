/* Display precision only; full precision is retained for derived geometry and transforms. */
(function(){
  function finish(event){const input=event.target;if(!(input instanceof HTMLInputElement)||input.type!=='number'||input.step!=='0.01'||input.value===''||!Number.isFinite(input.valueAsNumber))return;const value=String(+input.valueAsNumber.toFixed(2));if(input.value!==value){input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));}}
  document.addEventListener('change',finish,true);document.addEventListener('focusout',finish,true);

  // Snap before each control's input handler reads the value. Keep the native
  // drag/track hit testing and original step; step=5 would be based on min, not 0.
  let drag=null,ctrl=false;
  const range=el=>el instanceof HTMLInputElement&&el.type==='range'&&!el.matches(':disabled');
  function snap(input,notify=false){
    const min=input.min===''?0:Number(input.min),max=input.max===''?100:Number(input.max);
    const low=Math.ceil(min/5)*5,high=Math.floor(max/5)*5,value=input.valueAsNumber;
    if(low>high||!Number.isFinite(value))return;
    const next=Math.max(low,Math.min(high,Math.sign(value)*Math.round(Math.abs(value)/5)*5));
    if(next===value)return;
    input.value=String(next);
    if(notify)input.dispatchEvent(new Event('input',{bubbles:true}));
  }
  document.addEventListener('pointerdown',e=>{
    if(e.button!==0||!range(e.target))return;
    drag={input:e.target,id:e.pointerId};ctrl=e.ctrlKey;
    if(ctrl)snap(drag.input,true);
  },true);
  document.addEventListener('pointermove',e=>{if(drag&&e.pointerId===drag.id)ctrl=e.ctrlKey;},true);
  document.addEventListener('input',e=>{if(ctrl&&drag?.input===e.target&&range(e.target))snap(e.target);},true);
  document.addEventListener('keydown',e=>{if(e.key==='Control'){ctrl=true;if(drag&&range(drag.input))snap(drag.input,true);}},true);
  document.addEventListener('keyup',e=>{if(e.key==='Control')ctrl=false;},true);
  for(const type of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(type,e=>{if(drag?.id===e.pointerId)drag=null;},true);
  window.addEventListener('blur',()=>{drag=null;ctrl=false;});
})();
