const places=['九龙湖','图书馆','桃园食堂','四牌楼','教学楼','宿舍','校园一角']
const pub=[],priv=[],letters=[],sent=[],inboxed=[]
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
function minuteTime(value){
 const ms=typeof value==='number'?value:Date.parse(value)
 if(!Number.isFinite(ms))return ''
 const d=new Date(ms),p=n=>String(n).padStart(2,'0')
 return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+' '+p(d.getHours())+':'+p(d.getMinutes())
}
function toast2(t){let el=q('.note');el.textContent=t;el.style.opacity=1;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.style.opacity=0,3000)}
function modal(title,body){if(echo)endEcho();dlg.innerHTML='<div class="between"><small class="gold">东南大学　/　校园信箱</small><button class="close" aria-label="关闭" onclick="dlg.close()">×</button></div><h2>'+title+'</h2>'+body;if(!dlg.open)dlg.showModal();dlg.scrollTop=0}
function options(a){return a.map(x=>'<option>'+x+'</option>').join('')}

// 手记先落本机，再在后台问分析器。只有明确结论才覆盖本地判断，避免「都有一点」把颜色乱改。
function applyMoodReading(item,d){
 const emo=((d&&d.emotions)||[]).filter(x=>x&&typeof x.score==='number')
 const top=emo[0],second=emo[1]
 const decisive=top&&top.score>=.45&&(!second||top.score-second.score>=.15)
 if(!decisive||!d.dominant)return false
 item.dom=d.dominant;item.tone=toneOf(d.dominant)
 if(typeof d.valence==='number')item.v=d.valence
 if(typeof d.arousal==='number')item.a=d.arousal
 item.col=mood(item,0)
 return true
}
function journalItem(text,picked){
 const item={time:Date.now(),text,place:'我的手记',v:0,a:.5,mine:true,tone:picked,dom:''}
 if(picked<0){const k=keywordTone(text);if(k>=0)item.dom=names[k]}
 item.col=mood(item,0);item.responses=[];item.day=dayKey(day)
 return item
}
async function refineJournal(item,text){
 try{
  const d=await analyzeMood(text)
  // 等待期间手记可能已被删除：别把结果写回一条不存在的记录。
  if(!priv.includes(item)||!applyMoodReading(item,d))return
  await save()
  // 仍停在这篇手记所在的湖畔页面时，让天光跟着更新；留在别的页面就只安静的存好。
  if(view===2&&entries.includes(item)){tint=entries.at(-1)?.col||null;lakeCache=null;dirty=true}
 }catch{}
}

const hint=[
'公开后所有同学都能看到，10 天后自动消失 · 请不要写联系方式或具体的人',
'投入漂流池 · 任何同学都可能读到 · 请不要写联系方式',
'湖畔拾光 · 只存在这台设备上，已用密码加密'
]
let wishTask=null
function abortWishTask(){const task=wishTask;wishTask=null;if(task)task.ctrl.abort()}
function cancelWishRecognition(){abortWishTask();if(dlg.open)dlg.close()}
if(typeof dlg!=='undefined'&&dlg.addEventListener)dlg.addEventListener('close',()=>{if(wishTask)abortWishTask()})

function showWishRecognizing(){
 modal('正在识别','<div class="wish-state" role="status" aria-live="polite"><div class="wish-orbit" aria-hidden="true"><b>✦</b></div><p>正在识别你的心事…</p><small>识别完成后，星星才会亮起。请稍等片刻。</small></div><div class="actions"><button type="button" class="outline" id="wish-cancel">取消发布</button></div>')
 q('#wish-cancel').onclick=cancelWishRecognition
}
function editWishDraft(draft){
 return Promise.resolve(compose()).then(()=>{
  const ta=q('#draft textarea')
  if(ta){ta.value=draft.text;ta.focus()}
  const placeSelect=q('#draft select')
  if(placeSelect&&draft.place)placeSelect.value=draft.place
  const archive=q('#archive')
  if(archive)archive.checked=draft.copy
 })
}
function showWishFailure(draft,err){
 const timedOut=err&&err.code==='TIMEOUT'
 const detail=timedOut?'识别用时太久，这次没有发布。':((err&&err.message)||'这次没有发布成功，请重试。')
 const tip=timedOut?'已终止本次识别，你的内容还在，可以直接重试。':'你的内容还在，可以直接重试。'
 modal('发布失败，请重试','<div class="wish-state wish-failed" role="alert"><div class="wish-orbit failed" aria-hidden="true"><b>!</b></div><p>'+esc(detail)+'</p><small>'+tip+'</small></div><div class="actions"><button type="button" class="outline" id="wish-edit">返回修改</button><button type="button" class="primary" id="wish-retry">重试发布</button></div>')
 q('#wish-edit').onclick=()=>editWishDraft(draft)
 q('#wish-retry').onclick=()=>submitWish(draft)
}
async function submitWish(draft){
 // 每次发布独立持有取消器：重试/取消/关闭弹层都会中止上一轮识别，避免迟到响应把星星补出来。
 if(wishTask)abortWishTask()
 const task={ctrl:new AbortController()}
 wishTask=task
 showWishRecognizing()
 let created
 try{
  created=await publishWish(draft.text,draft.place,{signal:task.ctrl.signal})
 }catch(err){
  if(wishTask!==task)return
  wishTask=null
  if(err&&err.code==='CRISIS_SUPPORT'){supportCard(err.details&&err.details.support,draft.text);return}
  if(err&&(err.code==='CONTENT_NEEDS_REWRITE'||err.code==='MAILBOX_BOUNDARY')){fail(err);return}
  showWishFailure(draft,err);return
 }
 if(wishTask!==task)return
 wishTask=null
 dlg.close()
 const item=starToItem(created)
 item.mine=true
 // 刚发的这颗立刻当主星高亮，不用等服务端回传 isLatestMine
 for(const s of pub)s.latest=false
 item.latest=true
 pub.push(item)
 state.copy=draft.copy
 tips.read=1;tips.write=1
 if(state.copy)priv.push({...item,day:dayKey(new Date()),archived:true,responses:[]})
 await save()
 dirty=true;effect(item,true)
 toast2('你的心事落在了这片星空里')
 setTimeout(()=>{refreshSky(true).catch(()=>{})},2400)
}

async function compose(reply=false){
 if(view===2&&typeof vaultRequire==='function'&&!vaultRequire(()=>compose(reply)))return
const mail=view===1
const note=reply?'只回给寄这封信的同学 · 请不要写联系方式':hint[view]
const placeSelect=view===0&&!reply?'<select aria-label="选择地点">'+options(['不标地点',...places])+'</select>':''
const toneSelect=view===2?'<label>心情色调<select id="tone">'+options(['自动 · 识别关键词',...names])+'</select></label>':''
const archive=view===0&&!reply&&(typeof vaultUnlocked!=='function'||vaultUnlocked())?'<label><input type="checkbox" id="archive" '+(state.copy===false?'':'checked')+'>同时收藏至湖畔拾光</label>':''
const button=reply?'确认回信':['点亮一颗星','寄出纸船','保存手记'][view]
const title=reply?'回一封信':['寄向星海拾语','写一封漂流信','写于' + dayKey(day) + ''][view]
modal(title,'<form id="draft">'+placeSelect+'<textarea maxlength="300" required placeholder="写下此刻想说的话……"></textarea><small>'+note+'</small>'+toneSelect+archive+'<div class="actions"><button type="button" class="outline" onclick="dlg.close()">取消</button><button class="primary">'+button+'</button></div></form>')
if(view===2)writing()
q('#draft').onsubmit=async e=>{
e.preventDefault()
 let text=q('#draft textarea').value.trim(),place=q('#draft select')?.value
 if(!text)return q('#draft textarea').focus()
 if(view===0)return submitWish({text,place,copy:Boolean(q('#archive')?.checked)})
 const btn=q('#draft .primary'),label=btn.textContent
 btn.disabled=true;btn.textContent='发送中…'
try{
if(mail){
if(reply){
if(!letters[idx]||letters[idx].replied){btn.disabled=false;btn.textContent=label;return}
await replyLetter(letters[idx].id,text)
letters[idx].replied=true;letters[idx].reply=text
}else await sendLetter(text)
await loadSent()
dlg.close();mode(1);launch();toast2(reply?'回信已送出':'纸船已投进湖里')
return
}
 if(view===2){
 // 手记只存在本机：先保存并关掉弹层，不能把「已写好」拖成等模型。
 // 「自动」时再在后台问一次分析器（只算不存）；拿不到就保留本地判断。
 const picked=q('#tone').selectedIndex-1
 const item=journalItem(text,picked)
 priv.push(item);await save();btn.disabled=false;btn.textContent=label
 mode(2);lightAt=clock();moveUntil=lightAt+2
 toast2(item.dom?'已留在湖畔 · 自动识别为「'+item.dom+'」':'已留在湖畔')
 if(picked<0)refineJournal(item,text)
 return
 }
}catch(err){
 if(err&&err.code==='CRISIS_SUPPORT'){
  // 内容不会被保存，但别让用户白写：支持卡片里给一个「存进本地手记」的出口。
  supportCard(err.details&&err.details.support,text)
  return
 }
 fail(err);btn.disabled=false;btn.textContent=label;return
}
}}

function skyOverviewMeta(s){
 const status=s.archived?' · ✧ 星空存档':s.mine?' · 我写的':' · 同校同学'
 let meta=esc(s.place)+status
 if(!view){
  const when=minuteTime(Number.isFinite(s.publishedAt)?s.publishedAt:s.time)
  if(when)meta+=' · '+when
  meta+=' · 心情：'+esc(s.dom||'未识别')
 }
 if(s.liked)meta+=' · ✦ 已同感'
 return meta
}
function listSky(){
 if(view===2&&typeof vaultRequire==='function'&&!vaultRequire(()=>listSky()))return
 const placesHere=[...new Set(shown.map(s=>s.place))]
 const rows=[...shown].reverse().filter(s=>!filterPlace||filterPlace==='全部地点'||filterPlace===s.place)
 modal(view?'我的手记':'校园心事',(view?'':'<select id="area" aria-label="筛选地点" onchange="filterPlace=this.value;listSky()">'+options(['全部地点',...placesHere])+'</select>')+(rows.map(s=>'<button class="row" onclick="readStar('+shown.indexOf(s)+')"><small>'+skyOverviewMeta(s)+'</small><span>'+esc(s.text)+'</span></button>').join('')||'<p>这里还没有记录。</p>'))
 if(filterPlace&&q('#area'))q('#area').value=filterPlace
}
function readStar(i){
 selected=i;let s=shown[i]
 if(!s)return
 if(view===2&&s.time){choose(s.day?new Date(s.day+"T12:00:00"):new Date(s.time));tint=s.col||null}
 if(!view){tips.read=1;afterRead=true;save()}
 let title=esc(s.place)
 if(!view){
  const when=minuteTime(Number.isFinite(s.publishedAt)?s.publishedAt:s.time)
  if(when)title+=' · '+when
 }else if(s.time)title+=' · '+(s.day||new Date(s.time).toLocaleDateString())
 modal(title,'<small>'+(s.archived?'✧ 星空存档':s.mine?'我写的':view?'湖畔手记':'同校同学')+'</small><p class="copy">'+esc(s.text)+'</p>'+(s.dom?'<small>'+(view?'心情':'情绪')+' · '+esc(s.dom)+'</small>':'')+(!view?'<small>✦ '+(s.count||0)+' 人同感</small>':'')+'<div class="between"><button class="outline" onclick="listSky()">返回列表</button>'+(s.mine||view?'<button onclick="removeItem()">删除</button>':'<button class="primary echoBtn" onclick="resonate()">'+(s.liked?'收回同感':'✧ 我也有同感')+'</button>')+'</div>')
}
function removeItem(){
let s=shown[selected],a=!view&&priv.find(x=>x.archived&&x.time===s.time)
modal('删除这条记录？',(a?'<label><input type="checkbox" id="keep" checked>保留湖畔拾光中的存档</label>':'')+'<div class="actions"><button onclick="dlg.close()">取消</button><button class="primary" id="yes">确认删除</button></div>')
q('#yes').onclick=async()=>{
if(!view&&s.id){try{await removeTreehole(s.id)}catch(err){fail(err);return}}
 if(a&&!q('#keep').checked)priv.splice(priv.indexOf(a),1)
 shown.splice(selected,1);await save();mode(view)
}
}
function readMail(){
 let m=letters[idx]
 if(!m)return modal('信箱暂空','<p>这一趟湖面上没有新的信。</p>')
 const when=minuteTime(m.time)
 modal('一封校园来信','<div class="paper"><small>'+esc(m.from)+(when?' · '+when:'')+'</small><p class="copy">'+esc(m.text)+'</p></div>'+(m.reply?'<small>你的回信：'+esc(m.reply)+'</small>':'')+'<div class="actions"><button class="outline" onclick="listBoats()">纸船总览</button><button onclick="skip()">不再接收这封</button><button class="outline" onclick="idx=(idx+1)%letters.length;readMail()">下一封</button><button class="primary" '+(m.replied?'disabled>已回信':'onclick="compose(true)">回信')+'</button></div>')
}
function skip(){if(letters[idx])hideMail(letters[idx].id);letters.splice(idx,1);idx=0;mode(1);readMail()}
async function listBoats(){
 try{await loadPoolOverview()}catch(e){fail(e);return}
 const rows=letters.map((m,i)=>{
  const when=minuteTime(m.time)
  return '<button class="row" onclick="idx='+i+';readMail()"><small>'+esc(m.from)+(when?' · '+when:'')+'</small><span>'+esc(m.text)+'</span></button>'
 }).join('')
 modal('纸船总览',rows||'<p>湖面上还没有漂来的信。</p>')
}
async function outbox(){
 try{await loadSent()}catch(e){fail(e);return}
 modal('寄出的信',sent.map(m=>'<div class="row"><small>漂流池 · '+minuteTime(m.time)+'</small><p style="white-space:pre-wrap">'+esc(m.text)+'</p></div>').join('')||'<p>你还没有寄出过信。</p>')
}

// 收到的信：别人捡到你的纸船后的回信。打开即标记已读。
async function inboxList(){
 try{await loadInbox()}catch(e){fail(e);return}
 modal('收到的信',inboxed.map((m,i)=>'<button class="row" onclick="readInbox('+i+')"><small>'+esc(m.from)+(m.unread?' · 未读':'')+' · '+minuteTime(m.time)+'</small><span>'+esc(m.text)+'</span></button>').join('')||'<p>还没有人回信。投一封纸船出去，等一位同学捡起。</p>')
}
async function readInbox(i){
const m=inboxed[i]
if(!m)return
 await markMailRead(m.id)
 if(m.unread){m.unread=false;net.unread=Math.max(0,(net.unread||0)-1)}
 const when=minuteTime(m.time)
 modal('一封回信','<div class="paper"><small>'+esc(m.from)+(when?' · '+when:'')+'</small><p class="copy">'+esc(m.text)+'</p></div><div class="actions"><button class="outline" onclick="inboxList()">返回</button><button class="primary" onclick="dlg.close()">好</button></div>')
refreshBadge()
}
function saveCrisisDraft(){
 const text=String(net.crisisDraft||'').trim()
 if(!text)return
 const store=async()=>{
  const item={time:Date.now(),text,place:'我的手记',v:0,a:.5,mine:true,tone:-1,dom:'',responses:[]}
  item.col=mood(item,0);item.day=dayKey(day)
  priv.push(item);await save();dlg.close();mode(2)
  toast2('已留在湖畔拾光，已用密码加密保存在这台设备上')
 }
 if(typeof vaultRequire==='function'&&!vaultRequire(store))return
 store()
}
function refreshBadge(){
const el=q('#mailBadge')
if(!el)return
const n=net.unread||0
el.textContent=n>9?'9+':String(n)
el.hidden=!n
}
