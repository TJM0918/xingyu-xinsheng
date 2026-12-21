let view=-1,idx=0,toastTimer,selected=0,shown=[],filterPlace='',motion=!matchMedia('(prefers-reduced-motion: reduce)').matches
const canvas=q('#world'),g=canvas.getContext('2d',{alpha:false}),PI=Math.PI,TAU=2*PI,clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,ease=x=>x*x*(3-2*x),clock=()=>performance.now()/1000
let W,H,D,topY,foot,mid,wide,hit=[],dirty=true,time=0,last=0,moveUntil=0,angle=.12,tilt=.45,zoom=1,px=0,py=0,fx=null,transit=null,solar=0,depth=0,trip=null,seed=7521
const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const dust=Array.from({length:570},()=>[rnd(),rnd(),rnd(),rnd()*TAU])
const ripple=Array.from({length:140},()=>[rnd(),rnd(),rnd()*TAU,rnd()])
function measure(){
 if(W!==innerWidth||H!==innerHeight){stopFilm();lakeCache=previous=null}
 W=innerWidth;H=innerHeight;wide=W>H&&H<511;D=Math.min(devicePixelRatio||1,W<780?1.85:1.6,Math.sqrt(3600000/(W*H)))
 if(canvas.width!==Math.round(W*D)||canvas.height!==Math.round(H*D)){canvas.width=Math.round(W*D);canvas.height=Math.round(H*D);canvas.style.width=W+'px';canvas.style.height=H+'px';g.setTransform(D,0,0,D,0,0)}
 const hero=q('.hero'),bottom=q('.bottom');if(!hero)return
 qTop=q("#lab header").offsetHeight;topY=Math.max(hero.offsetTop+hero.offsetHeight,q('#lab header').offsetHeight)+14;foot=bottom.offsetTop-12;mid=(topY+foot)/2;dirty=true;clampPan()
}
function keyboard(){let v=window.visualViewport;dlg.style.setProperty('--kb',Math.max(0,innerHeight-(v?.height||innerHeight)-(v?.offsetTop||0))+'px')}
window.visualViewport?.addEventListener('resize',keyboard);window.visualViewport?.addEventListener('scroll',keyboard)
addEventListener('resize',()=>{keyboard();measure()});document.fonts.ready.then(measure)
let exploring=false,lift=0,animLift=null,lastTap=null
// One scalar drives the horizon, field of view and controls.
let target=1
function interfaceAt(f){
 const alpha=1-ease(clamp((f-.09)/.42))
 const el=q('#lab')
 el.style.setProperty('--ui',alpha)
 el.style.setProperty('--back',ease(clamp((f-.33)/.30)))
 document.body.classList.toggle('exploring',alpha<.15)
 q('#returnSky').hidden=f<.34
 exploring=f>=.5
 if(exploring&&!tips.sky){tips.sky=1;save();toast2(matchMedia('(pointer:coarse)').matches?'单指拖动 · 双指缩放':'拖动探索 · 滚轮缩放')}
}
function setSky(on,instant=false){
 if(view!==0)return
 lastTap=null
 target=on?1.8:1
 animLift={button:true,start:clock(),from:zoom,x:px,y:py}
 if(instant||!motion){zoom=target;lift=+on;px=py=0;animLift=null;interfaceAt(lift)}
 dirty=true
}
function extent(){
 const b=limits(),scale=skyScale()*(.808+.192*lift)
 return {x:b.left+b.w/2,y:b.upper+b.h/2,w:b.w*scale,h:b.h*scale}
}
function skyScale(){return 1+.11*clamp((zoom-1)/.2)*(1-lift)+Math.max(0,zoom-1.8)*1.3}
function stepSky(now){
 const a=animLift,old=extent()
 if(a.button){
  const u=motion?ease(clamp((now-a.start)/.83)):1
  zoom=mix(a.from,target,u);px=a.x*(1-u);py=a.y*(1-u)
  if(u===1)zoom=target
 }else{
  const dt=clamp(now-a.tick,.001,.048);a.tick=now
  const d=target-zoom
  zoom+=motion?Math.sign(d)*Math.min(Math.abs(d)*(1-Math.exp(-dt*12)),dt*1.68):d
  if(Math.abs(target-zoom)<.001)zoom=target
 }
 lift=zoom<1.2?.052*ease(clamp((zoom-1)/.2)):.052+.948*ease(clamp((zoom-1.2)/.6))
 interfaceAt(lift)
 if(!a.button){
  const b=extent()
  px=a.x-b.x-(a.x-old.x-px)*b.w/old.w
  py=a.y-b.y-(a.y-old.y-py)*b.h/old.h
  clampPan()
 }
 if(zoom===target&&(!a.button||!motion||now-a.start>=.83)){
  animLift=null
  if(zoom===1)px=py=0
 }
 dirty=true
}
function limits(){
 const margin=wide?30:Math.max(26,W*.065)
 const left=mix(margin,28,lift),right=W-28
 const upper=mix(topY+10,Math.max(35,qTop+18),lift)
 const lower=Math.max(upper+20,Math.min(horizon()*.805-6,mix(foot-20,H-(wide?80:152),lift)))
 return {left,right,upper,lower,w:right-left,h:lower-upper}
}
function clampPan(release=false){
 if(view!==0)return
 const box=limits()
 const z=skyScale()*(.808+.192*lift)
 const margin=.5*Math.abs(z-1)+.08*lift
 px=clamp(px,-box.w*margin,box.w*margin)
 py=clamp(py,-box.h*margin,box.h*margin)
}
let qTop=60
function resetCam(){zoom=1;px=py=0;angle=.12;tilt=.62;dirty=true}
function mode(k){
 endEcho();const shot=beginFilm(k)

 if(view===0)setSky(false,true);lift=0;animLift=null;const change=k!==view,prev=view;view=k;dlg.close();filterPlace='';shown=k===0?pub:k===2?priv:[]
 resetCam()
 if(change){fx=null;trip=null;hit=[];clearTimeout(toastTimer);q('.note').style.opacity=0}
 if(k!==0)weatherPreview=null
 const to=k===1?1:0,up=k===2?1:0
 if(change&&prev>=0&&motion&&!shot&&prev!==2&&k!==2)transit={start:clock(),depth,solar,to,up}
 else if(change){depth=to;solar=up;transit=null}
 document.querySelectorAll('#lab nav button').forEach((b,i)=>{b.classList.toggle('active',i===k);b.setAttribute('aria-pressed',i===k)})
 if(!q('#weatherEntry')){
  const entry=document.createElement('button')
  entry.id='weatherEntry';entry.setAttribute('aria-label','今日东大 · 情绪天象');entry.onclick=showWeather
  entry.style.cssText='max-width:26vw;overflow:hidden;text-overflow:ellipsis;pointer-events:auto;font-size:clamp(10px,2.9vw,13px);color:#f6dcaa;padding:7px 3px;background:none;border:0;white-space:nowrap'
  q('#menu').before(entry)
 }
 q('#weatherEntry').hidden=k!==0
 applyWeather()
 q('nav').style.setProperty('--at',k*100+'%')
 const title=['今晚，过得如何？','有一封信，随波而来','留一点时间给自己'][k]
 ui.innerHTML='<div class="hero"><small>'+['九龙湖星夜','湖心邮局','九龙湖'][k]+'</small><h1>'+title+'</h1></div><div class="bottom"><div class="group"><button class="primary" onclick="compose()">'+['✧　写下心事','✧　寄一封信','＋　写篇手记'][k]+'</button></div></div>'
 q('#tip').hidden=true;mouse={};flash=null
 document.body.classList.toggle('journal',k===2)
 if(k===1&&!tips[k]){tips[k]=1;save();toast2('轻点纸船，拆一封信')}
 if(k===2){
  lakeUI()
  if(typeof vaultPrompt==='function'&&!vaultUnlocked())vaultPrompt()
 }
 measure();if(shot)runFilm(shot);chime([392,330,523][k]);tune()
 // 首次进入时 boot() 还没跑完，等它拿到匿名身份再拉数据，避免两个请求各领一个新 ID。
 if(k===0&&net.ready&&Date.now()-net.at>30000)refreshSky(true).catch(()=>{})
 if(k===1&&net.session){refreshMail(true).catch(()=>{});refreshInbox(true).catch(()=>{})}
}
function aboutLab(){modal('星语心声','<p>你点亮的心事，其他同学能看到，公开 10 天后会从星海消失；你投出的纸船，会漂到某个人手里；私密手记用密码加密后只保存在这台设备上，忘记密码无法找回。</p><p>不要留下手机号、社交账号。</p><p>湖畔拾光中，左右滑动切换月份，点日期打开日历，点长椅上的本子查看当天记录。光影随手记色调变化，天气为艺术效果。</p><div class="actions"><button class="outline" id="motionSwitch">'+(motion?'减少动效':'恢复动效')+'</button><button class="outline" onclick="replay()">重看序章</button></div>');q('#motionSwitch').onclick=()=>{motion=!motion;transit=null;depth=+(view===1);solar=+(view===2);fx=null;trip=null;dirty=true;dlg.close()}}
function enter(){q('#opening')?.remove();dirty=true}
function replay(){try{sessionStorage.removeItem('tide-intro')}catch{}dlg.close();mode(0);document.body.append(intro.cloneNode(true));showIntro()}
const intro=q('#opening').cloneNode(true)
function showIntro(){const el=q('#opening');if(!motion){enter();return}try{if(sessionStorage.getItem('tide-intro')){enter();return}sessionStorage.setItem('tide-intro','1')}catch{}setTimeout(()=>el.remove(),4560)}
// Ambient sound is generated locally after a user gesture.
let audio,master,waves,tone,soundOn=false
function audioToggle(){
 try{if(!audio){audio=new (window.AudioContext||window.webkitAudioContext)();master=audio.createGain();master.gain.value=0;master.connect(audio.destination)
 const buffer=audio.createBuffer(1,3*audio.sampleRate,audio.sampleRate),data=buffer.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
 const src=audio.createBufferSource();src.buffer=buffer;src.loop=true;waves=audio.createBiquadFilter();waves.type='lowpass';src.connect(waves);waves.connect(master);src.start()
 const mod=audio.createOscillator(),amp=audio.createGain();mod.frequency.value=.13;amp.gain.value=75;mod.connect(amp);amp.connect(waves.frequency);mod.start()
 tone=audio.createGain();tone.connect(master);for(let f of [130.81,196,261.8]){let o=audio.createOscillator();o.frequency.value=f;o.connect(tone);o.start()}}
 audio.resume();soundOn=!soundOn;tune();chime(659);q("#sound").textContent=soundOn?'♫　有声':'♫　静音'}catch{toast2('当前浏览器无法使用声音')}}
function tune(){if(!audio)return;const t=audio.currentTime;waves.frequency.setTargetAtTime([360,710,120][view],t,.5);tone.gain.setTargetAtTime([.036,.019,.054][view],t,.5);master.gain.setTargetAtTime(soundOn&&!document.hidden?.23:0,t,.18)}
function chime(f){if(!soundOn)return;let t=audio.currentTime;for(let ratio of [1,1.5]){let o=audio.createOscillator(),v=audio.createGain();o.frequency.value=f*ratio;v.gain.setValueAtTime(.001,t);v.gain.exponentialRampToValueAtTime(.17/ratio,t+.04);v.gain.exponentialRampToValueAtTime(.0001,t+1.6);o.connect(v);v.connect(master);o.start();o.stop(t+1.7)}}
document.addEventListener('visibilitychange',()=>{tune();dirty=true})
const cache={}
function halo(x,y,r,c,alpha=1){
 if(!cache[c]){let b=document.createElement('canvas');b.width=b.height=160;let a=b.getContext('2d'),l=a.createRadialGradient(80,80,0,80,80,80);l.addColorStop(0,c);l.addColorStop(.19,c+'79');l.addColorStop(.55,c+'21');l.addColorStop(1,c+'00');a.fillStyle=l;a.fillRect(0,0,160,160);cache[c]=b}
 g.globalAlpha=clamp(alpha);g.drawImage(cache[c],x-r,y-r,r*2,r*2);g.globalAlpha=1
}
function line(x,y,rx,ry,c,width=1,s=0,e=TAU){g.beginPath();g.ellipse(x,y,rx,ry,0,s,e);g.strokeStyle=c;g.lineWidth=width;g.stroke()}
function dot(x,y,r,c){g.beginPath();g.arc(x,y,r,0,TAU);g.fillStyle=c;g.fill()}
function horizon(){return mix(mix(Math.min(foot-18,H*.72),topY+(foot-topY)*.203,depth)+solar*H*.94,H*1.22,lift)-(echo&&!echo.sky?focusLight*Math.max(0,Math.min(foot-18,H*.72)-H*.572):0)}
function shore(t){
 let y=horizon(),sw=night.width,sh=night.height*.837,dh=Math.max(H*.73,y)*1.03,dw=Math.max(W+26,dh*1.34),dx=clamp(W*.64-dw*.66+(view===0?px*.11:0),W-dw+3,-3)
 if(!sw)return
 g.drawImage(night,0,0,sw,sh,dx,y-dh,dw,dh+1)
 if(view===0){g.fillStyle='rgba(1,10,26,'+(.23+focusLight*.45)+')';g.fillRect(0,0,W,Math.min(y,H))}
 if(y>=H)return
 let len=H-y,h=night.height-sh
 for(let j=0;j<len;j+=6){
  let v=j/len,z=Math.pow(v,.79),a=Math.sin(j*.39+t*1.46)+.58*Math.sin(j*.68-t*.93)
  g.drawImage(night,0,sh+h*z,sw,Math.max(.4,h*(Math.pow((j+6)/len,.79)-z)),dx+a*(.4+v*1.85),y+j,dw,6.7)
 }
 g.fillStyle='rgba(2,14,37,'+(.12+.40*depth+focusLight*.48)+')';g.fillRect(0,y,W,len)
 if(depth>.01)for(let [u,v,f,b] of ripple){let k=.5+.5*Math.sin(t*1.55+f);g.fillStyle='rgba(255,218,155,'+depth*k*.32+')';g.fillRect(u*W+6*Math.cos(t+f),y+len*v,2+v*b*19,.6+v*.7)}
}
function backdrop(t){
 g.fillStyle='#030918';g.fillRect(0,0,W,H)
 if(solar<1)shore(t)
 if(solar>0){g.globalAlpha=solar;g.fillStyle='#040818';g.fillRect(0,0,W,H);if(night.width){g.globalAlpha=.24*solar;g.drawImage(night,0,0,night.width,night.height*.61,0,0,W,H)}g.globalAlpha=1;halo(.27*W,.45*H,Math.max(W*.61,H*.49),'#4655a5',.55*solar);halo(.8*W,.59*H,W*.42,'#6e387b',.32*solar)}
 if(depth<1&&solar<1)milky()
 let n=solar>.05?dust.length:58
 for(let i=0;i<n;i++){let [u,v,s,r]=dust[i],x=u*W+px*.04,y=v*(solar>.05?H:horizon()*.78);g.fillStyle='rgba(216,232,255,'+(.27+.24*Math.cos(t+r))*(i<58?1:solar)+')';g.fillRect(x,y,.6+s*1.35,.6+s*1.35)}
}
const SKY_U=[.31,.09,.91,.47,.72,.06,.67,.83,.30,.21,.92,.53],
      SKY_V=[.38,.15,.42,.92,.15,.72,.60,.85,.01,.93,.01,.21]
// 手摆的 12 个位置用完之后，接着用手感相近的低差异序列铺满整片天，
// 并和已有位置互斥松弛 —— 否则第 13 颗起会叠在已有星星上。
// 间距按当前天区比例和星数自适应：星越多越紧，但不小于能点中的程度。
let slotCache=null,slotN=-1
function skyLayout(n){
 if(slotCache&&slotN===n)return slotCache
 const out=SKY_U.map((u,j)=>[u,SKY_V[j]])
 if(!(W>2&&H>2)){slotCache=out;slotN=n;return out}
 const b=limits(),inset=.096
 const sx=Math.max(1,b.w*(1-2*inset)),sy=Math.max(1,b.h*(1-2*inset))
 const asp=clamp(sy/sx,.25,1.8)
 const need=Math.max(n,SKY_U.length)
 // 间距要按天区比例算：宽而扁的桌面天区和竖长的手机天区，能塞下的星数差很多。
 // 0.95 是安全系数 —— 贴着理论最密堆叠会没有余量，松弛反而塌成一团。
 const g=clamp(.95*Math.sqrt(asp/need),.05,.21)
 for(let i=SKY_U.length;i<need;i++){
  const k=i-SKY_U.length
  let u=(0.5+k*0.7548776662466927)%1, v=(0.5+k*0.5698402909980532)%1
  for(let it=0;it<90;it++){
   let moved=0
   for(const q of out){
    const dx=u-q[0],dy=(v-q[1])*asp,d=Math.hypot(dx,dy)
    if(d<g&&d>1e-6){const p=(g-d)/d*.55;u+=dx*p;v+=dy*p/asp;moved++}
   }
   if(!moved)break
  }
  out.push([clamp(u,.04,.96),clamp(v,.05,.95)])
 }
 slotCache=out;slotN=n
 return out
}
function skySlot(i,n){
 const list=skyLayout(n)
 return list[i]||list[list.length-1]||[.5,.5]
}
function skyPoint(s,i){
 const b=limits(),cx=b.left+b.w/2,cy=b.upper+b.h/2
 const slot=skySlot(i,pub.length)
 const u=s.point?.[0]??slot[0]
 const v=s.point?.[1]??slot[1]
 const z=skyScale(),inset=.096*(1-lift)
 return [cx+(u-.5)*b.w*(1-2*inset)*z+px,cy+(v-.5)*b.h*(1-2*inset)*z+py]
}
function polygon(p,c){g.fillStyle=c;g.beginPath();for(let i=0;i<p.length;i+=2)g.lineTo(p[i],p[i+1]);g.closePath();g.fill()}
function boat(x,y,w,a,t,fold=1){
 g.save();g.translate(x,y);g.scale(w/200,w/200)
 for(let k=0;k<3;k++){let u=(t*.3+k/3)%1;line(0,4,65+u*93,6+u*12,'rgba(255,220,161,'+(.48-.48*u)+')',1.5)}
 halo(0,-30,143,'#ffbd50',.38)
 for(let j=0;j<15;j++){let u=j/15;g.fillStyle='rgba(255,207,119,'+(.34*(1-u))+')';g.fillRect(-43+u*29+Math.sin(t*2+j)*10,9+j*4,86-u*60,2.4)}
 g.rotate(a);g.translate(0,-3);g.scale(1,.12+.88*fold)
 polygon([-102,-46,0,-30,102,-46,52,0,-52,0],'#be713d')
 polygon([-61,-19,0,-92,60,-17,0,-5],'#fff5ce')
 polygon([0,-92,60,-17,0,-5],'#e9a759')
 polygon([-102,-46,53,0,-52,0],'#ffdda1')
 polygon([102,-46,52,0,-43,0],'#fff0bd')
 polygon([102,-46,53,0,36,0],'#ffcf79')
 halo(0,-31,50,'#fff3ae',.9);dot(0,-32,5,'#fffbe7')
 g.restore()
}
// 湖面最多同时漂 6 只纸船；超出的收进「寄出的信」里翻看，避免挤成一团。
const boatSlots=[[.26,.34,.72],[.76,.50,.8],[.47,.80,1],[.13,.62,.64],[.62,.27,.66],[.88,.74,.58]]
function boats(t){
 let shoreY=horizon(),h=foot-shoreY,w=Math.min(W*.26,155,h*.50)
 for(let i=0;i<Math.min(letters.length,6);i++){
 let [su,sv,sr]=boatSlots[i]
 let x=W*su+Math.sin(t*.32+i)*W*.021,y=shoreY+h*sv+3*Math.sin(t*1.2+i),r=w*sr
 if(trip?.i===i){let u=ease(clamp((clock()-trip.start)/.58));x=mix(x,W/2,u);y=mix(y,shoreY+h*.6,u);r*=1+u*.7}
 boat(x,y,r,.045*Math.sin(t*1.2+i),t+i)
 hit.push({x,y:y-r*.17,r:Math.max(32,r*.54),i})
 }
 if(!letters.length){g.fillStyle='#ffdfb8';g.font='16px serif';g.textAlign='center';g.fillText('湖面上还没有漂来的信。',W/2,mid)}
}
// A tilted orbital plane projected with distance-dependent scale.
function launch(){if(!motion){toast2('纸船已投进湖里');return}fx={type:'boat',start:clock()};chime(440);toast2('纸船已投进湖里 · 等一位同学捡起')}
function effect(s,post){fx={type:view===2?'planet':'star',i:shown.indexOf(s),start:clock(),post};chime(523);moveUntil=clock()+2}
function effects(t){
 if(!fx)return;let u=clamp((clock()-fx.start)/(fx.type==='boat'?2.65:1.65))
 if(u>=1||!motion){fx=null;return}
 let f=ease(u)
 if(fx.type==='boat'){let y=mix(foot, horizon()+6,f),x=W*(.5+.13*Math.sin(f*PI));if(u<.24){g.save();g.translate(x,y-20);g.rotate(u*.85);g.fillStyle='#ffedcb';g.fillRect(-59,-85,118,85*(1-u/.24));g.restore()}boat(x,y,Math.min(145,W*.34)*(1-f*.85),-.09,t,clamp(u*4));return}
 let dest=hit.find(o=>o.i===fx.i);if(!dest&&fx.type==="star"){let [x,y]=skyPoint(pub[fx.i],fx.i);dest={x,y}}if(!dest)return
 let {x,y}=dest
 const a=W*.5,b=foot+12
 for(let j=0;j<24;j++){let k=clamp(u*1.85-j*.021),l=1-k
 let xx=l*l*a+2*k*l*(x+72+Math.sin(j)*36)+k*k*x,yy=l*l*b+2*k*l*(y-95)+k*k*y
 halo(xx,yy,8,'#ffdb99',1-u);dot(xx,yy,1.4,'#fff4c0')}
 if(fx.type==="star"&&fx.post&&u<.56){let k=clamp(u*1.85),l=1-k;star(l*l*a+2*k*l*(x+72)+k*k*x,l*l*b+2*k*l*(y-95)+k*k*y,10,pub[fx.i].col,1)}
 if(u>.55)line(x,y,(u-.55)*165,(u-.55)*165,'rgba(255,222,148,'+(1-u)*2+')')
}
function frame(ms){
 requestAnimationFrame(frame)
 if(film)return
 if(document.hidden||dlg.open){dirty=true;return}
 const now=ms/1000
 if(animLift)stepSky(now)
 if(view===0&&zoom===1&&!animLift&&!touches.size&&(px||py)){px*=.8;py*=.8;if(Math.abs(px)+Math.abs(py)<.25)px=py=0;dirty=true}
 updateEcho(now)
 const active=echo||animLift||transit||trip||fx||now<moveUntil
 if(!dirty&&!active&&(!motion||ms-last<(slowFrame?39:31)))return
 if(last&&ms-last<120){loadAvg=.93*loadAvg+.07*(ms-last);if(loadAvg>48)slowFrame=true;else if(loadAvg<35)slowFrame=false}
 if(!dirty&&active&&ms-last<14)return
 dirty=false;last=ms
 if(motion)time=now
 if(transit){let f=ease(clamp((now-transit.start)/1.18));depth=mix(transit.depth,transit.to,f);solar=mix(transit.solar,transit.up,f);if(f>=1)transit=null}
 hit=[];if(view===2){paintLake(time);return}backdrop(time);drawWeather(time)
 if(!transit||now-transit.start>.84){
 if(view===0)heavens(time);else if(view===1)boats(time);
 }
 effects(time)
 if(trip&&now-trip.start>.6){trip=null;readMail()}
}
const touches=new Map();let first=null,drag=false,span=0
function distance(){const [a,b]=touches.values();return Math.hypot(a.x-b.x,a.y-b.y)}
function magnify(v,x=W/2,y=H/2){
 if(view===2)zoom=clamp(zoom*v,.73,1.68)
 if(view===0){
   if(transit)return
   const next=clamp((animLift?.button?zoom:target)*v,1,2.65)
   if(next===target&&!animLift?.button)return
   target=next
   animLift={x,y,tick:animLift?.tick??clock()-.016}
 }
 dirty=true
}
canvas.onpointerdown=e=>{if(film)return;if(echo)endEcho();canvas.setPointerCapture(e.pointerId);let p={x:e.clientX,y:e.clientY};touches.set(e.pointerId,p);if(touches.size===1){first=p;drag=false;span=0}else{drag=true;span=distance()}}
canvas.onpointermove=e=>{
 const p=touches.get(e.pointerId),x=e.clientX,y=e.clientY
 if(!p){mouse={x,y};dirty=true;canvas.style.cursor=view===2?(bookHit(x,y)?'pointer':'default'):hit.some(h=>Math.hypot(h.x-x,h.y-y)<h.r)?'pointer':'grab';return}
 touches.set(e.pointerId,{x,y});moveUntil=clock()+.2
 if(touches.size>1){let r=distance();if(span&&view===0)magnify(r/span,...[0,1].map(i=>[...touches.values()].reduce((tot,p)=>tot+(i?p.y:p.x),0)/touches.size));span=r;return}
 if(Math.hypot(x-first.x,y-first.y)>6)drag=true
 if(!drag)return
 
 if(view===0){
 const b=limits(),k=exploring?1:.48
 px+=(x-p.x)*k*(exploring?1:Math.max(.12,1-Math.abs(px)/(b.w*.087)))
 py+=(y-p.y)*k*(exploring?1:Math.max(.12,1-Math.abs(py)/(b.h*.083)))
 clampPan()
 }
}
canvas.onpointercancel=e=>{touches.delete(e.pointerId);drag=true}
canvas.onpointerup=e=>{if(film)return;
 touches.delete(e.pointerId)
 if(view===2){
  if(!first||span||touches.size)return
  let dx=e.clientX-first.x,dy=e.clientY-first.y
  if(drag){if(Math.abs(dx)>48&&Math.abs(dx)>Math.abs(dy))shiftMonth(dx<0?1:-1)}
  else tapDesk(e.clientX,e.clientY)
  return
 }
 if(drag){lastTap=null;if(view===0&&!exploring&&first&&touches.size===0&&span===0&&first.y-e.clientY>Math.max(80,H*.15))setSky(true);return}
 if(trip||transit||animLift?.button)return
 const d=h=>Math.hypot(h.x-e.clientX,h.y-e.clientY),h=hit.filter(k=>d(k)<k.r).sort((a,b)=>d(a)-d(b))[0];if(!h){
 if(view===0){
 let now=clock();if(lastTap&&now-lastTap.t<.36&&Math.hypot(e.clientX-lastTap.x,e.clientY-lastTap.y)<32){
 if(zoom>1.81)setSky(true);else setSky(zoom<1.3);lastTap=null
 }else lastTap={t:now,x:e.clientX,y:e.clientY}
 }return}
 lastTap=null
 chime(392+44*h.i)
 if(view===1){idx=h.i;if(motion)trip={start:clock(),i:idx};else readMail()}
 else {if(!view&&motion){flash={...h,start:clock()};moveUntil=clock()+.3;setTimeout(()=>{if(!view&&!dlg.open)readStar(h.i)},245)}else readStar(h.i)}
}
canvas.onwheel=e=>{if(film)return;e.preventDefault();if(echo)endEcho();if(view===0)magnify(Math.exp((view===0?1:-1)*clamp(e.deltaY*(e.deltaMode===1?32:e.deltaMode===2?240:1),-260,260)*.001),e.clientX,e.clientY)};canvas.ondblclick=()=>{if(view===2)resetCam()};addEventListener("keydown",e=>{if(e.key==="Escape"&&view===0&&target>1&&!dlg.open)setSky(false)})
night.onload=()=>dirty=true;dlg.onclose=()=>{dirty=true;measure();if(!view&&afterRead&&!tips.write&&tips.read){tips.write=1;save();toast2("点「写下心事」，留一颗自己的星")}afterRead=false}
const weatherNames=['流金极光','弦月清辉','蓝调星雨','紫藤星云','赤霞流火','青岚星尘']
const weatherColors=['#ffce78','#c0e3ff','#589bff','#ba8dff','#ff7859','#70e6d3']
const weatherClock=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'})
let weatherData=null,weatherError=false,weatherRequest=0,weatherPreview=null
let previousSky=null,currentSky=null,skyChanged=0
function weatherSummary(data){
 const counts=weatherNames.map(()=>0)
 for(const row of data.moodCounts||[]){
  if(!Object.hasOwn(domTone,row.label)||!Number.isSafeInteger(row.count)||row.count<1)continue
  counts[domTone[row.label]]+=row.count
 }
 const known=counts.reduce((a,b)=>a+b,0)
 const winner=known?counts.indexOf(Math.max(...counts)):null
 return {counts,known,winner,total:data.total,date:data.date}
}
function applyWeather(){
 const next=weatherPreview??weatherData?.winner??null
 if(next!==currentSky){
  previousSky=currentSky;currentSky=next;skyChanged=clock();dirty=true
 }
 const el=q('#weatherEntry')
 if(el)el.textContent=innerWidth<370?(weatherPreview===null?'天象 ›':'预览 ›'):(weatherPreview!==null?'预览 · ': '今日东大 · ')+(next===null?'星夜':weatherNames[next])+' ›'
}
async function refreshWeather(){
 const seq=++weatherRequest,date=weatherClock.format(new Date())
 if(weatherData?.date!==date){weatherData=null;applyWeather()}
 try{
  const {data}=await api('/api/stats/daily?date='+date,{timeout:8000})
  if(seq!==weatherRequest||date!==weatherClock.format(new Date()))return
  if(data.date!==date||!Number.isSafeInteger(data.total))throw Error()
  weatherData=weatherSummary(data);weatherError=false
 }catch{if(seq!==weatherRequest)return;weatherError=true}
 applyWeather()
 if(dlg.open&&q('#weatherPanel'))showWeather()
}
function previewWeather(i){
 weatherPreview=i;applyWeather();dlg.close()
}
function showWeather(){
 const d=weatherData, n=d?.known||0
 let arc=0
 const stops=n?d.counts.map((v,i)=>weatherColors[i]+' '+arc+'% '+(arc+=v*100/n)+'%').join(','):''
 const ring=n?'conic-gradient('+stops+')':'#ffffff18'
 const note=!d?(weatherError?'暂时无法获取今日统计':'正在读取今日星空'):!d.total?'今天还没有公开心事':!n?'暂无细分情绪':weatherNames[d.winner]
 modal('今日东大 · 情绪天象','<section id="weatherPanel"><small>'+weatherClock.format(new Date())+'　北京时间</small>'+
 '<div style="display:flex;align-items:center;gap:18px;margin:20px 0"><div style="flex:none;width:86px;height:86px;border-radius:50%;background:'+ring+';mask:radial-gradient(transparent 55%,black 57%);-webkit-mask:radial-gradient(transparent 55%,black 57%)"></div><div class="gold">'+note+'<br><small>'+(d?'公开心事 '+d.total+' 条 · 已分类 '+n+' 条':'')+'</small></div></div>'+
 (weatherError?'<button class="outline" onclick="refreshWeather()">刷新失败 · 重试</button>':'')+
 '<small>点击天象预览，比例按已分类心事计算</small><div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:12px 0">'+
 weatherNames.map((name,i)=>'<button class="outline" style="padding:10px 0;font-size:13px;color:'+weatherColors[i]+'" onclick="previewWeather('+i+')">'+name+' · '+names[i]+'<br>'+(n?(100*d.counts[i]/n).toFixed(1)+'%':'—')+'</button>').join('')+
 '</div><button class="row gold" onclick="previewWeather(null)">跟随今日天象'+(weatherPreview===null?'　✓':'')+'</button><small>仅统计当天创建且已公开的心事，手记和信件不参与。</small></section>')
}
function drawWeather(t){
 if(view!==0||depth>.99)return
 const p=motion?clamp((clock()-skyChanged)/(weatherPreview!==null?1.3:previousSky===null?2:12)):1
 if(previousSky!==null&&p<1)paintWeather(previousSky,t,1-p)
 if(currentSky!==null&&p>0)paintWeather(currentSky,t,p)
}
// Render only above the roof. Blend light into the existing stars without tinting the lake.
const skyTextures=new Map()
function skyTexture(k){
 if(skyTextures.has(k))return skyTextures.get(k)
 const c=document.createElement('canvas'),d=c.getContext('2d')
 const w=c.width=640,h=c.height=420
 let seed=292+k
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const grid=Float32Array.from({length:65536},()=>random()-.5)
 const smooth=x=>x*x*(3-2*x)
 function noise(x,y){
  const i=Math.floor(x),j=Math.floor(y),u=smooth(x-i),v=smooth(y-j)
  const a=(i+j*256)&65535
  return mix(mix(grid[a],grid[(a+1)&65535],u),mix(grid[(a+256)&65535],grid[(a+257)&65535],u),v)
 }
 const bell=x=>Math.exp(-x*x)
 const colors=[[255,186,76],[128,181,255],[69,147,255],[177,96,246],[255,87,58],[55,215,182]]
 const rgb=colors[k],img=d.createImageData(w,h),pixels=img.data
 for(let i=0;i<w;i++){
  const x=i/w
  const ribbon=.58-.16*x+.078*Math.sin(6.7*x-.68)+.022*Math.sin(12*x+.4)
  const rays=.81+.32*noise(x*46,7)+.36*noise(x*207,3)
  for(let j=68;j<h;j++){
   const y=j/h
   const a=noise(x*4,y*5),b=noise(x*11+a,y*13),f=noise(x*32+b,y*39)
   const m=a+.54*b+.26*f+.15*noise(x*94,y*107)+.08*noise(x*210,y*270)
   let light=0,core=0
   if(k===0){
    const v=y-ribbon-.012*a
    const fall=bell((x-.52)/.39)
    light=fall*rays*(.44*bell(v/(v<0?.112:.022))+.22*bell((v+.04+.023*Math.cos(x*11))/.024))
    core=.27*fall*bell(v/.009)
   }else if(k===1){
    light=.18*bell((y-.5+.15*x+.09*m)/.052)*bell((x-.67)/.46)
   }else if(k===2){
    light=.28*bell((y-.78+.53*x+.08*m)/.11)*bell((x-.6)/.37)*(.8+m)
   }else if(k===3){
    const u=(x-.38)*1.5,v=y-.56+.28*(x-.38)
    const r=v+.105*Math.sin(u*5+.42)+.17*m
    light=(bell(r/.122)*(.36+.49*m)+.16*bell((r-.135)/.044))*bell(u/.52)
    core=.18*bell((r+.02)/.019)*bell(u/.34)
   }else if(k===4){
    const v=y-.69+.14*Math.sin(x*4.8+.5)+.08*m
    light=bell((x-.58)/.53)*(.4*bell(v/.07)+.18*bell((v+.09)/.035))*(.9+m)
    core=.24*bell(v/.014)*bell((x-.37)/.26)
   }else{
    const v=y-.49-.10*Math.sin(6*x-1.5)+.055*m
    light=(.32*bell(v/.065)+.24*bell((v-.09-.06*Math.cos(6*x))/.037))*bell((x-.64)/.43)*(.98+m)
    core=.15*bell((v+.012)/.012)
   }
   const fade=smooth(clamp((y-.19)/.18))*smooth(clamp((.98-y)/.21))
   const p=(j*w+i)*4
   for(let n=0;n<3;n++)pixels[p+n]=(rgb[n]*light+core*(n===0?255:n===1?224:184))*fade
   pixels[p+3]=255
  }
 }
 d.putImageData(img,0,0)
 d.globalCompositeOperation='screen'
 for(let i=0;i<950;i++){
  const x=random(),y=.54+(random()+random()-1)*.33
  const r=.45+random()**8*1.65
  d.globalAlpha=random()*.69;d.fillStyle=i%3?'#e6edff':weatherColors[k]
  d.fillRect(x*w,y*h,r,r)
 }
 if(skyTextures.size>=2)skyTextures.delete(skyTextures.keys().next().value)
 skyTextures.set(k,c)
 return c
}
function paintWeather(k,t,alpha){
 const h=Math.min(H*.84,horizon()*.78),w=W,weight=alpha*(1-depth)*(1-focusLight*.8)
 if(h<1||weight<=0)return
 g.save();g.beginPath();g.rect(0,0,w,h);g.clip()
 g.globalCompositeOperation='screen'
 g.globalAlpha=weight
 g.drawImage(skyTexture(k),w*(-.05+.035*Math.sin(t*.08)),0,w*1.1,h)
 function glow(x,y,r,color){
  const a=g.createRadialGradient(x,y,0,x,y,r)
  a.addColorStop(0,color);a.addColorStop(.26,color.slice(0,7)+'35');a.addColorStop(1,color.slice(0,7)+'00')
  g.fillStyle=a;g.fillRect(x-r,y-r,2*r,2*r)
 }
 if(k===1){
  const r=Math.min(w,h)*.038,x=w*.72,y=h*.47
  glow(x,y,r*5,'#badeff96')
  g.save();g.translate(x,y);g.rotate(.45)
  g.strokeStyle='#cbe5ff30';g.lineWidth=.7;g.beginPath();g.arc(0,0,r*2.95,0,Math.PI*2);g.stroke()
  g.fillStyle='#eef6ff';g.beginPath();g.arc(0,0,r,-Math.PI/2,Math.PI/2)
  g.bezierCurveTo(.22*r,.53*r,.22*r,-.53*r,0,-r);g.fill();g.restore()
 }
 if(k===2||k===4){
  for(let i=0;i<(k===2?5:1);i++){
   const u=(t/(k===2?4:8)+i*.212+.19)%1
   if(u>.55)continue
   const p=u/.55,x=w*(.91-(i*.243% .58)-.38*p),y=h*(.33+(i*.117% .24)+.27*p)
   const dx=Math.min(116,w*(i%2?.14:.29)),dy=-dx*.51
   const trail=g.createLinearGradient(x,y,x+dx,y+dy)
   trail.addColorStop(0,'#ffffff');trail.addColorStop(.22,k===2?'#98d6ff':'#ffb780');trail.addColorStop(1,'#ffffff00')
   g.globalAlpha=weight*Math.sin(p*Math.PI)*.94
   glow(x,y,7,k===2?'#a1dcffad':'#ffae7ecf')
   g.strokeStyle=trail;g.lineWidth=i%2?.8:1.35;g.beginPath();g.moveTo(x,y);g.lineTo(x+dx,y+dy);g.stroke()
  }
 }
 for(let i=0;i<7;i++){
  const x=w*(.12+((i*3+k)*.137% .76)),y=h*(.39+((i+3*k)*.161% .29))
  const r=1.6+1.15*Math.sin(t*.8+i*5)
  g.globalAlpha=weight*r*.28;g.fillStyle=weatherColors[k]
  g.fillRect(x-r,y,2*r,.7);g.fillRect(x,y-r,.7,2*r)
 }
 g.restore()
}
addEventListener('resize',applyWeather)
setInterval(()=>{if(!document.hidden)refreshWeather()},300000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshWeather()})
function scheduleSkyDay(){
 const now=Date.now()
 setTimeout(()=>{refreshWeather();scheduleSkyDay()},86400000-(now+28800000)%86400000+100)
}
scheduleSkyDay()

mode(0);keyboard();showIntro();requestAnimationFrame(frame)
// 页面打开就先去取一次真实的星与信；失败不挡住湖畔，提示后仍可浏览本地手记。
boot().then(()=>{refreshWeather();if(view===1)refreshMail(true).catch(()=>{})})
// 停在页面上时缓缓刷新，别人的新心事和新纸船会自己出现；有弹层或动画时不打断。
setInterval(()=>{
 if(document.hidden||dlg.open||!net.ready||echo||fx)return
 if(view===0)refreshSky(true).catch(()=>{})
 else if(view===1){refreshMail(true).catch(()=>{});refreshInbox(true).catch(()=>{})}
},60000)
