(function(root){
  function spaceAction({key,code,repeat,isComposing,keyCode,editable}){
    if((key!==' '&&code!=='Space')||isComposing||keyCode===229||editable)return 'ignore';
    return repeat?'consume':'toggle';
  }
  function isTypingTarget(target){
    if(target?.isContentEditable)return true;
    const field=target?.closest?.('input,textarea,[role="textbox"]');
    if(!field)return false;
    if(field.tagName==='TEXTAREA'||field.getAttribute('role')==='textbox')return true;
    return ['text','search','tel','url','email','password','number'].includes(field.type||'text');
  }
  function installSpacePlayback(target,onToggle){
    let held=false,composing=false;
    const consume=e=>{e.preventDefault();e.stopImmediatePropagation();};
    target.addEventListener('compositionstart',()=>{composing=true;},true);
    target.addEventListener('compositionend',()=>{composing=false;},true);
    target.addEventListener('blur',()=>{held=false;composing=false;},true);
    target.addEventListener('keydown',e=>{
      if(e.target?.closest?.('dialog')?.open)return;
      const action=spaceAction({key:e.key,code:e.code,repeat:e.repeat,keyCode:e.keyCode,isComposing:composing||e.isComposing,editable:isTypingTarget(e.composedPath?.()[0]||e.target)});
      if(action==='ignore')return;
      consume(e);
      if(action==='toggle'&&!held){held=true;onToggle();}
    },true);
    target.addEventListener('keyup',e=>{
      if(e.target?.closest?.('dialog')?.open){held=false;return;}
      if(e.key!==' '&&e.code!=='Space')return;
      const owned=held;held=false;
      if(composing||e.isComposing||e.keyCode===229)return;
      // Buttons and checkboxes can activate on keyup as well as keydown.
      if(owned||!isTypingTarget(e.composedPath?.()[0]||e.target))consume(e);
    },true);
  }
  const api={spaceAction,isTypingTarget,installSpacePlayback};if(typeof module==='object')module.exports=api;else root.PreviewControls=api;
})(typeof window==='object'?window:globalThis);
