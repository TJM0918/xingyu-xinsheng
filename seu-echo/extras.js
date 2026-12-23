let state={},mouse={},flash,afterRead=false,band,timer
const AURORA_STORAGE_KEY='seu.aurora.1'
try{state=JSON.parse(localStorage.getItem(AURORA_STORAGE_KEY))||{}}catch{}
const tips=state.tips||{}
net.hidden=state.hiddenMail||[]
// 手记从旧版明文存档迁入本机保险箱：解锁前不加载正文；建立密码后再清掉旧明文字段。
vaultBoot(Array.isArray(state.priv)?state.priv:[])
if(vaultExists()&&Object.prototype.hasOwnProperty.call(state,'priv')){
 delete state.priv
 try{localStorage.setItem(AURORA_STORAGE_KEY,JSON.stringify({...state}))}catch{}
}
function save(){
 try{
  const disk={welcome:state.welcome,found,tips,copy:state.copy,hiddenMail:net.hidden}
  if(!vaultExists())disk.priv=state.priv
  localStorage.setItem(AURORA_STORAGE_KEY,JSON.stringify(disk))
 }
 catch{setTimeout(()=>toast2('本机存储不可用，关闭页面前请另存'),500)}
 if(typeof vaultUnlocked==='function'&&vaultUnlocked())return vaultSaveCurrent()
}
function wake(){
 q('#lab').classList.remove('rest');clearTimeout(timer)
 timer=setTimeout(()=>{if(!dlg.open&&!touches.size)q('#lab').classList.add('rest')},6000)
}
for(let ev of ['pointermove','pointerdown','keydown','wheel','focusin'])addEventListener(ev,wake,{passive:true})
wake()
function menu(){
 modal('星语心声','<button class="row gold" onclick="'+['listSky','listBoats','listSky'][view]+'()">'+['浏览全部心事','纸船总览','回看全部手记'][view]+'　›</button>'+(view===1?'<button class="row" onclick="outbox()">寄出的信</button><button class="row" onclick="inboxList()">收到的信'+((net.unread||0)?'　·　'+(net.unread>9?'9+':net.unread)+' 未读':'')+'</button>':'')+(view===2?'<button class="row" onclick="'+(vaultUnlocked()?'lockJournal()':'vaultPrompt()')+'">'+(vaultUnlocked()?'锁定湖畔拾光':'解锁湖畔拾光')+'</button><button class="row" onclick="calendar()">日历</button><button class="row" onclick="album()">拾光册</button>':'')+(!view?'<button class="row" onclick="dlg.close();setSky(!exploring)">'+(exploring?'回到湖畔':'全屏观星')+'</button>':'')+'<button class="row" id="sound" onclick="audioToggle()">♫　'+(soundOn?'有声':'静音')+'</button><button class="row" onclick="aboutLab()">使用说明与动效设置</button><button class="row" onclick="Object.keys(tips).forEach(k=>delete tips[k]);save();mode(0)">重新开启引导</button><small>'+(net.ready?'已连接校园信箱 · 心事与来信来自同学':'连接不上校园信箱 · 请检查网络后刷新')+'</small>')
}
const names=['喜悦','平静','悲伤','焦虑','愤怒','迷茫'],palette=['#ffbf68','#dbeaff','#76bbff','#c799ff','#ff896d','#70e0cc']
const moodRules=[/开心|快乐|喜欢|好棒|幸福|高兴|哈哈|成功|太好了|终于|爱你|🥰/g,/平静|安静|轻松|安心|晚安|舒服|放松/g,/难过|想家|失落|哭|伤心|孤独|悲伤|失恋|想念|心疼/g,/焦虑|紧张|害怕|担心|压力|失眠|不安|慌/g,/愤怒|生气|气死|烦死|讨厌|可恶|火大/g,/迷茫|不知道|不懂|困惑|怎么办|不确定|犹豫/g]
// 本地关键词分类：命中最多的那一类。既给颜色兜底，也给「心情」一个可读的名字。
function keywordTone(text){
 const a=moodRules.map(r=>(String(text).match(r)||[]).length)
 let best=-1
 for(let j=0;j<a.length;j++)if(a[j]>0&&(best<0||a[j]>a[best]))best=j
 return best
}
function mood(s,i){
 let a=moodRules.map(r=>(s.text.match(r)||[]).length)
 if(s.tone>=0)return palette[s.tone]
 if(!a.some(Boolean))return palette[s.mine?1:([0,3,1,2,0,2,1,0,5,0,1,5][i]??1)]
 return '#'+[1,3,5].map(k=>Math.round(a.reduce((v,n,j)=>v+n*parseInt(palette[j].slice(k,k+2),16),0)/a.reduce((v,n)=>v+n)).toString(16).padStart(2,'0')).join('')
}
// A seeded, cached strip of layered galactic dust. Only its projection moves.
function milky(){
 let w=Math.ceil(W*1.12),h=Math.ceil(H*.65)
 if(!band||band.w!==w||band.h!==h){
 let c=document.createElement('canvas'),d=c.getContext('2d'),z=Math.min(1.6,D)
 c.width=w*z;c.height=h*z;d.scale(z,z);band={w,h,c}
 let seed=303,R=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 for(let i=0;i<14500;i++){
 let u=R(),v=R()+R()+R()-1.5,b=.82-.67*u+.045*Math.sin(9*u),x=u*w,y=h*(b+v*(i<350?.34:.21))
 if(i<350){
 let r=(.025+.19*R())*h,l=d.createRadialGradient(x,y,0,x,y,r)
 l.addColorStop(0,i%3?'#739cff10':'#eeb6fe12');l.addColorStop(1,'#879bff00');d.fillStyle=l;d.fillRect(x-r,y-r,2*r,2*r)
 }else{
 if(Math.abs(v+.07*Math.sin(20*u))<.1&&R()<.88)continue
 let r=.27+R()**7*1.03
 d.globalAlpha=(.12+R()*.64)*Math.min(1,5*u,6*(1-u))
 d.fillStyle=i%7?'#d1e9ff':'#ffdbbb';d.fillRect(x,y,r,r)
 }}
 d.globalAlpha=1;d.globalCompositeOperation='destination-in';let l=d.createLinearGradient(0,0,0,h);l.addColorStop(0,'transparent');l.addColorStop(.22,'white');l.addColorStop(.74,'white');l.addColorStop(1,'transparent');d.fillStyle=l;d.fillRect(0,0,w,h)
 }
 g.save();g.globalCompositeOperation='screen';g.globalAlpha=.40*(1-depth)*(1-solar)
 g.drawImage(band.c,-W*.06+px*.065,py*.055,w,horizon()*.83);g.restore()
}
function star(x,y,r,c,a){
 halo(x,y,r*5.7,c,.48*a);halo(x,y,r*2.35,c,.97*a)
 g.save();g.translate(x,y);g.globalAlpha=a;g.fillStyle=c
 for(let j=0;j<2;j++){
 let l=r*(j?1.08:1.8),m=.19*r
 g.beginPath();g.moveTo(0,-l);g.quadraticCurveTo(m*.35,-m,m,0);g.quadraticCurveTo(m*.35,m,0,l);g.quadraticCurveTo(-m*.35,m,-m,0);g.quadraticCurveTo(-m*.35,-m,0,-l);g.fill();g.rotate(PI/2)
 }
 dot(0,0,r*.32,c);dot(0,0,r*.215,'#fffffa');g.restore()
}
function heavens(t){
 const tip=q('#tip'),guide=!tips.read&&lift<.05&&!fx&&!wide
 tip.hidden=!guide
 // 心事越多，星越小：密的时候退化成真正的星场，而不是一团光斑
 const dense=Math.min(1,Math.sqrt(16/Math.max(pub.length,1)))
 for(let [i,s] of pub.entries()){
 let [x,y]=skyPoint(s,i),near=Math.hypot(mouse.x-x,mouse.y-y),hover=near<46?1-near/46:0
  const primary=i===0||s.latest,secondary=[1,2,4,7].includes(i)||i>=12&&i%4===0
 const rank=primary?1:secondary?.60:.39
 const active=echo?.i===i,u=active?echo.u:0
 const pulse=active?Math.sin(Math.PI*ramp(0,.93,u)):0
 const base=(W<600?7.6:9.3)*rank*(1+.065*Math.cos(t*(1+i%5*.18)+i*4))*Math.sqrt(zoom)*(.55+.45*dense)
 let r=base+hover*3+pulse*(primary?2:6)
 if(x< -85||x>W+85||y< -85||y>H+85)continue
 let c=s.soft||(s.soft='#'+[1,3,5].map(k=>Math.round(mix(parseInt((s.col||mood(s,i)).slice(k,k+2),16),[239,237,234][(k-1)/2],.52)).toString(16).padStart(2,'0')).join(''))
 let a=clamp(Math.min(y-qTop+10,foot-y+45)/25)*(active?1:(.62+.38*rank)*(1-.62*focusLight))
 if(fx?.post&&fx.i===i&&clock()-fx.start<.87)a=0
 if(active){skyEcho(x,y,u);if(!echo.sky)lakeEcho(x,u,t);halo(x,y,r*5,'#ffd795',pulse*.6)}
 star(x,y,r,c,a)
 if(a&&s.mine)line(x,y,Math.max(10,r*2),Math.max(10,r*2),c+'99',.8)
 if(s.liked)companion(x,y,base,active?ramp(.66,.91,u):a)
 if(a>.2)hit.push({x,y,r:Math.min(44,26*Math.sqrt(zoom)),i})
 if(!i&&guide){let msg=W<370||H<690?'点星读心事':'点这颗星，读一段心事';if(tip.textContent!==msg)tip.textContent=msg;tip.style.left=clamp(x,90,W-90)+'px';tip.style.top=(y+19)+'px';line(x,y,16+2*Math.sin(t*2),16+2*Math.sin(t*2),'#ffdc9c99')}
 }
 if(!pub.length){g.fillStyle='#ffdfb8';g.font='16px serif';g.textAlign='center';g.fillText('这片夜空还很安静，要写下第一条吗？',W/2,mid)}
 if(flash){let u=(clock()-flash.start)/.34;if(u>1)flash=null;else line(flash.x,flash.y,40*u,40*u,'rgba(255,237,185,'+(1-u)+')')}
 let f=((t+5)%18)/1.45
 if(f<1&&motion){let x=W*(.85-f*.45),y=topY+f*H*.22;let gr=g.createLinearGradient(x,y,x+94,y-48);gr.addColorStop(0,'#ffecd5');gr.addColorStop(1,'#ffd19200');g.save();g.globalAlpha=Math.sin(f*PI);g.strokeStyle=gr;g.beginPath();g.moveTo(x,y);g.lineTo(x+94,y-48);g.stroke();g.restore()}
}
