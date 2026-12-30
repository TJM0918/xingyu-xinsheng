// 与后端通信。页面与 API 由同一个服务同源托管，匿名身份靠 Cookie 自动携带。
// 公开心事走 /api/stats/realtime 一把拉齐（带 isMine / resonated / 共鸣数），
// 漂流池信件走 /api/mailbox/pool，湖畔拾光的手记仍然只存在本机，不联网。
let net={at:0,hidden:[],ready:false,session:false,sky:false,inbox:false,unread:0,crisisDraft:''}

class ApiError extends Error{
  constructor(code,message,details,status){super(message||'出了点问题，稍后再试一次');this.code=code;this.details=details;this.status=status}
}

async function api(path,{method='GET',body,timeout=15000,signal}={}){
  // 发布要等后端判情绪（最长 5s），但再慢也不能让按钮一直停在「发送中…」。
  const ctrl=new AbortController(),abortFromCaller=()=>ctrl.abort()
  let expired=false
  if(signal?.aborted)ctrl.abort()
  else signal?.addEventListener('abort',abortFromCaller,{once:true})
  const timer=setTimeout(()=>{expired=true;ctrl.abort()},timeout)
  const aborted=()=>expired?new ApiError('TIMEOUT','等太久了，先看看网络再试一次'):new ApiError('ABORTED','已取消发布')
  try{
    let res
    try{
      res=await fetch(path,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,credentials:'same-origin',signal:ctrl.signal})
    }catch(e){
      if(ctrl.signal.aborted||(e&&e.name==='AbortError'))throw aborted()
      throw new ApiError('NETWORK','连不上校园信箱，看看网络再试一次')
    }
    let payload={}
    try{payload=await res.json()}
    catch(e){
      // 计时器要覆盖到读完响应体：只收到响应头但正文一直不到，同样不能无限等。
      if(ctrl.signal.aborted||(e&&e.name==='AbortError'))throw aborted()
    }
    if(!res.ok||payload.ok===false){
      const err=payload.error||{}
      throw new ApiError(err.code||'HTTP_'+res.status,err.message||'出了点问题，稍后再试一次',err.details,res.status)
    }
    return payload
  }finally{
    clearTimeout(timer)
    signal?.removeEventListener('abort',abortFromCaller)
  }
}


// 星星的落点完全用 layout 里原来那套分布（scene.js 的 skyPoint），这里不参与。

// 后端 15 类主导情绪 → 页面 6 色
const domTone={喜悦:0,释然:0,期待:0,感激:0,平静:1,麻木:1,悲伤:2,委屈:2,孤独:2,疲惫:2,自卑:2,羞耻:2,焦虑:3,愤怒:4,迷茫:5}
function toneOf(dom){return dom&&domTone[dom]!==undefined?domTone[dom]:1}

// 公开池地点：页面自己的说法 → 后端枚举
const placeKey={'九龙湖':'jiulonghu','图书馆':'library','桃园食堂':'canteen','四牌楼':'sipailou','教学楼':'teaching_building','宿舍':'dorm','校园一角':'other','不标地点':'unspecified'}

// ── 身份 ────────────────────────────────────────────────────────
async function ensureSession(){
  const p=await api('/api/session')
  return (p.data&&p.data.anonymousId)||''
}

// 湖畔拾光的「自动 · 识别关键词」：交给后端的 15 类分析器，比页面里那 6 类正则准。
// 这个接口只算不存（meta.persisted=false），手记正文不会落库；失败时调用方回退本地词表。
async function analyzeMood(text){
  const p=await api('/api/analyze',{method:'POST',body:{text}})
  return p.data||{}
}

// ── 星空：公开心事 ─────────────────────────────────────────────
// 公开心事必须等情绪识别完成才落库；超过这个时间客户端主动中止，并允许用户重试。
const WISH_PUBLISH_TIMEOUT=10000
function starToItem(s){
  const v=typeof s.valence==='number'?s.valence:0,a=typeof s.arousal==='number'?s.arousal:.5
  const time=s.createdAt?Date.parse(s.createdAt):Date.now()
  const published=s.publishAt?Date.parse(s.publishAt):time
  return{
    id:String(s.id),
    text:s.content||'',
    place:s.campusLocationLabel||s.sceneTagLabel||'校园',
    scene:s.sceneTagLabel||'',
    time,
    publishedAt:Number.isFinite(published)?published:time,
    v,a,
    tone:-1,
    col:palette[toneOf(s.dominantEmotion)],
    dom:s.dominantEmotion||'',
    mine:!!s.isMine,
    latest:!!s.isLatestMine,
    liked:!!s.resonated,
    count:Number(s.resonanceCount)||0,
    responses:[]
  }
}
async function loadSky(){
  const p=await api('/api/stats/realtime?limit=100')
  const stars=p.data&&Array.isArray(p.data.stars)?p.data.stars:[]
  // 按时间正序排：新星接在队尾，已经落位的星不会因为别人发布而跳走
  const list=stars.map(starToItem).sort((a,b)=>a.time-b.time)
  pub.splice(0,pub.length,...list)
  net.at=Date.now()
  dirty=true
  return pub.length
}

// 发布一条公开心事。情绪与强度由服务端分析给出，这里只发正文 ——
// 配了模型时少一次往返（否则会为了拿 emotion/intensity 先调一次 /api/analyze）。
// 危机内容由服务端直接返回 422 CRISIS_SUPPORT，交给 fail() 弹求助卡片。
async function publishWish(text,place,{signal,timeout=WISH_PUBLISH_TIMEOUT}={}){
  const p=await api('/api/treeholes',{method:'POST',body:{content:text,isPublic:true,mode:'public',sceneTag:'other',campusLocation:placeKey[place]||'unspecified'},signal,timeout})
  if(typeof refreshWeather==='function')refreshWeather()
  return p.data
}
async function toggleResonate(id){
  const p=await api('/api/treeholes/'+encodeURIComponent(id)+'/resonate',{method:'POST'})
  return p.data||{}
}
async function removeTreehole(id){
  await api('/api/treeholes/'+encodeURIComponent(id),{method:'DELETE'})
  if(typeof refreshWeather==='function')refreshWeather()
}

// ── 漂流池信箱 ──────────────────────────────────────────────────
function mailToItem(m){
  return{
    id:String(m.id),
    text:m.content||'',
    from:(m.counterpart&&m.counterpart.label)||'一位同校同学',
    time:m.createdAt?Date.parse(m.createdAt):Date.now(),
    replied:false,
    thread:String(m.threadId||''),
    pool:!!m.isPool
  }
}
async function loadPool(){
  const p=await api('/api/mailbox/pool?limit=12')
  const rows=p.data&&Array.isArray(p.data)?p.data:[]
  const hide=new Set(net.hidden)
  letters.splice(0,letters.length,...rows.filter(m=>!hide.has(String(m.id))).map(mailToItem))
  dirty=true
  return letters.length
}
async function loadPoolOverview(){
  // 总览逐页取完，避免只看到前 12 封；场景里的纸船仍保持轻量。
  let page=1,hasMore=true
  const rows=[]
  while(hasMore){
    const p=await api('/api/mailbox/pool?page='+page+'&limit=50')
    const batch=p.data&&Array.isArray(p.data)?p.data:[]
    rows.push(...batch)
    hasMore=Boolean(p.meta&&p.meta.hasMore)&&batch.length>0
    page++
  }
  const hide=new Set(net.hidden)
  letters.splice(0,letters.length,...rows.filter(m=>!hide.has(String(m.id))).map(mailToItem))
  dirty=true
  return letters.length
}
async function loadSent(){
  const p=await api('/api/mailbox/sent?limit=30')
  const rows=p.data&&Array.isArray(p.data)?p.data:[]
  sent.splice(0,sent.length,...rows.map(mailToItem))
  return sent.length
}
// 收到的信：别人捡到你的纸船后的回信，以及定向寄给你的信。
async function loadInbox(){
  const p=await api('/api/mailbox/inbox?limit=30')
  const rows=p.data&&Array.isArray(p.data)?p.data:[]
  inboxed.splice(0,inboxed.length,...rows.map(m=>({...mailToItem(m),unread:!!m.isUnread})))
  net.unread=Number(p.meta&&p.meta.unreadCount)||0
  return inboxed.length
}
async function markMailRead(id){
  try{await api('/api/mailbox/'+encodeURIComponent(id)+'/read',{method:'PATCH'})}catch{}
}
async function sendLetter(text){
  const p=await api('/api/mailbox',{method:'POST',body:{content:text}})
  return p.data
}
async function replyLetter(id,text){
  const p=await api('/api/mailbox/'+encodeURIComponent(id)+'/reply',{method:'POST',body:{content:text}})
  return p.data
}
function hideMail(id){
  if(!net.hidden.includes(id)){net.hidden.push(id);state.hiddenMail=net.hidden.slice();save()}
}

// 界面用的包装：quiet 时不弹错（自动刷新失败就安静地保留旧数据）
async function refreshSky(quiet){
  try{return await loadSky()}
  catch(e){if(!quiet)fail(e);throw e}
}
async function refreshMail(quiet){
  try{await loadPool();return letters.length}
  catch(e){if(!quiet)fail(e);throw e}
}
// 未读数：进漂信场景或收到回信后更新角标
async function refreshInbox(quiet){
  try{await loadInbox();refreshBadge();return net.unread||0}
  catch(e){if(!quiet)fail(e);throw e}
}

// ── 出错时怎么说话 ─────────────────────────────────────────────
function supportCard(support,draft){
  // 危机内容不会被保存：把刚才写下的句子留在页面里，由用户决定要不要放进本地手记。
  net.crisisDraft=draft||''
  const hot=(support&&support.hotlines||[]).map(h=>'<div class="row"><small>'+esc(h.name)+'</small><span>'+esc(h.phone)+'</span></div>').join('')
  const campus=support&&support.campus?'<div class="row"><small>'+esc(support.campus.name)+'</small><span>'+esc(support.campus.phone)+'</span></div>':''
  const keep=draft?'<button class="outline" onclick="saveCrisisDraft()">把这段话留在湖畔拾光</button>':''
  modal('这句话没有被保存','<p>'+esc((support&&support.message)||'先不用一个人扛。请把安全放在第一位。')+'</p>'+hot+campus+'<div class="actions">'+keep+'<button class="primary" onclick="dlg.close()">我知道了</button></div>')
}
function fail(e){
  const code=(e&&e.code)||''
  if(code==='CRISIS_SUPPORT'){supportCard(e.details&&e.details.support);return}
  if(code==='RATE_LIMITED'){toast2((e&&e.message)||'慢一点，稍后再试一次');return}
  if(code==='CONTENT_NEEDS_REWRITE'||code==='MAILBOX_BOUNDARY'){modal('换个说法', '<p>'+esc(e.message)+'</p><div class="actions"><button class="primary" onclick="dlg.close()">好</button></div>');return}
  toast2((e&&e.message)||'出了点问题，稍后再试一次')
}

// ── 启动 ────────────────────────────────────────────────────────
async function boot(){
  // 匿名身份是后面所有请求的前提；它失败才算「整站没连上」。
  try{await ensureSession();net.session=true}
  catch(e){net.ready=false;fail(e);return}

  // 星图和收件箱互不牵连：一个挂了不该把另一个也永久关掉。
  try{await loadSky();net.sky=true}
  catch(e){net.sky=false;fail(e)}
  try{await loadInbox();net.inbox=true}
  catch(e){net.inbox=false;console.warn('收件箱暂时没连上：',e&&e.message)}

  refreshBadge()
  net.ready=true
}
