const places=['九龙湖','图书馆','桃园食堂','四牌楼','教学楼','宿舍','校园一角']
const sample=[
[0,'晚自习出来，湖面刚好有一条月亮。走着走着，今天的烦心事就轻了一点。',.62,.52],
[1,'数分最后一道题算了三页，最后发现第一行就抄错了。有没有人也在跟它死磕？',-.68,.72],
[2,'今天一个人吃饭，对面坐下一个老朋友。突然觉得东大也没有那么大。',.86,.8],
[3,'路过老楼，风把梧桐叶吹了一地。想给家里打个电话。',-.21,.34],
[4,'小组展示结束了。手还是凉的，但我把准备的内容都说完了。',.35,.86],
[5,'宿舍熄灯以后，突然好想家里的那碗面。',-.87,.35],
[1,'给明天占座的自己留句话，别忘了带充电器。',.14,.5],
[0,'沿湖跑完了第一个五公里，最后两百米全靠耳机里的歌。',.73,.19],
[4,'今天下课鼓起勇气问了个问题，才发现旁边同学也没听懂。',-.35,.87],
[5,'室友给我留了盏灯。',.12,.14],
[3,'第一次拍到夕阳穿过树影，想把这几分钟存起来。',.48,.34],
[2,'今天有点累，打到热乎的饭就好多了。',-.52,.52]]
const pub=sample.map(([p,text,v,a])=>({place:places[p],text,v,a})),priv=['第一次一个人去报到，路绕远了。','在图书馆找到一个喜欢的窗边位置。','又把之前没做完的题捡起来了。','今天早点休息。','想再去湖边走一次。'].map((text,i)=>({text,place:'示例手记 · 0'+(i+1),v:-.75+i*.36,a:[.31,.68,.42,.78,.32][i]}))
const letters=['那次考试我也有好几道题空着。后来跟同学约了每周去一次答疑，至少现在知道自己卡在哪儿了。你最近在忙哪门课？','如果你今晚也路过九龙湖，记得抬头看看。我昨天在那里看到了特别亮的一颗星。','今天给自己放了一晚上的假，突然不知道干点什么。你在学校最喜欢去哪里散步？'].map((text,i)=>({text,tag:['想听你说','分享日常','想听你说'][i]})),sent=[]
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
function toast2(t){let el=q('.note');el.textContent=t;el.style.opacity=1;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.style.opacity=0,3000)}
function modal(title,body){if(echo)endEcho();dlg.innerHTML='<div class="between"><small class="gold">东南大学　/　离线体验</small><button class="close" aria-label="关闭" onclick="dlg.close()">×</button></div><h2>'+title+'</h2>'+body;if(!dlg.open)dlg.showModal();dlg.scrollTop=0}
function options(a){return a.map(x=>'<option>'+x+'</option>').join('')}
function compose(reply=false){let mail=view===1
modal(reply?'回一封信':['寄向星海拾语','写一封漂流信','写于' + dayKey(day) + ''][view],'<form id="draft">'+(reply?'':view===2?'':'<select aria-label="选择类别">'+options(mail?['想被倾听','分享日常','送点鼓励']:['不标地点',...places])+'</select>')+'<textarea maxlength="300" required placeholder="写下此刻想说的话……"></textarea><small>'+['模拟公开 · 本机保存，未加密','模拟投递 · 不会发给真实用户','湖畔拾光 · 本机保存，未加密'][view]+'</small>'+(!mail?'<label>心情色调<select id="tone">'+options(['自动 · 识别关键词',...names])+'</select></label>':'')+(!view?'<label><input type="checkbox" id="archive" '+(state.copy===false?'':'checked')+'>同时收藏至湖畔拾光</label>':'')+'<div class="actions"><button type="button" class="outline" onclick="dlg.close()">取消</button><button class="primary">'+(reply?'确认回信':['点亮一颗星','模拟寄出','保存手记'][view])+'</button></div></form>')
if(view===2)writing()
q('#draft').onsubmit=e=>{e.preventDefault();let text=q('#draft textarea').value.trim(),tag=q('#draft select')?.value;if(!text)return q('#draft textarea').focus()
if(mail){if(reply){if(letters[idx].reply)return;letters[idx].reply=text}sent.unshift({time:Date.now(),text,tag:reply?'回信':tag});mode(1);launch();return}
let item={time:Date.now(),text,place:view===2?'我的手记':tag,v:(Math.random()-.5)*1.3,a:.28+Math.random()*.46,mine:true};if(!view&&shown.length>=95)return alert('本次体验星空已满');item.tone=q('#tone').selectedIndex-1;item.col=mood(item,0);item.responses=[]
if(!view){item.point=freePoint();state.copy=q('#archive').checked;tips.read=1;tips.write=1;if(state.copy)priv.push({...item,day:dayKey(new Date()),archived:true,responses:[]})}
if(view===2){item.day=dayKey(day);}shown.push(item);save();mode(view);if(view===2){lightAt=clock();moveUntil=lightAt+2}else effect(item,true);toast2(view===2?'已留在湖畔':'你的心事落在了这片星空里')}}
function listSky(){modal(view?'我的手记':'校园心事',(view?'':'<select id="area" aria-label="筛选地点" onchange="filterPlace=this.value;listSky()">'+options(['全部地点',...places,'不标地点'])+'</select>')+([...shown].reverse().filter(s=>!filterPlace||filterPlace==='全部地点'||filterPlace===s.place).map(s=>'<button class="row" onclick="readStar('+shown.indexOf(s)+')"><small>'+s.place+(s.archived?' · ✧ 星空存档':s.mine?' · 我写的':' · 示例')+(s.liked?'　✦ 已共鸣':'')+'</small><span>'+esc(s.text)+'</span></button>').join('')||'<p>这里还没有记录。</p>'));if(filterPlace&&q('#area'))q('#area').value=filterPlace}
function readStar(i){selected=i;let s=shown[i];if(view===2&&s.time){choose(s.day?new Date(s.day+"T12:00:00"):new Date(s.time));tint=s.col||null;}if(!view){tips.read=1;afterRead=true;save()}modal(s.time?s.place+' · '+(s.day||new Date(s.time).toLocaleDateString()):s.place,'<small>'+(s.archived?'✧ 星空存档':s.mine?'我写的':view?'示例手记':'示例心事')+'</small><p class="copy">'+esc(s.text)+'</p>'+((s.archived||(!view&&s.mine))?'<small>收到的回应 · '+(s.responses||[]).length+'</small>'+(s.responses||[]).map(t=>'<p>'+esc(t)+'</p>').join(''):'')+'<div class="between"><button class="outline" onclick="listSky()">返回列表</button>'+(s.mine||view?'<button onclick="removeItem()">删除</button>':'<button class="primary echoBtn" onclick="resonate()">'+(s.liked?'收回同感':'✧ 我也有同感')+'</button>')+'</div>')}
function removeItem(){
 let s=shown[selected],a=!view&&priv.find(x=>x.archived&&x.time===s.time)
 modal('删除这条记录？',(a?'<label><input type="checkbox" id="keep" checked>保留湖畔拾光中的存档</label>':'')+'<div class="actions"><button onclick="dlg.close()">取消</button><button class="primary" id="yes">确认删除</button></div>')
 q('#yes').onclick=()=>{if(a&&!q('#keep').checked)priv.splice(priv.indexOf(a),1);shown.splice(selected,1);save();mode(view)}
}
function readMail(){let m=letters[idx];if(!m)return modal('信箱暂空','<p>没有更多示例信件了。</p>');modal('一封校园来信','<div class="paper"><small>示例来信　/　'+m.tag+'</small><p class="copy">'+esc(m.text)+'</p><small>来自东南大学的一位同学</small></div><div class="actions"><button onclick="skip()">不再接收这封</button><button class="outline" onclick="idx=(idx+1)%letters.length;readMail()">下一封</button><button class="primary" '+(m.reply?'disabled>已回信':'onclick="compose(true)">回信')+'</button></div>')}
function skip(){letters.splice(idx,1);idx=0;mode(1);readMail()}
function outbox(){modal('寄出的信',sent.map((m,i)=>'<div class="row"><small>'+m.tag+' · '+new Date(m.time).toLocaleTimeString()+' · 模拟寄出</small><p style="white-space:pre-wrap">'+esc(m.text)+'</p><button class="outline" onclick="sent.splice('+i+',1);outbox()">删除</button></div>').join('')||'<p>你还没有寄出过信。</p>')}
