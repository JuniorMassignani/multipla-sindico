{
const S = window.Store;
const FIELDS = [['cnpj','CNPJ'],['endereco','Endereço'],['cidade','Cidade / UF'],['cep','CEP'],['tel_portaria','Telefone portaria'],['email','E-mail'],['sindico_nome','Síndico'],['sindico_contato','Contato do síndico'],['zelador_nome','Zeladoria'],['zelador_contato','Contato da zeladoria'],['administradora','Administradora'],['obs','Observações']];
const CARD = ['cnpj','endereco','cidade','cep','obs'];
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let condos = [], editing = null;

function maskCnpj(v){const d=v.replace(/\D/g,'').slice(0,14);return d.replace(/^(\d{2})(\d)/,'$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/,'$1.$2.$3').replace(/\.(\d{3})(\d)/,'.$1/$2').replace(/(\d{4})(\d)/,'$1-$2')}
function maskCep(v){const d=v.replace(/\D/g,'').slice(0,8);return d.length>5?d.slice(0,5)+'-'+d.slice(5):d}
function cnpjOk(v){
  const d=v.replace(/\D/g,'');if(d.length!==14||/^(\d)\1+$/.test(d))return false;
  const calc=n=>{let s=0,p=n-7;for(let i=0;i<n;i++){s+=+d[i]*p--;if(p<2)p=9}const r=s%11;return r<2?0:11-r};
  return calc(12)==+d[12]&&calc(13)==+d[13];
}
function ficha(c){
  const l=['*'+c.nome+'*'];
  if(!c.cnpj)l.push('CNPJ: SEM CNPJ');
  for(const[k,t]of FIELDS)if(c[k]&&k!=='obs'&&CARD.includes(k))l.push(t+': '+c[k]);
  return l.join('\n');
}

async function load(){ condos = await S.all('condominios'); render(); }

function render(){
  const q=$('#q').value.trim().toLowerCase();
  const all=[...condos].sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));
  const list=q?all.filter(c=>[c.nome,c.cnpj,c.endereco,c.cidade].join(' ').toLowerCase().includes(q)):all;
  $('#count').textContent=condos.length+(condos.length===1?' condomínio':' condomínios');
  if(!list.length){$('#list').innerHTML='<div class="empty">'+(q?'Nada encontrado para essa busca.':'Nenhum condomínio ainda. Toque em <b>+ Novo condomínio</b>.')+'</div>';return}
  $('#list').innerHTML=list.map(c=>`<article class="c" data-id="${esc(c.id)}">
<h2>${esc(c.nome)}${c.cnpj?'':'<span class="tag">SEM CNPJ</span>'}</h2>
${FIELDS.filter(([k])=>c[k]&&CARD.includes(k)).map(([k,t])=>`<div class="f"><div><b>${t}</b>${esc(c[k]).replace(/\n/g,'<br>')}</div><button class="cp" type="button" data-cp="${k}" aria-label="Copiar ${t}">Copiar</button></div>`).join('')}
<div class="act">
<button type="button" data-a="all">Copiar ficha</button>
<a class="btn wa" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(ficha(c))}">WhatsApp</a>
<button type="button" data-a="edit">Editar</button>
</div></article>`).join('');
}

async function copy(t){
  try{await navigator.clipboard.writeText(t);toast('Copiado');return}catch(e){}
  const a=document.createElement('textarea');a.value=t;a.style.position='fixed';a.style.opacity='0';document.body.append(a);a.select();
  let ok=false;try{ok=document.execCommand('copy')}catch(e){}
  a.remove();toast(ok?'Copiado':'Não foi possível copiar');
}
let tt;function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('on'),1800)}

function openForm(c){
  editing=c||null;const f=$('#frm');f.reset();$('#ferr').textContent='';
  $('#dt').textContent=c?'Editar condomínio':'Novo condomínio';
  if(c)for(const el of f.elements)if(el.name)el.value=c[el.name]||'';
  $('#del').hidden=!c;
  $('#dlg').showModal();f.nome.focus();
}
function confirmDel(c){
  $('#askt').textContent='Excluir condomínio?';
  $('#askp').textContent=c.nome+' será removido do app em todos os aparelhos.';
  const d=$('#ask');d.returnValue='';d.showModal();
  d.onclose=async()=>{if(d.returnValue==='y'){await S.remove('condominios',c.id);await load();toast('Excluído')}};
}

$('#frm').cnpj.addEventListener('input',e=>e.target.value=maskCnpj(e.target.value));
$('#frm').cep.addEventListener('input',e=>e.target.value=maskCep(e.target.value));
$('#cancel').addEventListener('click',()=>$('#dlg').close());
$('#del').addEventListener('click',()=>{const c=editing;if(!c)return;$('#dlg').close();confirmDel(c)});
$('#frm').addEventListener('submit',async e=>{
  e.preventDefault();const f=e.target,o={};
  for(const el of f.elements)if(el.name)o[el.name]=el.value.trim()||null;
  if(!o.nome){$('#ferr').textContent='Informe o nome do condomínio.';f.nome.focus();return}
  if(o.cnpj&&!cnpjOk(o.cnpj)){$('#ferr').textContent='CNPJ inválido. Confira os números.';f.cnpj.focus();return}
  await S.save('condominios',editing?{...editing,...o}:o);
  $('#dlg').close();await load();toast(navigator.onLine?'Salvo':'Salvo no aparelho. Envio quando tiver internet');
});
$('#add').addEventListener('click',()=>openForm());
$('#q').addEventListener('input',render);
$('#list').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  const c=condos.find(x=>x.id===b.closest('.c').dataset.id);if(!c)return;
  if(b.dataset.cp)copy(c[b.dataset.cp]);
  else if(b.dataset.a==='all')copy(ficha(c));
  else if(b.dataset.a==='edit')openForm(c);
});

// Status de sincronização no topo
async function showSync(){
  const s=await S.status(),el=$('#sync');
  el.classList.toggle('off',!s.online||!!s.error);
  el.textContent=!s.online?(s.pending?`Sem internet · ${s.pending} para enviar`:'Sem internet'):
    s.syncing?'Sincronizando...':s.error?'Erro ao sincronizar':s.pending?`${s.pending} para enviar`:'Tudo salvo na nuvem';
  el.title=s.error||(s.lastSync?'Última sincronização: '+new Date(s.lastSync).toLocaleString('pt-BR'):'');
}
let prevSyncing=false;
S.on(async()=>{
  await showSync();
  const s=await S.status();
  if(prevSyncing&&!s.syncing)load();
  prevSyncing=s.syncing;
});

// Login, cadastro e aprovação
let signup=false,me=null;
function setMode(s){
  signup=s;$('#lerr').textContent='';
  $('#lt').textContent=s?'Criar conta':'Entrar';
  $('#lm').textContent=s?'Depois de criar, o administrador aprova seu acesso.':'Use seu e-mail e senha.';
  $('#l2').hidden=!s;$('#lgo').textContent=s?'Criar conta':'Entrar';$('#lsw').textContent=s?'Já tenho conta':'Criar conta';
  $('#lf').pass.autocomplete=s?'new-password':'current-password';
}
$('#lsw').addEventListener('click',()=>setMode(!signup));
function screen(n){for(const id of ['login','wait','app'])$('#'+id).hidden=id!==n;$('#who').hidden=n!=='app';$('#nav').hidden=n!=='app'}

async function checkMe(session){
  const cached=JSON.parse(localStorage.getItem('ms.me')||'null');
  if(!navigator.onLine&&cached&&cached.id===session.user.id)return cached;
  const{data,error}=await S.sb.from('equipe').select('aprovado,admin').eq('user_id',session.user.id).maybeSingle();
  if(error)return cached&&cached.id===session.user.id?cached:{id:session.user.id,aprovado:false};
  const r={id:session.user.id,aprovado:!!(data&&data.aprovado),admin:!!(data&&data.admin)};
  localStorage.setItem('ms.me',JSON.stringify(r));return r;
}
async function showApp(session){
  if(!session){screen('login');return}
  me=await checkMe(session);
  if(!me.aprovado){screen('wait');return}
  screen('app');$('#teamb').hidden=!me.admin;
  await load();showSync();S.sync();
}
$('#lf').addEventListener('submit',async e=>{
  e.preventDefault();const f=e.target,err=$('#lerr');err.textContent='';
  if(!navigator.onLine){err.textContent='Para entrar pela primeira vez é preciso internet.';return}
  const email=f.email.value.trim(),password=f.pass.value;
  if(password.length<6){err.textContent='A senha precisa ter pelo menos 6 caracteres.';return}
  if(signup){
    if(password!==f.pass2.value){err.textContent='As senhas não conferem.';return}
    const{data,error}=await S.sb.auth.signUp({email,password,options:{emailRedirectTo:location.origin+location.pathname}});
    if(error){err.textContent=/registered/i.test(error.message)?'Este e-mail já tem conta. Use "Já tenho conta".':/rate limit/i.test(error.message)?'Muitos cadastros em pouco tempo. Tente de novo daqui a alguns minutos.':/password/i.test(error.message)?'Senha fraca. Use pelo menos 6 caracteres.':/invalid/i.test(error.message)?'E-mail inválido.':error.message;return}
    if(!data.session){setMode(false);err.textContent='Conta criada. Abra o e-mail de confirmação que enviamos e depois entre aqui.'}
    f.pass.value=f.pass2.value='';return;
  }
  const{error}=await S.sb.auth.signInWithPassword({email,password});
  if(error){err.textContent=/Invalid/i.test(error.message)?'E-mail ou senha incorretos.':/confirm/i.test(error.message)?'Confirme seu e-mail pelo link que enviamos antes de entrar.':error.message;return}
  f.pass.value='';
});
async function logout(){
  if(await S.pending()){toast('Ainda há dados para enviar. Conecte-se antes de sair.');return}
  await S.sb.auth.signOut({scope:'local'});localStorage.removeItem('ms.me');await S.clearLocal();location.reload();
}
$('#logout').addEventListener('click',logout);
$('#wout').addEventListener('click',logout);
$('#wre').addEventListener('click',async()=>{const{data:{session}}=await S.sb.auth.getSession();showApp(session)});
S.sb.auth.onAuthStateChange((ev,session)=>{ if(ev==='SIGNED_IN'||ev==='SIGNED_OUT'||ev==='INITIAL_SESSION')setTimeout(()=>showApp(session)) });

// Equipe (só admin)
async function team(){
  const{data,error}=await S.sb.from('equipe').select('*').order('created_at');
  if(error){$('#tl').textContent='Não foi possível carregar (precisa de internet).';return}
  $('#tl').innerHTML=data.map(u=>`<div class="tm" data-id="${esc(u.user_id)}"><span>${esc(u.email)}<em>${u.admin?'Administrador':u.aprovado?'Aprovado':'Aguardando aprovação'}</em></span>${u.user_id===me.id?'':`<button type="button" class="${u.aprovado?'':'pri'}" data-ap="${u.aprovado?0:1}">${u.aprovado?'Bloquear':'Aprovar'}</button>`}</div>`).join('');
}
$('#teamb').addEventListener('click',async()=>{$('#tl').textContent='Carregando...';$('#team').showModal();team()});
$('#tl').addEventListener('click',async e=>{
  const b=e.target.closest('button[data-ap]');if(!b)return;
  const{error}=await S.sb.from('equipe').update({aprovado:b.dataset.ap==='1'}).eq('user_id',b.closest('.tm').dataset.id);
  if(error)toast('Não foi possível alterar');else team();
});

if('serviceWorker' in navigator&&location.protocol==='https:'){
  navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(r=>{r.update();document.addEventListener('visibilitychange',()=>{if(!document.hidden)r.update()})}).catch(()=>{});
  // quando sair versão nova do app, recarrega sozinho
  let had=!!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(had)location.reload();had=true});
}
}
