const plates=PLATES.map(src=>{let img=new Image();img.onload=()=>{lakeCache=null;dirty=true};img.src='data:image/webp;base64,'+src;return img})
let day=new Date(),lakeCache=null,lightAt=-10,tint=null,previous=null,changed=-10,found=state.found||{},gift=null,entries=[],deskBox,albumTime=-10
const phases='雪霁 融冰 初芽 樱开 绿荫 新荷 盛夏 晚夏 初秋 金秋 深秋 初霜'.split(' ')
const stamps=['纸飞机','瞌睡猫','星光','小信封','四叶草','生日蛋糕','拍立得','校园卡','小帆船','银杏叶']
const sketches=[
 'M2 12L30 3L21 28L13 18L6 24L8 16ZM8 16L30 3L13 18',
 'M4 14L5 5L12 10Q16 9 20 10L27 5L28 17Q29 26 16 26Q2 26 4 14M8 16Q10 19 12 16M20 16Q22 19 24 16M15 20L17 20M1 19L7 20M25 20L31 19',
 'M16 2L20 12L30 14L22 20L24 30L16 24L7 29L10 19L2 12L12 12ZM24 5L27 2M27 8H31',
 'M2 7H30V26H2ZM2 7L16 18L30 7M2 26L12 15M30 26L20 15',
 'M16 16C1 1 22 -5 16 16C31 -1 37 20 16 16C31 32 9 36 16 16C-2 30 -4 8 16 16Q17 23 8 31',
 'M3 27H29M5 27V14H27V27M5 18Q9 24 13 18Q17 24 21 18Q24 23 27 18M16 14V9M16 7Q12 5 16 1Q20 5 16 7',
 'M5 2H27V30H5ZM8 5H24V21H8ZM8 18L15 10L24 18M18 9H20',
 'M2 6H30V26H2ZM6 11H13V20H6ZM17 13H26M17 17H23M17 21H25',
 'M2 22H30L25 28H7ZM16 2V22M13 6L4 19H13ZM19 9L27 19H19Z',
 'M21 30Q14 24 16 17C-6 23 0 2 13 3L16 9L18 3C34 1 37 22 16 17M16 17L8 7M16 17L24 7'
]
const pad=n=>String(n).padStart(2,'0'),dayKey=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())
function seedDay(d){let x=0;for(let c of dayKey(d))x=Math.imul(x^c.charCodeAt(),16777619);return Math.abs(Math.imul(x^(x>>>13),1597334677))}
function surprise(d){
 let m=d.getMonth()+1,n=d.getDate(),r=seedDay(d)
 if(m===11&&n===23)return 5
 if(m===9&&n<=4)return 7
 if(m===6&&n>=20&&n<=23)return 6
 if(n===1)return [1,2,0,4,8,6,8,0,7,9,3,2][m-1]
 if(r%10<4)return [0,1,2,3,8,9,4][r%7]
 return null
}
function stamp(i){return '<svg width="42" height="42" viewBox="0 0 32 32" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" fill="none"><path d="'+sketches[i]+'"/></svg>'}
function collect(){
 if(gift===null)return
 let k=dayKey(day),fresh=found[k]===undefined
 found[k]=gift;save();chime(784);albumTime=clock();moveUntil=albumTime+1;dirty=true
 toast2(stamps[gift]+(fresh?' · 已收入拾光册':' · 已收藏'))
}
function album(){
 const a=Object.keys(found).sort().reverse()
 modal('拾光册','<p>点书页上的小画收藏它，点藏品回到那一天。</p><div class="collection">'+a.map(k=>'<button onclick="jump(\''+k+'\')">'+stamp(found[k])+'<br>'+stamps[found[k]]+'<br><small>'+k+'</small></button>').join('')+'</div>'+(a.length?'':'<p>试试翻到 11 月 23 日，或任意月份的第一天。</p>'))
}
function jump(k){choose(new Date(k+'T12:00:00'));dlg.close()}
function lakeUI(){
 q('.bottom').insertAdjacentHTML('afterbegin','<div id="dates"><button aria-label="上一天" onclick="stepDay(-1)">‹</button><button id="dateBtn" onclick="calendar()"></button><button aria-label="下一天" onclick="stepDay(1)">›</button></div>')
 q('.hero').insertAdjacentHTML('beforeend','<button id="readDay" onclick="openBook()"></button>')
 choose(day)
 if(!tips.lake){tips.lake=true;save();toast2('滑动换月 · 点日期看日历 · 点小画收藏')}
}
function choose(d){
 if(lakeCache&&day.getMonth()!==d.getMonth()&&motion){previous=lakeCache;changed=clock();moveUntil=changed+.68}
 day=new Date(d);day.setHours(12,0,0,0)
 const key=dayKey(day)
 if(key===dayKey(new Date())&&surprise(day)===null){state.welcome??=key;save()}
 const locked=typeof vaultUnlocked==='function'&&!vaultUnlocked()
 entries=locked?[]:priv.filter(s=>s.mine&&(s.day||dayKey(new Date(s.time)))===key)
 tint=entries.at(-1)?.col||null;gift=found[key]??surprise(day)??(key===state.welcome?1:null)
 q('.hero small').textContent='九龙湖 · '+phases[day.getMonth()]
 q('#dateBtn').textContent=(day.getFullYear()===new Date().getFullYear()?'':day.getFullYear()+' · ')+(day.getMonth()+1)+' 月 '+day.getDate()+' 日'
 q('#readDay').textContent=locked?'解锁湖畔拾光  ›':entries.length?'查看当天手记 · '+entries.length+' 篇  ›':'翻开日记本  ›'
 dirty=true;lakeCache=null
}
function stepDay(i){let d=new Date(day);d.setDate(d.getDate()+i);choose(d)}
function shiftMonth(i){let m=day.getMonth()+i,y=day.getFullYear();choose(new Date(y,m,Math.min(day.getDate(),new Date(y,m+1,0).getDate())))}
function calendar(y=day.getFullYear(),m=day.getMonth()){
 if(typeof vaultRequire==='function'&&!vaultRequire(()=>calendar(y,m)))return
 let d=new Date(y,m,1);y=d.getFullYear();m=d.getMonth()
 let html='<div class="between"><button aria-label="上月" onclick="calendar('+y+','+(m-1)+')">‹</button><b>'+y+' 年 '+(m+1)+' 月</b><button aria-label="下月" onclick="calendar('+y+','+(m+1)+')">›</button></div><div class="month">'
 for(let c of '日一二三四五六')html+='<small>'+c+'</small>'
 html+='<span></span>'.repeat(d.getDay())
 let keys=new Set(priv.filter(s=>s.mine).map(s=>s.day||dayKey(new Date(s.time))))
 for(let n=1;n<=new Date(y,m+1,0).getDate();n++){
 let k=dayKey(new Date(y,m,n))
 html+='<button class="'+(keys.has(k)?'marked ':'')+(k===dayKey(day)?'now':'')+'" onclick="jump(\''+k+'\')">'+n+'</button>'
 }
 modal('湖畔拾光',html+'</div><small>金点标记有手记的日期</small><div class="actions"><button onclick="album()">拾光册</button><button onclick="listSky()">全部手记</button><button class="outline" onclick="choose(new Date());dlg.close()">今天</button></div>')
}
function openBook(){
 if(typeof vaultRequire==='function'&&!vaultRequire(()=>openBook()))return
 if(!entries.length)return compose()
 modal(dayKey(day),entries.slice().reverse().map(s=>'<button class="row" onclick="readStar('+priv.indexOf(s)+')"><small>'+(s.archived?'星空存档':'湖畔手记')+'</small><span>'+esc(s.text)+'</span></button>').join('')+'<button class="outline" onclick="compose()">再写一篇</button>')
}
function writing(){
 const form=q('#draft'),ta=q('textarea')
 form.insertAdjacentHTML('afterbegin','<div class="hand"><i></i><div></div></div>')
 const el=q('.hand');el.style.backgroundImage='url('+plates[4].src+')'
 ta.oninput=()=>{q(".hand i").style.width=Math.min(13,ta.value.length*.8)+"%";q('.hand div').textContent=ta.value.slice(-36)}
}
function bookHit(x,y){
 if(!deskBox)return false
 let {l,w,t,h}=deskBox,u=(x-l)/w,v=(y-t)/h
 return u>.07&&u<.91&&v>.08&&v<.9
}
function tapDesk(x,y){
 if(!bookHit(x,y))return
 let {l,w,t,h}=deskBox
 if(gift!==null&&Math.hypot(x-l-w*.7,y-t-h*.61)<Math.max(26,w*.092))collect()
 else openBook()
}
function buildLake(){
 const c=document.createElement('canvas');c.width=canvas.width;c.height=canvas.height
 const a=c.getContext('2d');a.scale(D,D)
 const m=day.getMonth(),s=(m+10)%12,img=plates[Math.floor(s/3)],desk=plates[4]
 const widePage=W/H>.85
 const h=Math.min(W*.5,foot*.34),w=Math.min(W,h*2.44),l=(W-w)/2,t=foot+15-h
 deskBox={l,w,t,h}
 a.fillStyle='#060f20';a.fillRect(0,0,W,H)
 const sy=s%3*512+5
 if(img.naturalWidth){
 const width=Math.min(1024,Math.max(813,745*W/t))
 // Preserve the building's proportions and spread the quieter shore at either side.
 if(widePage&&W>t*2.18){
 const center=Math.min(W,t*1.8),side=(W-center)/2
 a.drawImage(img,0,sy,180,502,0,0,side+1,t+1)
 a.drawImage(img,844,sy,180,502,W-side-1,0,side+1,t+1)
 a.drawImage(img,180,sy,664,502,side,0,center,t+1)
 }else a.drawImage(img,(1024-width)*.5,sy,width,502,0,0,W,t+1)
 }
 if(desk.naturalWidth){
 const dw=desk.width,dh=desk.height*.494
 if(l>0){
 // Bring the wood grain to both edges without stretching the journal.
 a.drawImage(desk,0,0,dw*.096,dh,0,t,l+w*.096+1,h)
 a.drawImage(desk,dw*.963,0,dw*.037,dh,l+w*.963-1,t,l+w*.037+1,h)
 }
 if(l>0)a.drawImage(desk,dw*.096,0,dw*.867,dh,l+w*.096,t,w*.867,h)
 else a.drawImage(desk,0,0,dw,dh,l,t,w,h)
 }
 if(tint){a.fillStyle=tint+'28';a.fillRect(0,0,W,t)}
 if(l>0){
 const edge=a.createLinearGradient(0,0,W,0)
 for(const [u,v] of [[0,.79],[l/W,.23],[.5,0],[1-l/W,.23],[1,.79]])edge.addColorStop(u,'rgba(3,10,23,'+v+')')
 a.fillStyle=edge;a.fillRect(0,t,W,h)
 }
 let shade=a.createLinearGradient(0,t+h*.68,0,t+h);shade.addColorStop(0,'#050d1b00');shade.addColorStop(1,'#060f20');a.fillStyle=shade;a.fillRect(0,t+h*.68,W,h*.33+1)
 a.save();a.translate(l,t);a.scale(w,h)
 let count=entries.reduce((v,s)=>v+s.text.length,0)
 a.strokeStyle='#52342196';a.lineWidth=.004
 for(let i=0;i<Math.min(12,Math.ceil(count/12));i++){
 let left=i<8?.18:.51,yy=.24+(i%8)*.062
 a.beginPath()
 for(let j=0;j<Math.min(74,(count-12*i)*6);j++)a.lineTo(left+j*.0034,yy-j*.0004+.012*Math.sin(j*2.39+i*4)+.009*Math.cos(j*.7))
 a.stroke()
 }
 a.restore()
 if(gift!==null){
 a.save();a.translate(l+w*.7,t+h*.61);a.rotate(-.19);let z=Math.min(w*.0026,h*.005);a.scale(z,z);a.translate(-16,-16);a.strokeStyle='#733b1d';a.lineWidth=1.6;a.lineJoin='round';a.stroke(new Path2D(sketches[gift]));a.restore()
 }
 return c
}
function paintLake(time){
 if(!lakeCache)lakeCache=buildLake()
 let {t,h}=deskBox,l=0,w=W,now=clock(),p=clamp((now-changed)/.62)
 if(previous&&p<1){g.drawImage(previous,0,0,W,H);g.globalAlpha=ease(p)}else previous=null
 g.drawImage(lakeCache,0,0,W,H);g.globalAlpha=1
 const m=day.getMonth(),season=Math.floor((m+10)%12/3),k=motion?time:1
 if(!previous){
 for(let j=0;j<34;j+=slowFrame?2:1){
 let y=t*(.802+j*.0054),x=l+w*.13
 g.drawImage(lakeCache,x*D,y*D,w*.74*D,(slowFrame?2.5:1.4)*D,x+Math.sin(k*1.55+j*.82)*1.5,y,w*.74,slowFrame?2.5:1.4)
 }}
 g.save();g.beginPath();g.rect(l,0,w,t);g.clip()
 const weather=seedDay(day)
 for(let i=0;i<[14,21,11,52][season];i++){
 let [u,v,b,r]=dust[i+weather%80],f=(v+k*(.022+.043*b))%1,x=l+(u+.05*Math.sin(k*.7+r))*w,y=t*f
 g.globalAlpha=.25+.52*b
 if(season===1){y=t*(.68+v*.32+.023*Math.sin(k+r));halo(x,y,8,'#e8ff89',.35+.3*Math.cos(k*1.8+r));dot(x,y,1,'#fffca3')}
 else if(season===3)dot(x,y,.6+b*1.55,'#f7fbff')
 else{g.beginPath();g.ellipse(x,y,1.8+b*2,.55+b*1.4,r+k,0,TAU);g.fillStyle=season?'#ffc062':'#ffd6e1';g.fill()}
 }
 if(tint===palette[2]&&season!==3){
  g.strokeStyle='#bedbff47';g.lineWidth=.8;g.beginPath()
  for(let j=0;j<50;j++){let [u,v,b]=dust[j],x=l+w*u,y=t*((v+k*(.4+.15*b))%1);g.moveTo(x,y);g.lineTo(x-1.5,y+8)}
  g.stroke()
 }
 if(tint===palette[3]||tint===palette[5]){
  const fog=g.createLinearGradient(0,t*.59,0,t*.9)
  fog.addColorStop(0,'#b5dafa00');fog.addColorStop(.52,'#bad6f444');fog.addColorStop(1,'#bedfff00');g.fillStyle=fog;g.fillRect(l,t*.59,w,t*.31)
 }
 g.restore()
 if(gift!==null){
 let x=deskBox.l+deskBox.w*.7,y=t+h*.61
 if(found[dayKey(day)]===undefined)halo(x+14,y-10,13,'#fff6bf',.72+.2*Math.sin(k*2))
 let f=now-albumTime;if(f<1&&motion)line(x,y,12+f*42,12+f*42,'rgba(255,232,157,'+(1-f)+')')
 }
 let u=(now-lightAt)/1.85
 if(u<1&&motion){let x=deskBox.l+deskBox.w*(.3+.32*u),y=t+h*.36-(h*.36+t*.16)*u-Math.sin(u*PI)*h*.5;star(x,y,8,'#ffd985',1-u);if(u>.73)line(deskBox.l+deskBox.w*.62,t*.84,(u-.73)*180,(u-.73)*33,'rgba(255,229,151,'+(1-u)*3+')')}
}
