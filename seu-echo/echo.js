// Independent from the publishing trail. All coordinates are in CSS pixels.
let echo=null,focusLight=0
const ramp=(a,b,t)=>ease(clamp((t-a)/(b-a)))
function endEcho(){
 echo=null;focusLight=0;document.body.classList.remove('listening');dirty=true
}
async function resonate(){
 const s=shown[selected],i=selected
 if(!s||!s.id)return
 afterRead=false;dlg.close();endEcho()
 let res
 try{res=await toggleResonate(s.id)}catch(e){fail(e);return}
 s.liked=!!res.resonated
 s.count=Number(res.resonanceCount)||0
 dirty=true
 if(!s.liked){toast2('已收回同感');return}
 if(!motion){toast2('已产生共鸣');return}
 fx=null;flash=null;mouse={};lastTap=null
 const [x,y]=skyPoint(s,i)
 if(x<15||x>W-15||y<qTop||y>H-85)setSky(false,true)
 echo={i,start:clock(),sky:lift>.1,u:0}
 document.body.classList.add('listening')
 chime(523)
}
function updateEcho(t){
 if(!echo)return
 const u=echo.u=(t-echo.start)/(echo.sky?1.46:2.16)
 if(view!==0||u>=1||!motion){endEcho();return}
 focusLight=ramp(0,.34,u)*(1-ramp(.64,1,u))
}
function companion(x,y,r,a){
 const z=Math.sqrt(zoom),d=Math.max(13*z,r*1.92)
 star(x+(x>W-45?-1:1)*d,y-d*.66,3.1*z,'#ffe0a9',a)
}
function skyEcho(x,y,u){
 const span=Math.min(87,W*.162,H*.106)
 g.save();g.globalCompositeOperation='lighter'
 for(let j=0;j<2;j++){
  const f=clamp((u-.025-j*.105)/.72)
  if(!f||f===1)continue
  const radius=span*(1-Math.pow(1-f,1.55)),a=Math.sin(f*PI)
  line(x,y,radius,radius,'rgba(255,215,160,'+a*.24+')',.6)
  g.fillStyle='#ffdaa5'
  for(let k=0;k<170;k++){
   const [v,p,b,angle]=dust[k+j*175],d=radius+(v-.5)*4
   g.globalAlpha=a*(.14+p*.76)
   const size=.45+b**5*1.2
   g.fillRect(x+d*Math.cos(angle),y+d*Math.sin(angle),size,size)
  }
 }
 g.restore()
}
function lakeEcho(x,u,t){
 const f=clamp((u-.12)/.80),a=ramp(0,.36,f)*(1-ramp(.57,1,f))
 if(!a)return
 const shore=horizon(),space=H-shore
 const y=shore+space*.372,w=Math.min(W*.315,space*.68,260),h=w*.185
 g.save();g.beginPath();g.rect(0,shore+2,W,space-2);g.clip()
 g.globalCompositeOperation='lighter'
 g.save();g.translate(x,y);g.scale(1,.42)
 halo(0,0,w,'#ee8738',.58*a);halo(0,0,w*.48,'#ffbf61',a);g.restore()
 // Broken wavefronts follow the perspective of the water.
 for(let j=0;j<3;j++){
  const b=clamp((f-j*.135)*1.22)
  if(!b||b>=1)continue
  const r=Math.pow(b,.56),amp=a*Math.sin(PI*b)
  g.beginPath()
  for(let k=0;k<=168;k++){
   const p=k*TAU/168,s=Math.sin(p)
   const xx=x+w*r*Math.cos(p),yy=y+h*r*s+.57*Math.sin(13*p+t*3)+.3*Math.sin(p*57+t)
   if(k%13===0)g.moveTo(xx,yy);else g.lineTo(xx,yy)
  }
  g.strokeStyle='#ffb454';g.globalAlpha=amp*.52;g.lineWidth=1.7;g.stroke()
  g.strokeStyle='#ffeba5';g.globalAlpha=amp;g.lineWidth=.7;g.stroke()
 }
 for(let i=0;i<525;i++){
  const [v,p,b,phase]=dust[i],z=2*v-1
  const sy=y+z*Math.abs(z)*space*.334
  const sx=x+((p-.5)*(.09+b*.96)+.045*Math.sin(phase+t*3))*w*(1-.89*Math.abs(z))
  const l=(.012+.10*b*b)*w
  g.globalAlpha=clamp(a*(1-Math.abs(z))*(.57+.42*Math.sin(t*5+phase))*(1.15-Math.abs(p-.5)))
  g.fillStyle=i%4?'#ff9e3c':'#fff4bd'
  g.fillRect(sx-l/2,sy,l,.45+b*1.14)
 }
 g.restore()
}
