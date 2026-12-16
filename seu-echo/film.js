// Only composited layers move during the shot. No full scene redraw per frame.
let film=null,loadAvg=32,slowFrame=false
function stopFilm(){
 if(!film)return
 const f=film;film=null
 clearTimeout(f.timeout)
 f.animations.forEach(a=>a.cancel())
 f.layer.remove();q('#lab').classList.remove('moving')
 dirty=true
}
function snapshot(y=0){
 let el=document.createElement('canvas')
 el.width=canvas.width;el.height=canvas.height-y
 el.getContext('2d').drawImage(canvas,0,y,el.width,el.height,0,0,el.width,el.height)
 el.style.cssText='position:absolute;left:0;width:100%;bottom:0;height:'+100*el.height/canvas.height+'%'
 return el
}
function beginFilm(to){
 const from=view
 if(film&&to===from)stopFilm()
 stopFilm()
 if(!motion||!canvas.animate||from<0||from===to||!(from===2||to===2)||!W)return null
 if(to===2&&(!plates[4].naturalWidth||!plates[Math.floor(((day.getMonth()+10)%12)/3)].naturalWidth))return null
 touches.clear();first=null;drag=false
 const layer=document.createElement('div')
 layer.style.cssText='position:fixed;inset:0;z-index:2;overflow:hidden;pointer-events:none;display:block!important'
 const old=snapshot()
 // Keep the previous labels for a short fade, without duplicating interactive IDs.
 const labels=[]
 for(const source of ui.querySelectorAll('.hero,.bottom')){
  if(getComputedStyle(source).visibility==='hidden')continue
  const clone=source.cloneNode(true),rect=source.getBoundingClientRect()
  for(const [j,node] of [source,...source.querySelectorAll('*')].entries()){
   const copy=j?[...clone.querySelectorAll('*')][j-1]:clone,style=getComputedStyle(node)
   for(const k of ['display','font','letter-spacing','color','background','border','border-radius','padding','margin','width','height','gap','text-align','justify-content','align-items','flex-direction','white-space','box-shadow'])copy.style.setProperty(k,style.getPropertyValue(k))
   copy.removeAttribute('id');copy.removeAttribute('onclick');copy.style.pointerEvents='none'
  }
  clone.inert=true;clone.style.position='absolute';clone.style.left=rect.left+'px';clone.style.top=rect.top+'px';clone.style.margin='0'
  labels.push(clone)
 }
 layer.append(old,...labels)
 document.body.append(layer)
 return {old,labels,from,layer,animations:[],desk:deskBox?.t}
}
function runFilm(f){
 film=f
 const into=view===2,mail=f.from===1||view===1
 const ms=into?1540:1160
 const anim=(el,keys,duration,delay=0,easing='cubic-bezier(.37,0,.18,1)')=>{
  const a=el.animate(keys,{duration,delay,easing,fill:'both'})
  f.animations.push(a);return a
 }
 q('#lab').classList.add('moving')
 hit=[]
 if(into)paintLake(time)
 else{backdrop(time);if(view===0)heavens(time);else boats(time)}
 const y=Math.round((into?deskBox.t:f.desk)*D)
 if(!Number.isFinite(y)||y<2||y>=canvas.height){stopFilm();return}
 const top=into?canvas:f.old
 const table=into?snapshot(y):document.createElement('canvas')
 if(!into){
 table.width=canvas.width;table.height=canvas.height-y
 table.getContext('2d').drawImage(f.old,0,-y)
 table.style.cssText='position:absolute;bottom:0;left:0;width:100%;height:'+100*table.height/canvas.height+'%'
 }
 // Fill the temporarily exposed strip with reflected water behind the moving desk.
 const ctx=top.getContext('2d')
 ctx.save();ctx.resetTransform()
 const water=Math.max(1,Math.floor(y*.16))
 for(let row=y,n=0;row<top.height;row+=water,n++){
  ctx.save()
  ctx.translate(0,row+(n%2?0:water))
  ctx.scale(1,n%2?1:-1)
  ctx.drawImage(top,0,y-water,top.width,water,0,0,top.width,water)
  ctx.restore()
 }
 const shade=ctx.createLinearGradient(0,y,0,top.height)
 shade.addColorStop(0,'rgba(1,8,20,0)');shade.addColorStop(1,'#060f20')
 ctx.fillStyle=shade;ctx.fillRect(0,y,top.width,top.height-y);ctx.restore()
 f.layer.prepend(table)
 if(!into)f.layer.insertBefore(table,f.old.nextSibling)
 const a=mail?'translate3d(0,4%,0) scale(1.13)':'translate3d(0,-9%,0) scale(1.23)'
 const b=mail?'translate3d(0,-3%,0) scale(1.09)':'translate3d(0,5%,0) scale(1.13)'
 const still='translate3d(0,0,0) scale(1)'
 anim(f.old,[{transform:still},{transform:into?a:b}],ms*.8)
 anim(f.old,[{opacity:1},{opacity:0}],ms*.46,ms*.15)
 anim(canvas,[{transform:into?b:a},{transform:still}],ms)
 anim(table,into?[{transform:'translateY(100%)'},{transform:'translateY(0)'}]:[{transform:'translateY(0)'},{transform:'translateY(100%)'}],ms*(into?.57:.47),into?ms*.43:0)
 for(const [j,el] of [q('.hero'),q('.bottom')].entries()){
  anim(el,[{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'translateY(0)'}],ms*.27,ms*(.58+j*.14))
 }
 for(const el of f.labels)anim(el,[{opacity:1},{opacity:0}],260)
 function finish(){if(film!==f)return;stopFilm();if(into)paintLake(time)}
 f.animations[2].onfinish=finish;f.timeout=setTimeout(finish,ms+200)
}
