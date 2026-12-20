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
const bindings=[]
for(const [id,list] of [['outfit',OUTFIT_CONTROLS],['faces',FACE_CONTROLS]]){
 for(const {key,label,options} of list.filter(c=>c.options)){
  const holder=row($(id));holder.append(label)
  for(const [value,name] of options)bindings.push([button(holder,name,()=>act('dress',{key,value})),key,value])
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
