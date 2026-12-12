// baixa o painel cifrado, abre com a chave que nasceu neste celular e mostra
const DADOS='https://api.github.com/repos/villaxx/minha-central-cel/contents/dados.json?ref=dados';
const $=id=>document.getElementById(id);
const b64=t=>Uint8Array.from(atob(t),c=>c.charCodeAt(0));
let par=null,quando=0; // par = {privada, publica (base64), id}

function guardado(modo,acao){return new Promise((ok,erro)=>{
  const p=indexedDB.open('central',1);p.onupgradeneeded=()=>p.result.createObjectStore('k');p.onerror=()=>erro(p.error);
  p.onsuccess=()=>{const r=acao(p.result.transaction('k',modo).objectStore('k'));r.onsuccess=()=>ok(r.result);r.onerror=()=>erro(r.error)}})}

async function baixar(){
  const r=await fetch(DADOS,{cache:'no-cache',headers:{Accept:'application/vnd.github.raw+json'}});
  if(r.status===404)return null;
  if(!r.ok)throw new Error('Não consegui baixar agora (erro '+r.status+').');
  return r.json();
}
async function criarPar(){
  const k=await crypto.subtle.generateKey({name:'RSA-OAEP',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},false,['decrypt']);
  const der=new Uint8Array(await crypto.subtle.exportKey('spki',k.publicKey));
  const id=[...new Uint8Array(await crypto.subtle.digest('SHA-256',der))].slice(0,8).map(b=>b.toString(16).padStart(2,'0')).join('');
  return {privada:k.privateKey,publica:btoa(String.fromCharCode(...der)),id};
}
async function abrir(p,d){
  const trancada=d.chaves&&d.chaves[p.id];if(!trancada)return null;
  const bruta=await crypto.subtle.decrypt({name:'RSA-OAEP'},p.privada,b64(trancada));
  const k=await crypto.subtle.importKey('raw',bruta,'AES-GCM',false,['decrypt']);
  const claro=await crypto.subtle.decrypt({name:'AES-GCM',iv:b64(d.iv)},k,b64(d.dados));
  // vem compactado, para gastar menos internet
  return new Response(new Blob([claro]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
}

let abas=[],atual='Resumo',na_tela='';
function quadro(){
  const par_=abas.find(x=>x[0]===atual)||abas[0];atual=par_[0];
  let f=$('painel').firstElementChild;
  if(!f||f.tagName!=='IFRAME'){f=document.createElement('iframe');f.setAttribute('sandbox','allow-same-origin allow-popups allow-popups-to-escape-sandbox');$('painel').replaceChildren(f)}
  if(na_tela===par_[1])return;
  const altura=na_tela&&f.dataset.aba===atual?f.contentWindow.scrollY:0;
  na_tela=par_[1];f.dataset.aba=atual;
  f.onload=()=>{f.contentWindow.scrollTo(0,altura)};
  f.srcdoc=atual==='Resumo'?par_[1].replace('<style>','<style>body{padding:12px!important}'):par_[1];
}
function menu(){
  const n=$('abas');n.hidden=false;
  n.replaceChildren(...abas.map(x=>{const b=document.createElement('a');b.href='#';b.textContent=x[0];if(x[0]===atual)b.className='on';
    b.onclick=ev=>{ev.preventDefault();atual=x[0];menu();quadro()};return b}));
  const m=document.createElement('a');m.href='https://www.worldmonitor.app';m.target='_blank';m.rel='noopener';m.textContent='Mundo ↗';n.appendChild(m);
}
function mostrar(lista,d){
  abas=lista;quando=d.quando;$('entrar').hidden=true;$('barra').hidden=false;quadro();menu();idade();
}
function idade(){
  if(!quando)return;const m=Math.max(0,Math.round((Date.now()/1000-quando)/60));
  $('idade').textContent=m<1?'atualizado agora':m<60?`atualizado há ${m} min`:`atualizado há ${Math.floor(m/60)} h ${m%60} min (PC desligado ou app fechado?)`;
}
async function atualizar(){
  if(!par)return;
  try{const d=await baixar(),pagina=d&&await abrir(par,d);
    if(pagina)mostrar(pagina,d);else pedir();
  }catch(x){$('idade').textContent=$('espera').textContent=x.message||'sem internet'}
}
function pedir(){
  $('painel').replaceChildren();na_tela='';$('abas').hidden=true;$('barra').hidden=true;$('entrar').hidden=false;
  $('ligar').hidden=!!par;$('depois').hidden=!par;
  if(par){const corpo='APARELHO:'+par.publica;
    $('enviar').href='https://github.com/villaxx/minha-central-cel/issues/new?title=Ligar%20meu%20celular&body='+encodeURIComponent(corpo);
    $('copiar').onclick=()=>navigator.clipboard.writeText(corpo).then(()=>{$('recado').textContent='Copiado. Cole no texto de um novo issue do repositório minha-central-cel.'});
    $('espera').textContent='Esperando o PC responder (até 2 minutos depois de enviar)...';}
}
$('ligar').onclick=async()=>{
  try{par=await criarPar();await guardado('readwrite',s=>s.put(par,'par'));pedir()}
  catch(x){$('recado').textContent='Este navegador não deixou criar a chave: '+x.message}
};
// avisos de compra e venda: o celular se inscreve e manda a inscricao ao PC pelo GitHub
const CHAVE_AVISOS="BKuUpAPRQixuN4HSO0srz34P3mq6DfhSZRY61KabzZ0gs-wtm9fhWWwyTLabhbpsRrvPFX0nNJ1uteXXB30ugWs";
if(!('PushManager' in window))$('avisos').hidden=true;
else if(localStorage.getItem('avisos'))$('avisos').textContent='avisos ✓';
$('avisos').onclick=async ev=>{
  const link=$('avisos');if(link.target==='_blank'){setTimeout(()=>{link.textContent='avisos ✓';link.removeAttribute('target');link.href='#';localStorage.setItem('avisos','1')},500);return}
  ev.preventDefault();
  try{
    if(await Notification.requestPermission()!=='granted')throw new Error('Permita as notificações e toque de novo.');
    await navigator.serviceWorker.register('sw.js');
    const reg=await navigator.serviceWorker.ready;
    const chave=Uint8Array.from(atob(CHAVE_AVISOS.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
    const inscricao=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:chave});
    link.href='https://github.com/villaxx/minha-central-cel/issues/new?title=Ligar%20avisos&body='+encodeURIComponent('AVISO:'+btoa(JSON.stringify(inscricao)));
    link.target='_blank';link.rel='noopener';link.textContent='TOQUE AQUI e aperte o botão verde';
  }catch(x){$('idade').textContent=x.message}
};
$('atualizar').onclick=ev=>{ev.preventDefault();atualizar()};
$('sair').onclick=async ev=>{ev.preventDefault();await guardado('readwrite',s=>s.delete('par'));par=null;pedir()};
// enquanto espera o PC, olha a cada minuto; depois, a cada 2 (o GitHub limita o numero de consultas)
let voltas=0;setInterval(()=>{voltas++;if(na_tela?voltas%2===0:true)atualizar()},60000);
setInterval(idade,30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)atualizar()});
guardado('readonly',s=>s.get('par')).then(p=>{par=p||null;if(par){pedir();atualizar()}else pedir()}).catch(()=>pedir());
