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
  const vivo=atual==='Simulador'&&!!sim;
  $('sim').hidden=!vivo;$('painel').hidden=vivo;
  if(vivo){desenharSim();return}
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
    b.onclick=ev=>{ev.preventDefault();atual=x[0];avisoSim='';menu();quadro();if(atual==='Simulador'&&assina&&botoes&&botoes.ids.includes(assina.id)&&!esperando)mandar({acao:'ver'})};return b}));
  const m=document.createElement('a');m.href='https://www.worldmonitor.app';m.target='_blank';m.rel='noopener';m.textContent='Mundo ↗';n.appendChild(m);
}
function mostrar(conteudo,d){
  abas=conteudo.abas;botoes=conteudo.botoes;
  if(conteudo.sim&&(!sim||d.quando>(sim.quando||0)))sim={...conteudo.sim,quando:d.quando};
  mostrarBotoes();quando=d.quando;$('entrar').hidden=true;$('barra').hidden=false;quadro();menu();idade();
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
  $('painel').replaceChildren();$('sim').hidden=true;$('botoes').hidden=true;na_tela='';$('abas').hidden=true;$('barra').hidden=true;$('entrar').hidden=false;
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
// botoes de comprar/vender e avisos: este celular cria uma chave que assina e manda a parte publica pelo GitHub
const CHAVE_AVISOS="BKuUpAPRQixuN4HSO0srz34P3mq6DfhSZRY61KabzZ0gs-wtm9fhWWwyTLabhbpsRrvPFX0nNJ1uteXXB30ugWs";
let botoes=null,assina=null,sim=null,correio=null,esperando=null;
const cod=b=>btoa(String.fromCharCode(...new Uint8Array(b)));
function mostrarBotoes(){
  const ligado=botoes&&assina&&botoes.ids.includes(assina.id);
  $('botoes').hidden=!botoes||ligado;
  if(!ligado||correio)return;
  correio=new EventSource('https://ntfy.sh/'+botoes.topico+'-r/sse?since=2m');
  correio.onmessage=async ev=>{
    try{const m=JSON.parse(JSON.parse(ev.data).message);
      const k=await crypto.subtle.importKey('raw',b64(botoes.segredo),'AES-GCM',false,['decrypt']);
      const r=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b64(m.i)},k,b64(m.d))));
      if(sim&&r.quando<(sim.quando||0))return;
      sim={...r.sim,quando:r.quando};
      if(r.de&&r.de===esperando){esperando=null;desenharSim();recado(r.ok?(r.texto||'Atualizado com o PC.'):'Não deu: '+r.texto)}
      else desenharSim();
    }catch(e){}
  };
}
$('ligar2').onclick=async()=>{
  const botao=$('ligar2');botao.textContent='ligando...';
  let aviso=null;
  try{ // sem permissao de aviso os botoes funcionam do mesmo jeito
    if('PushManager' in window&&await Notification.requestPermission()==='granted'){
      await navigator.serviceWorker.register('sw.js');
      const reg=await navigator.serviceWorker.ready;
      aviso=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64(CHAVE_AVISOS.replace(/-/g,'+').replace(/_/g,'/'))});
    }
  }catch(e){}
  try{
    const k=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign']);
    const bruta=await crypto.subtle.exportKey('raw',k.publicKey);
    const id=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bruta))].slice(0,8).map(b=>b.toString(16).padStart(2,'0')).join('');
    assina={privada:k.privateKey,publica:cod(bruta),id};
    await guardado('readwrite',s=>s.put(assina,'assina'));
    $('falta').href='https://github.com/villaxx/minha-central-cel/issues/new?title=Ligar%20botoes&body='+encodeURIComponent('COMANDO:'+btoa(JSON.stringify({pub:assina.publica,aviso})));
    $('falta').hidden=false;botao.hidden=true;
  }catch(x){botao.textContent='Não deu neste navegador: '+x.message}
};
async function mandar(ordem){
  if(!assina||!botoes||!botoes.ids.includes(assina.id)){recado('Primeiro toque em "Ligar botões e avisos", no alto.');return}
  const id=[...crypto.getRandomValues(new Uint8Array(12))].map(b=>b.toString(16).padStart(2,'0')).join('');
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const k=await crypto.subtle.importKey('raw',b64(botoes.segredo),'AES-GCM',false,['encrypt']);
  const dados=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},k,new TextEncoder().encode(JSON.stringify({...ordem,id,quando:Math.floor(Date.now()/1000)}))));
  const junto=new Uint8Array(iv.length+dados.length);junto.set(iv);junto.set(dados,iv.length);
  const s=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},assina.privada,junto);
  esperando=id;recado('mandando para o PC...');
  try{const r=await fetch('https://ntfy.sh/'+botoes.topico,{method:'POST',body:JSON.stringify({i:cod(iv),d:cod(dados),s:cod(s)})});
    if(!r.ok)throw new Error(r.status);
  }catch(x){esperando=null;recado('Não consegui mandar ('+x.message+').');return}
  setTimeout(()=>{if(esperando===id){esperando=null;recado('O PC não respondeu. Ele está ligado? Confira a carteira antes de repetir.')}},30000);
}
const reais=v=>'R$ '+v.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
const pct=v=>(v>=0?'+':'')+v.toFixed(2).replace('.',',')+'%';
let avisoSim='';
function recado(t){avisoSim=t;const el=$('recado2');if(el)el.textContent=t}
function el(tag,classe,texto){const x=document.createElement(tag);if(classe)x.className=classe;if(texto!=null)x.textContent=texto;return x}
function ordem(o,pergunta){if(esperando){recado('Espere a resposta da ordem anterior.');return}if(confirm(pergunta))mandar(o)}
function desenharSim(){
  if(atual!=='Simulador'||!sim)return;
  const caixa=$('sim'),antes={t:$('tk')?.value||'',v:$('vl')?.value||''};
  const topo=el('div','cartao');
  topo.append(el('div','fraco','Você tem ao todo (dinheiro de mentira)'),el('div','grande',reais(sim.total)),
    el('div',sim.pct>=0?'sobe':'desce',pct(sim.pct)+' desde o início'),el('div','fraco','Livre para comprar: '+reais(sim.caixa)));
  const compra=el('div','cartao'),tk=el('input'),vl=el('input'),bt=el('button',null,'Comprar');
  tk.id='tk';tk.placeholder='Código: PETR4.SA ou AAPL';tk.autocapitalize='characters';tk.value=antes.t;
  vl.id='vl';vl.placeholder='Quanto, em reais';vl.inputMode='decimal';vl.value=antes.v;
  bt.onclick=()=>{const t=tk.value.trim().toUpperCase(),v=Number(vl.value.replace(/\./g,'').replace(',','.'));
    if(!t||!(v>0)){recado('Diga o código e o valor.');return}
    ordem({acao:'comprar',ticker:t,valor:v},'Comprar '+reais(v)+' de '+t+'?')};
  compra.append(el('div',null,'Comprar (ação brasileira termina em .SA)'),tk,vl,bt);
  const tem=sim.posicoes.map(p=>{const c=el('div','cartao'),l=el('div','linha'),b=el('div','par');
    l.append(el('b',null,p.ticker),el('span',p.pct>=0?'sobe':'desce',pct(p.pct)));
    for(const [nome,fr] of [['Vender metade',.5],['Vender tudo',1]]){const x=el('button',null,nome);
      x.onclick=()=>ordem({acao:'vender',ticker:p.ticker,fracao:fr},nome+' de '+p.ticker+'?');b.append(x)}
    c.append(l,el('div','fraco','Pagou '+reais(p.pago)+' · vale '+reais(p.vale)),b);return c});
  const hist=sim.operacoes.map(o=>{const l=el('div','cartao linha');
    l.append(el('span',null,o.quando+' · '+o.tipo+' '+o.ticker),el('span',null,reais(o.total)));return l});
  const msg=el('div',null,avisoSim);msg.id='recado2';
  caixa.replaceChildren(topo,msg,el('h3',null,'COMPRAR'),compra,el('h3',null,'O QUE VOCÊ TEM'),...(tem.length?tem:[el('p','fraco','Nada ainda.')]),el('h3',null,'HISTÓRICO'),...hist);
}
$('atualizar').onclick=ev=>{ev.preventDefault();atualizar()};
$('sair').onclick=async ev=>{ev.preventDefault();await guardado('readwrite',s=>s.delete('par'));par=null;pedir()};
// enquanto espera o PC, olha a cada minuto; depois, a cada 2 (o GitHub limita o numero de consultas)
let voltas=0;setInterval(()=>{voltas++;if(na_tela?voltas%2===0:true)atualizar()},60000);
setInterval(idade,30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)atualizar()});
guardado('readonly',s=>s.get('assina')).then(a=>{assina=a||null;return guardado('readonly',s=>s.get('par'))}).then(p=>{par=p||null;if(par){pedir();atualizar()}else pedir()}).catch(()=>pedir());
