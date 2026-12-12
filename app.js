// baixa o painel cifrado, abre com a senha dele (so no celular) e mostra
const DADOS='https://api.github.com/repos/villaxx/minha-central-cel/contents/dados.json?ref=dados';
const $=id=>document.getElementById(id);
const b64=t=>Uint8Array.from(atob(t),c=>c.charCodeAt(0));
let chave=null,quando=0;

function guardado(modo,acao){return new Promise((ok,erro)=>{
  const p=indexedDB.open('central',1);p.onupgradeneeded=()=>p.result.createObjectStore('k');p.onerror=()=>erro(p.error);
  p.onsuccess=()=>{const r=acao(p.result.transaction('k',modo).objectStore('k'));r.onsuccess=()=>ok(r.result);r.onerror=()=>erro(r.error)}})}

async function baixar(){
  const r=await fetch(DADOS,{cache:'no-store',headers:{Accept:'application/vnd.github.raw+json'}});
  if(!r.ok)throw new Error(r.status===404?'O PC ainda não mandou nada.':'Não consegui baixar agora (erro '+r.status+').');
  return r.json();
}
async function derivar(senha,d){
  const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(senha),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:b64(d.sal),iterations:d.voltas},base,{name:'AES-GCM',length:256},false,['decrypt']);
}
const abrir=async(k,d)=>new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b64(d.iv)},k,b64(d.dados)));

function mostrar(pagina,d){
  const doc=new DOMParser().parseFromString(pagina,'text/html');
  const estilo=document.getElementById('estilo-painel')||document.head.appendChild(Object.assign(document.createElement('style'),{id:'estilo-painel'}));
  estilo.textContent=[...doc.querySelectorAll('style')].map(s=>s.textContent).join('\n')+'\n#painel{padding:0 12px 30px;max-width:520px;margin:auto}';
  doc.querySelectorAll('style,meta,title,script').forEach(x=>x.remove());
  $('painel').replaceChildren(...doc.body.childNodes);
  quando=d.quando;$('entrar').hidden=true;$('barra').hidden=false;idade();
}
function idade(){
  if(!quando)return;const m=Math.max(0,Math.round((Date.now()/1000-quando)/60));
  $('idade').textContent=m<1?'atualizado agora':m<60?`atualizado há ${m} min`:`atualizado há ${Math.floor(m/60)} h ${m%60} min (PC desligado ou app fechado?)`;
}
async function atualizar(){
  if(!chave)return;
  try{const d=await baixar();mostrar(await abrir(chave,d),d)}
  catch(x){if(x.name==='OperationError'){pedir('A senha mudou. Digite a nova.')}else{$('idade').textContent=x.message||'sem internet'}}
}
function pedir(recado){chave=null;$('painel').replaceChildren();$('barra').hidden=true;$('entrar').hidden=false;$('recado').textContent=recado||''}

$('entrar').onsubmit=async ev=>{
  ev.preventDefault();$('recado').textContent='abrindo...';
  try{const d=await baixar(),k=await derivar($('senha').value,d),pagina=await abrir(k,d);
    chave=k;$('senha').value='';mostrar(pagina,d);
    if($('lembrar').checked)await guardado('readwrite',s=>s.put(k,'chave'));
  }catch(x){$('recado').textContent=x.name==='OperationError'?'Senha errada.':x.message}
};
$('atualizar').onclick=ev=>{ev.preventDefault();atualizar()};
$('sair').onclick=async ev=>{ev.preventDefault();await guardado('readwrite',s=>s.delete('chave'));pedir()};
setInterval(atualizar,120000);setInterval(idade,30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)atualizar()});
guardado('readonly',s=>s.get('chave')).then(k=>{if(k){chave=k;atualizar()}else pedir()}).catch(()=>pedir());
