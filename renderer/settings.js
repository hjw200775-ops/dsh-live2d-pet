import {OUTFIT_CONTROLS,FACE_CONTROLS,MOTION_CONTROLS} from './runtime/wardrobe.mjs'
const $=id=>document.getElementById(id),{act,listen}=window.options
const tabs=[...document.querySelectorAll('[role=tab]')]
function activate(tab){
 for(const item of tabs){
  item.ariaSelected=String(item===tab)
  item.tabIndex=item===tab?0:-1
  $(item.getAttribute('aria-controls')).hidden=item!==tab
 }
}
tabs.forEach((tab,i)=>{
 tab.onclick=()=>activate(tab)
 tab.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight'].includes(e.key))return
  const next=tabs[(i+(e.key==='ArrowLeft'?2:1))%3]
  activate(next);next.focus()
 }
})
for(const el of document.querySelectorAll('[data-act]'))el.onclick=()=>act(el.dataset.act)
function button(parent,text,click){
 const el=document.createElement('button')
 el.textContent=text;el.onclick=click;parent.append(el);return el
}
function row(parent){
 const el=document.createElement('div');el.className='choices';parent.append(el);return el
}
let prefs,finite=1200
;(function () {
  const outfit = $("outfit");
  const restore = document.querySelector('[data-act="restore"]');
  const btnCls = restore ? restore.className : "";

  var status = document.createElement("div");
  status.id = "outfit-status";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  status.textContent = "换装暂不可用";

  function themeBtn(id, label, theme) {
    var b = document.createElement("button");
    b.id = id; b.type = "button"; b.className = btnCls;
    b.textContent = label; b.disabled = true;
    b.setAttribute("aria-pressed", "false");
    b.addEventListener("click", function () { act("theme", theme); });
    return b;
  }
  var orig = themeBtn("outfit-original", "原服", "original");
  var fest = themeBtn("outfit-festive", "圣诞装", "festive");

  outfit.insertBefore(fest, outfit.firstChild);
  outfit.insertBefore(orig, outfit.firstChild);
  outfit.insertBefore(status, orig);
  const install = document.createElement('button');
  install.type = 'button';
  install.hidden = true;
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.hidden = true;
  cancel.textContent = '取消';
  function renderDownload(status, availability) {
    const running = ['downloading','checking','committing'].includes(status?.state);
    install.hidden = !['missing','binding'].includes(availability) || running;
    cancel.hidden = availability === 'off' || !['downloading','checking'].includes(status?.state);
    install.textContent = status && !['installed','cancelled'].includes(status.state) ?
      '重试下载并安装（约 73 MB）' : '下载并安装（约 73 MB）';
    install.onclick = () => act('install-wardrobe');
    cancel.onclick = () => act('cancel-wardrobe');
  }
  outfit.insertBefore(install, orig);
  outfit.insertBefore(cancel, orig);

  if (restore) { restore.textContent = "恢复原服"; restore.disabled = true; }

  function bodyBtns() { return outfit.querySelectorAll("[data-body]"); }
  function markLookBody(el, key, value) {
    if (key === "body") { el.dataset.body = value; el.disabled = true; }
    return el;
  }

  const WARN = {
    invalid: "换装数据无效，未做更改",
    failed: "换装失败，已回滚",
    unavailable: "圣诞装未能加载，已恢复原服",
    uncertain: "换装结果不确定，请重新启动桌宠"
  };

  function syncLookControls(state) {
    var ready = !!(state && state.ready);
    var busy = !!(state && state.busy);
    var off = !ready || busy;
    const availability = state?.availability || 'off';
    renderDownload(state?.download, availability);
    const show = availability !== 'off';
    orig.hidden = fest.hidden = status.hidden = !show;
    orig.disabled = off; fest.disabled = off || availability !== 'ready';
    if (restore) {
      restore.disabled = busy;
      restore.textContent = state?.look?.appearance === 'festive' ? '恢复原服' : '恢复原始装扮';
    }
    var b2 = bodyBtns(), j;
    for (j = 0; j < b2.length; j++) b2[j].disabled = busy;

    const look = (state && state.look) || {};
    const app = look.appearance;
    const oOn = app === "original", fOn = app === "festive";
    orig.setAttribute("aria-pressed", oOn ? "true" : "false");
    fest.setAttribute("aria-pressed", fOn ? "true" : "false");
    orig.classList.toggle("on", oOn);
    fest.classList.toggle("on", fOn);

    var msg;
    const download = state?.download;
    if (availability !== 'off' && download?.state === 'downloading') {
      msg = '正在下载 ' + Math.floor(download.received * 100 / download.total) + '%';
    } else if (availability !== 'off' && ['checking','committing'].includes(download?.state)) {
      msg = '正在校验并安装衣装…';
    } else if (availability !== 'ready' && download?.state === 'cancelled') {
      msg = '已取消衣装安装，继续使用原服。';
    } else if (availability !== 'ready' && download?.state === 'conflict') {
      msg = '已保留同名本地衣装文件。请备份并移走损坏的资源后重试。';
    } else if (availability !== 'ready' && download?.state === 'invalid') {
      msg = '下载包校验失败，继续使用原服。';
    } else if (availability !== 'ready' && download?.state === 'network') {
      msg = '下载失败，请检查网络后重试。';
    } else if (availability !== 'ready' && download?.state === 'filesystem') {
      msg = '写入衣装失败，请检查可用空间或文件权限后重试。';
    } else if (availability === 'missing') {
      msg = '未找到本地圣诞衣装包 wardrobe-xmas，使用原服。';
    } else if (availability === 'binding') {
      msg = '本地配套绑定包缺失或校验失败，使用原服。';
    } else if (availability === 'invalid') {
      msg = '本地圣诞衣装不完整或校验失败。请备份并移走旧衣装资源，重新启用组件后重试。';
    } else if (state && state.warning) {
      msg = Object.prototype.hasOwnProperty.call(WARN, state.warning) ? WARN[state.warning] : "换装暂不可用";
    } else if (busy) {
      msg = "切换中…";
    } else if (!ready) {
      msg = "换装暂不可用";
    } else if (app === "festive") {
      msg = "当前装扮：圣诞装";
    } else {
      msg = "当前装扮：原服";
    }
    status.textContent = msg;
  }

  window.markLookBody = markLookBody;
  window.syncLookControls = syncLookControls;
})();
const bindings=[]
for(const [id,list] of [['outfit',OUTFIT_CONTROLS],['faces',FACE_CONTROLS]]){
 for(const {key,label,options} of list.filter(c=>c.options)){
  const holder=row($(id));holder.append(label)
  for(const [value,name] of options)bindings.push([window.markLookBody(button(holder,name,()=>act('dress',{key,value})),key,value),key,value])
 }
 const toggles=row($(id))
 for(const {key,label} of list.filter(c=>!c.options))
  bindings.push([button(toggles,label,()=>act('dress',{key,value:!prefs.wardrobe[key]})),key,true])
}
const motions=row($('motions'))
for(const [key,text] of MOTION_CONTROLS)button(motions,text,()=>act('motion',key))
const quick=row($('placement'))
for(const [key,text] of [['search','寻找窗沿'],['hide','躲到边缘'],['down','跳下 / 出来']])button(quick,text,()=>act(key))
const range=$('follow-range'),number=$('follow-radius-number'),all=$('follow-unlimited')
range.oninput=()=>{number.value=range.value;$('follow-radius-label').textContent=range.value}
range.onchange=()=>act('radius',+range.value)
number.onchange=()=>{if(number.validity.valid&&number.value)act('radius',+number.value);else number.value=finite}
all.onchange=()=>act('radius',all.checked?0:finite)
listen(v=>{
 window.syncLookControls(v.lookControl)
 $('activity').textContent=[v.status, v.balance,Math.round(v.prefs.zoom*100)+'%'].filter(Boolean).join('  ·  ')
 if(prefs&&JSON.stringify(prefs)===JSON.stringify(v.prefs))return
 prefs=v.prefs
 $('hover').textContent='空中松手后悬停 '+(prefs.hover?'开':'关')
 $('hover').classList.toggle('on',prefs.hover)
 $('hover').ariaPressed=String(prefs.hover)
 $('compat').hidden=prefs.wardrobe.body==='default'&&!prefs.wardrobe.chest&&!prefs.wardrobe.lean
 for(const [el,key,value] of bindings){
  el.classList.toggle('on',prefs.wardrobe[key]===value)
  el.setAttribute('aria-pressed',String(prefs.wardrobe[key]===value))
 }
 const {enabled,radius}=prefs.mouseFollow
 $('mouse-follow').textContent='鼠标跟随 '+(enabled?'开':'关')
 $('mouse-follow').ariaPressed=String(enabled)
 $('pause').textContent=prefs.paused?'继续':'暂停'
 document.querySelector('[data-act=pin]').textContent=prefs.alwaysOnTop?'取消置顶':'置顶'
 $('quit-host').textContent='随 DSH 退出 '+(prefs.quitWithHost?'开':'关')
 all.checked=range.disabled=number.disabled=radius===0
 finite=radius||finite;number.value=range.value=finite
 $('follow-radius-label').textContent=radius||'全屏';$('follow-radius-unit').hidden=!radius
})
addEventListener('keydown',e=>{if(e.key==='Escape')act('close')})
act('ready')
