/* Toolbar and anchored preset manager; selection never applies a preset implicitly. */
function createMotionPresetUI({current,target,fps,uuid,onApply,toast,onLibraryChange=()=>{},folderName=()=>null}){
  const $=id=>document.getElementById(id),store=MotionPresets.create({uuid,onWarning:toast,onChange:onLibraryChange});
  const toolbar=$('motion-preset-toolbar'),panel=$('motion-preset-menu'),toggle=$('motion-preset-manage'),list=$('motion-preset-list'),dialog=$('motion-preset-dialog');
  let selected=null,context='',savingContext='';
  const contextKey=()=>JSON.stringify([current()?.id??null,target()]);
  function buttons(){const has=!!selected; $('motion-preset-delete').disabled=!has;$('motion-preset-overwrite').disabled=!has||!current();$('motion-preset-import').disabled=!has||!current();$('motion-preset-save').disabled=!current();}
  function close(){panel.hidden=true;toggle.setAttribute('aria-expanded','false');}
  function render(){
    list.replaceChildren();const entries=store.list(target());if(!entries.some(p=>p.id===selected))selected=null;
    $('motion-preset-empty').hidden=!!entries.length;
    for(const p of entries){const row=document.createElement('button');row.type='button';row.className='motion-preset-item';row.textContent=p.name;row.title=p.name;row.setAttribute('aria-pressed',String(p.id===selected));row.onclick=()=>{selected=p.id;for(const b of list.children)b.setAttribute('aria-pressed',String(b===row));buttons();};list.append(row);}
    buttons();
  }
  function sync(){const next=contextKey();if(context!==next){context=next;selected=null;close();if(dialog.open)dialog.close();render();}buttons();}
  function capture(){const a=current();if(!a)throw Error('请先选择素材');return MotionPresets.capture(a.settings,target(),fps());}
  function action(fn){try{fn();}catch(e){toast(e.message);}}
  toggle.onclick=()=>{if(!panel.hidden){close();return;}selected=null;render();panel.hidden=false;toggle.setAttribute('aria-expanded','true');};
  $('motion-preset-save').onclick=()=>{if(!current())return;close();savingContext=contextKey();$('motion-preset-name').value='';$('motion-preset-name').setCustomValidity('');$('motion-preset-dialog-title').textContent='保存'+(target()==='frame'?'素材框':'素材')+'动效预设';dialog.showModal();$('motion-preset-name').focus();};
  $('motion-preset-name').oninput=()=>{$('motion-preset-name').setCustomValidity('');};
  $('motion-preset-form').onsubmit=e=>{e.preventDefault();try{if(savingContext!==contextKey())throw Error('当前素材已改变，请重新保存');store.add($('motion-preset-name').value,capture());dialog.close();render();toast('预设已保存');}catch(error){$('motion-preset-name').setCustomValidity(error.message);$('motion-preset-name').reportValidity();}};
  $('motion-preset-cancel').onclick=()=>dialog.close();
  function confirmChange(verb){
    const name=store.get(selected).name,dir=folderName();
    const sync=dir?'\n此操作会同步'+verb+'「'+dir+'」中的对应文件。':'';
    return confirm(verb+'预设「'+name+'」？'+sync);
  }
  $('motion-preset-delete').onclick=()=>action(()=>{if(!confirmChange('删除'))return;store.remove(selected);selected=null;render();toggle.focus();toast('预设已删除');});
  $('motion-preset-overwrite').onclick=()=>action(()=>{if(!confirmChange('覆盖'))return;store.overwrite(selected,capture());toast('预设已覆盖保存');});
  $('motion-preset-import').onclick=()=>action(()=>{const a=current();if(!a)throw Error('请先选择素材');const p=store.get(selected);if(p.target!==target())throw Error('预设所属动效层不同');const settings=MotionPresets.apply(a.settings,p,fps(),uuid);onApply(settings);close();toast('已导入预设「'+p.name+'」');});
  document.addEventListener('click',e=>{if(!toolbar.contains(e.target))close();});
  toolbar.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){e.preventDefault();e.stopPropagation();close();toggle.focus();}});
  render();return {sync,close,getAll:()=>store.list(),importPresets:items=>{const count=store.merge(items);render();return count;}};
}
