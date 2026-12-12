// baixa o painel cifrado, abre com a chave que nasceu neste celular e mostra
const DADOS='https://api.github.com/repos/villaxx/minha-central-cel/contents/dados.json?ref=dados';
const $=id=>document.getElementById(id);
const b64=t=>Uint8Array.from(atob(t),c=>c.charCodeAt(0));
let par=null,quando=0; // par = {privada, publica (base64), id}

function guardado(modo,acao){return new Promise((ok,erro)=>{
  const p=indexedDB.open('central',1);p.onupgradeneeded=()=>p.result.createObjectStore('k');p.onerror=()=>erro(p.error);
  p.onsuccess=()=>{const r=acao(p.result.transaction('k',modo).objectStore('k'));r.onsuccess=()=>ok(r.result);r.onerror=()=>erro(r.error)}})}

async function baixar(){
  const r=await fetch(DADOS,{cache:'no-store',headers:{Accept:'application/vnd.github.raw+json'}});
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
  return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b64(d.iv)},k,b64(d.dados)));
}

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
  if(!par)return;
  try{const d=await baixar(),pagina=d&&await abrir(par,d);
    if(pagina)mostrar(pagina,d);else pedir();
  }catch(x){$('idade').textContent=$('espera').textContent=x.message||'sem internet'}
}
function pedir(){
  $('painel').replaceChildren();$('barra').hidden=true;$('entrar').hidden=false;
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
$('atualizar').onclick=ev=>{ev.preventDefault();atualizar()};
$('sair').onclick=async ev=>{ev.preventDefault();await guardado('readwrite',s=>s.delete('par'));par=null;pedir()};
// enquanto espera o PC, olha a cada minuto; depois, a cada 2 (o GitHub limita o numero de consultas)
let voltas=0;setInterval(()=>{voltas++;if($('painel').childElementCount?voltas%2===0:true)atualizar()},60000);
setInterval(idade,30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)atualizar()});
guardado('readonly',s=>s.get('par')).then(p=>{par=p||null;if(par){pedir();atualizar()}else pedir()}).catch(()=>pedir());
