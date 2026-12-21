// 湖畔拾光 · 本机密码保险箱
// 手记正文只在浏览器内加密：PBKDF2-SHA256 派生密钥，AES-256-GCM 加密后写入 localStorage。
// 密码和派生密钥都不落盘；密钥只留在当前页面内存里，刷新或手动上锁后需要重新输入密码。
const VAULT_STORAGE_KEY='seu.aurora.vault.v1',VAULT_VERSION=1,VAULT_ITERATIONS=310000,VAULT_MIN_PASSWORD=6
const vaultEncoder=new TextEncoder(),vaultDecoder=new TextDecoder(),VAULT_AAD=vaultEncoder.encode('seu.aurora.journal.v1')
let vaultStored=null,vaultCorrupt=false,vaultCryptoKey=null,vaultKdf=null,vaultLegacy=[],vaultPendingAction=null,vaultWriteChain=Promise.resolve()

function vaultValidRecord(record){
 return Boolean(record&&record.v===VAULT_VERSION&&record.kdf==='PBKDF2-SHA256'&&Number.isInteger(record.iterations)&&record.iterations>=10000&&record.iterations<=2000000&&typeof record.salt==='string'&&typeof record.iv==='string'&&typeof record.data==='string'&&record.salt&&record.iv&&record.data)
}
try{
 const raw=localStorage.getItem(VAULT_STORAGE_KEY)
 if(raw){
  const record=JSON.parse(raw)
  if(vaultValidRecord(record))vaultStored=record
  else vaultCorrupt=true
 }
}catch{vaultCorrupt=true}

function vaultBytesToB64(bytes){
 let binary=''
 for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000))
 return btoa(binary)
}
function vaultB64ToBytes(value){
 const binary=atob(value),bytes=new Uint8Array(binary.length)
 for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i)
 return bytes
}
function vaultCryptoReady(){
 return Boolean(typeof crypto!=='undefined'&&crypto.subtle&&crypto.getRandomValues&&typeof crypto.subtle.deriveKey==='function'&&typeof crypto.subtle.encrypt==='function'&&typeof crypto.subtle.decrypt==='function')
}
async function vaultDeriveKey(password,salt,iterations){
 const material=await crypto.subtle.importKey('raw',vaultEncoder.encode(String(password)),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
async function vaultEncrypt(plaintext,key,salt,iterations){
 const iv=crypto.getRandomValues(new Uint8Array(12))
 const cipher=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:VAULT_AAD},key,vaultEncoder.encode(plaintext)))
 return{v:VAULT_VERSION,kdf:'PBKDF2-SHA256',iterations,salt:vaultBytesToB64(salt),iv:vaultBytesToB64(iv),data:vaultBytesToB64(cipher)}
}

function vaultExists(){return Boolean(vaultStored||vaultCorrupt)}
function vaultUnlocked(){return Boolean(vaultCryptoKey&&vaultKdf)}
function vaultBoot(legacyEntries){
 // 旧版把 priv 明文写在同一份存档里；只在尚未建立保险箱时暂存，设好密码后立即迁入密文。
 vaultLegacy=!vaultExists()&&Array.isArray(legacyEntries)?legacyEntries.filter(x=>x&&typeof x==='object'&&x.mine):[]
}
async function vaultSetup(password){
 if(!vaultCryptoReady())throw new Error('CRYPTO_UNAVAILABLE')
 if(vaultExists())throw new Error('VAULT_ALREADY_EXISTS')
 const salt=crypto.getRandomValues(new Uint8Array(16))
 const iterations=VAULT_ITERATIONS
 const key=await vaultDeriveKey(password,salt,iterations)
 const record=await vaultEncrypt(JSON.stringify(vaultLegacy),key,salt,iterations)
 // 先写入密文，再清掉旧的明文存档，避免中途失败把唯一一份手记弄丢。
 localStorage.setItem(VAULT_STORAGE_KEY,JSON.stringify(record))
 vaultStored=record;vaultCorrupt=false;vaultCryptoKey=key;vaultKdf={salt,iterations}
 priv.splice(0,priv.length,...vaultLegacy)
 vaultLegacy=[]
 if(typeof state!=='undefined'&&state&&Object.prototype.hasOwnProperty.call(state,'priv'))delete state.priv
 if(typeof save==='function')await save()
 return true
}
async function vaultUnlock(password){
 if(!vaultStored)return{ok:false,code:vaultCorrupt?'CORRUPT':'NO_VAULT'}
 if(!vaultCryptoReady())return{ok:false,code:'CRYPTO_UNAVAILABLE'}
 try{
  const salt=vaultB64ToBytes(vaultStored.salt),iv=vaultB64ToBytes(vaultStored.iv),data=vaultB64ToBytes(vaultStored.data)
  const key=await vaultDeriveKey(password,salt,vaultStored.iterations)
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:VAULT_AAD},key,data)
  const entries=JSON.parse(vaultDecoder.decode(plain))
  if(!Array.isArray(entries))throw new Error('VAULT_PAYLOAD_INVALID')
  vaultCryptoKey=key;vaultKdf={salt,iterations:vaultStored.iterations}
  priv.splice(0,priv.length,...entries.filter(x=>x&&typeof x==='object'&&x.mine))
  return{ok:true}
 }catch{return{ok:false,code:'WRONG_PASSWORD'}}
}
function vaultSaveCurrent(){
 if(!vaultUnlocked())return Promise.resolve()
 const snapshot=JSON.stringify(priv.filter(x=>x&&x.mine))
 const key=vaultCryptoKey,kdf=vaultKdf
 const write=async()=>{
  const record=await vaultEncrypt(snapshot,key,kdf.salt,kdf.iterations)
  localStorage.setItem(VAULT_STORAGE_KEY,JSON.stringify(record))
  vaultStored=record;vaultCorrupt=false
 }
 vaultWriteChain=vaultWriteChain.catch(()=>{}).then(write).catch(error=>{
  console.error('[vault] 加密保存失败：',error&&error.message?error.message:error)
  if(typeof toast2==='function')toast2('本机加密保存失败，请先不要关闭页面')
 })
 return vaultWriteChain
}
function vaultFlush(){return vaultWriteChain}
function vaultLock(){
 vaultCryptoKey=null;vaultKdf=null;vaultPendingAction=null
 priv.splice(0,priv.length)
}
function vaultAfterUnlock(){
 const action=vaultPendingAction
 vaultPendingAction=null
 if(typeof dlg!=='undefined'&&dlg.open)dlg.close()
 if(typeof view!=='undefined'&&view===2&&typeof choose==='function'&&typeof day!=='undefined')choose(day)
 if(typeof action==='function')action()
}
function vaultRequire(action){
 if(vaultUnlocked())return true
 vaultPrompt(action)
 return false
}

function vaultErrorMessage(message){
 const el=q('#vault-error')
 if(!el)return
 el.textContent=message||''
 el.hidden=!message
}
function vaultBusy(busy,label){
 const btn=q('#vault-submit')
 if(!btn)return
 btn.disabled=busy;btn.textContent=busy?label:(btn.dataset.label||btn.textContent)
}
function vaultShowSetup(){
 const ready=vaultCryptoReady()
 modal('给湖畔拾光上把锁','<form id="vault-form" class="vault-form"><div class="vault-mark" aria-hidden="true">✦</div><p class="vault-lead">只属于你的手记，需要密码才能打开。</p><label>设置密码<input id="vault-password" type="password" autocomplete="new-password" minlength="6" maxlength="100" placeholder="至少 6 位" required></label><label>确认密码<input id="vault-confirm" type="password" autocomplete="new-password" minlength="6" maxlength="100" placeholder="再输入一次" required></label><p id="vault-error" class="vault-error" role="alert"'+(ready?' hidden':'')+'>'+(ready?'':'当前页面无法使用本机加密，请用 HTTPS 或 localhost 打开。')+'</p><small class="vault-note">密码只在本机用于加密，不会上传。忘记密码后无法找回手记。</small><div class="actions"><button type="button" class="outline" id="vault-later">稍后再说</button><button type="submit" class="primary" id="vault-submit" data-label="启用加密"'+(ready?'':' disabled')+'>启用加密</button></div></form>')
 q('#vault-later').onclick=()=>dlg.close()
 q('#vault-password').focus()
 q('#vault-form').onsubmit=async e=>{
  e.preventDefault()
  const password=q('#vault-password').value,confirm=q('#vault-confirm').value
  if(password.length<VAULT_MIN_PASSWORD)return vaultErrorMessage('密码至少需要 6 位')
  if(password!==confirm)return vaultErrorMessage('两次输入的密码不一致')
  if(!vaultCryptoReady())return vaultErrorMessage('当前页面无法使用本机加密，请用 HTTPS 或 localhost 打开。')
  vaultErrorMessage('')
  vaultBusy(true,'正在加密…')
  try{
   await vaultSetup(password)
   q('#vault-password').value='';q('#vault-confirm').value=''
   vaultAfterUnlock()
   toast2('湖畔拾光已启用本机加密')
  }catch(error){
   vaultBusy(false)
   vaultErrorMessage('加密失败，请确认浏览器允许本机存储后再试')
  }
 }
}
function vaultShowUnlock(){
 modal('解锁湖畔拾光','<form id="vault-form" class="vault-form"><div class="vault-mark" aria-hidden="true">✦</div><p class="vault-lead">手记已在本机加密，输入密码才能查看。</p><label>输入密码<input id="vault-password" type="password" autocomplete="current-password" maxlength="100" placeholder="你的解锁密码" required></label><p id="vault-error" class="vault-error" role="alert" hidden></p><small class="vault-note">密码只在本机校验，不会上传。</small><div class="actions"><button type="button" class="outline" id="vault-later">稍后解锁</button><button type="submit" class="primary" id="vault-submit" data-label="解锁">解锁</button></div></form>')
 q('#vault-later').onclick=()=>dlg.close()
 q('#vault-password').focus()
 q('#vault-form').onsubmit=async e=>{
  e.preventDefault()
  const input=q('#vault-password'),password=input.value
  if(!password)return vaultErrorMessage('请输入密码')
  if(!vaultCryptoReady())return vaultErrorMessage('当前页面无法使用本机加密，请用 HTTPS 或 localhost 打开。')
  vaultErrorMessage('')
  vaultBusy(true,'正在解锁…')
  const result=await vaultUnlock(password)
  if(!result.ok){
   vaultBusy(false)
   input.value='';input.focus()
   vaultErrorMessage('密码不正确，请重试')
   return
  }
  input.value=''
  vaultAfterUnlock()
 }
}
function vaultPrompt(action){
 if(vaultUnlocked()){
  if(typeof action==='function')action()
  return
 }
 vaultPendingAction=typeof action==='function'?action:null
 if(vaultCorrupt){
  modal('湖畔拾光无法解锁','<div class="vault-form"><div class="vault-mark failed" aria-hidden="true">!</div><p class="vault-lead">本机的加密数据无法读取，可能已经损坏。</p><small class="vault-note">可以清除本站数据后重新开始；原有手记无法恢复。</small><div class="actions"><button type="button" class="primary" onclick="dlg.close()">我知道了</button></div></div>')
  return
 }
 if(vaultExists())vaultShowUnlock()
 else vaultShowSetup()
}
function lockJournal(){
 if(!vaultUnlocked())return
 vaultLock()
 if(typeof dlg!=='undefined'&&dlg.open)dlg.close()
 if(typeof view!=='undefined'&&view===2&&typeof choose==='function'&&typeof day!=='undefined')choose(day)
 if(typeof toast2==='function')toast2('湖畔拾光已上锁')
}
if(typeof dlg!=='undefined'&&dlg.addEventListener)dlg.addEventListener('close',()=>{if(!vaultUnlocked())vaultPendingAction=null})
