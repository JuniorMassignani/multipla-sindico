{
const S = window.Store;
const FIELDS = [['cnpj','CNPJ'],['endereco','Endereço'],['cidade','Cidade / UF'],['cep','CEP'],['tel_portaria','Telefone portaria'],['email','E-mail'],['sindico_nome','Síndico'],['sindico_contato','Contato do síndico'],['zelador_nome','Zeladoria'],['zelador_contato','Contato da zeladoria'],['administradora','Administradora'],['obs','Observações']];
const CARD = ['cnpj','endereco','cidade','cep','obs'];
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let condos = [], manuts = [], editing = null;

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

async function load(){ condos = await S.all('condominios'); manuts = await S.all('manutencoes'); render(); renderMan(); }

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
  if(c)for(const el of f.elements)if(el.name){if(el.type==='checkbox')el.checked=!!c[el.name];else el.value=c[el.name]||''}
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
  for(const el of f.elements)if(el.name)o[el.name]=el.type==='checkbox'?el.checked:(el.value.trim()||null);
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


// ---------- Abas ----------
let tab=localStorage.getItem('ms.tab')||'cad';
function showTab(t){
  tab=t;localStorage.setItem('ms.tab',t);
  for(const b of document.querySelectorAll('nav .tab'))b.classList.toggle('on',b.dataset.tab===t);
  $('#cadv').hidden=t!=='cad';$('#manv').hidden=t!=='man';
}
for(const b of document.querySelectorAll('nav .tab'))b.addEventListener('click',()=>showTab(b.dataset.tab));
showTab(tab);

// ---------- Manutenções ----------
const today=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};
const fdate=s=>s?s.split('-').reverse().join('/'):'';
const money=v=>v==null||v===''?'':Number(v).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const ETAPAS={manutencao:[['antes','Antes'],['durante','Durante o serviço'],['depois','Depois']],aquisicao:[['item','Item / produto'],['nota','Nota fiscal / recibo']]};
const ETQ={antes:'Antes',durante:'Durante',depois:'Depois',item:'Item',nota:'Nota fiscal'};
const openHist=new Set();

function renderMan(){
  const list=condos.filter(c=>c.manutencao).sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));
  if(!list.length){$('#mlist').innerHTML='<div class="empty">Nenhum condomínio marcado para Manutenções.</div>';return}
  $('#mlist').innerHTML=list.map(c=>{
    const regs=manuts.filter(m=>m.condominio_id===c.id).sort((a,b)=>(b.data||'').localeCompare(a.data||'')||(b.created_at||'').localeCompare(a.created_at||''));
    const all=openHist.has(c.id),show=all?regs:regs.slice(0,5);
    return `<article class="c mc" data-id="${esc(c.id)}">
<h2>${esc(c.nome)}<small>${regs.length?regs.length+(regs.length===1?' registro':' registros'):'Nenhum registro ainda'}</small></h2>
<div class="act"><button type="button" class="pri" data-m="manutencao">Registrar manutenção</button><button type="button" data-m="aquisicao">Registrar aquisição</button></div>
<div class="hist">${show.map(m=>`<button type="button" class="hi" data-r="${esc(m.id)}"><span class="d">${fdate(m.data)}</span><span class="t">${esc(m.titulo)}<small>${esc([m.prestador,(m.fotos||[]).length?(m.fotos.length+' foto'+(m.fotos.length>1?'s':'')):''].filter(Boolean).join(' · '))}</small></span>${m.tipo==='aquisicao'?'<span class="st aq">Aquisição</span>':m.status==='a_fazer'?'<span class="st af">A fazer</span>':'<span class="st">Feita</span>'}</button>`).join('')}</div>
${regs.length>5?`<div class="more"><button type="button" data-all="1">${all?'Mostrar menos':'Ver todos ('+regs.length+')'}</button></div>`:''}
</article>`}).join('');
}

// formulário
let mcur=null,mfotos=[],mpend=[],metapa='';
function fotosUI(){
  const tipo=$('#mfrm').tipo.value;
  $('#mfotos').innerHTML=ETAPAS[tipo].map(([k,t])=>`<div class="fg" data-e="${k}"><h4>${t}<button type="button" data-add="${k}">+ Foto</button></h4><div class="th">${
    mfotos.filter(f=>f.etapa===k).map(f=>`<figure data-p="${esc(f.path)}"><img alt="" data-src="${esc(f.path)}"><button type="button" aria-label="Remover foto" data-rm="${esc(f.path)}">×</button></figure>`).join('')+
    mpend.filter(f=>f.etapa===k).map(f=>`<figure><img alt="" src="${f.url}"><button type="button" aria-label="Remover foto" data-rmp="${f.key}">×</button></figure>`).join('')
  }</div></div>`).join('');
  for(const img of $('#mfotos').querySelectorAll('img[data-src]'))S.fileUrl(img.dataset.src).then(u=>{if(u)img.src=u});
}
function openMan(cond,tipo,rec){
  const f=$('#mfrm');f.reset();$('#merr').textContent='';
  if(!f.tipo){const i=document.createElement('input');i.type='hidden';i.name='tipo';f.append(i)}
  mcur={cond,rec};tipo=rec?rec.tipo:tipo;f.tipo.value=tipo;
  const aq=tipo==='aquisicao';
  $('#mt').textContent=(rec?'Editar ':'Registrar ')+(aq?'aquisição':'manutenção');
  $('#mc').textContent=cond.nome;
  $('#ltit').textContent=aq?'Item adquirido':'Serviço';
  f.titulo.placeholder=aq?'Ex.: Bomba d\'água 1/2 CV':'Ex.: Troca de lâmpadas do hall';
  $('#lpre').textContent=aq?'Fornecedor':'Prestador';
  f.prestador.placeholder=aq?'Ex.: Casa do Construtor':'Ex.: João eletricista';
  $('#lmat').hidden=aq;$('#lqtd').hidden=!aq;$('#mstat').hidden=aq;
  f.data.value=today();
  if(rec)for(const k of ['data','status','titulo','prestador','descricao','materiais','quantidade'])f[k].value=rec[k]||'';
  f.valor.value=rec&&rec.valor!=null?String(rec.valor).replace('.',','):'';
  mfotos=rec?[...(rec.fotos||[])]:[];for(const p of mpend)URL.revokeObjectURL(p.url);mpend=[];
  $('#mdel').hidden=!rec;
  fotosUI();$('#mdlg').showModal();
}
async function compress(file){
  try{
    const bmp=await createImageBitmap(file,{imageOrientation:'from-image'});
    const k=Math.min(1,1600/Math.max(bmp.width,bmp.height));
    const cv=document.createElement('canvas');cv.width=Math.round(bmp.width*k);cv.height=Math.round(bmp.height*k);
    cv.getContext('2d').drawImage(bmp,0,0,cv.width,cv.height);
    return await new Promise(r=>cv.toBlob(b=>r(b||file),'image/jpeg',.8));
  }catch(e){return file}
}
$('#mfotos').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.add){metapa=b.dataset.add;$('#mfile').click()}
  else if(b.dataset.rm){mfotos=mfotos.filter(f=>f.path!==b.dataset.rm);fotosUI()}
  else if(b.dataset.rmp){const p=mpend.find(x=>x.key===b.dataset.rmp);if(p)URL.revokeObjectURL(p.url);mpend=mpend.filter(x=>x.key!==b.dataset.rmp);fotosUI()}
});
$('#mfile').addEventListener('change',async e=>{
  const files=[...e.target.files];e.target.value='';
  for(const f of files){const blob=await compress(f);mpend.push({etapa:metapa,blob,url:URL.createObjectURL(blob),key:Math.random().toString(36).slice(2)})}
  fotosUI();
});
$('#mcancel').addEventListener('click',()=>$('#mdlg').close());
$('#mfrm').addEventListener('submit',async e=>{
  e.preventDefault();const f=e.target;
  const titulo=f.titulo.value.trim();
  if(!titulo){$('#merr').textContent=f.tipo.value==='aquisicao'?'Informe o item adquirido.':'Informe o serviço.';f.titulo.focus();return}
  let valor=f.valor.value.trim().replace(/\./g,'').replace(',','.');valor=valor===''?null:Number(valor);
  if(valor!=null&&isNaN(valor)){$('#merr').textContent='Valor inválido.';f.valor.focus();return}
  const base=mcur.rec?{...mcur.rec}:{id:S.uuid(),condominio_id:mcur.cond.id};
  const id=base.id;
  const novas=[];
  for(const p of mpend)novas.push({path:await S.putFile('manutencoes/'+id,p.blob),etapa:p.etapa});
  const aq=f.tipo.value==='aquisicao';
  const rec={...base,id,tipo:f.tipo.value,data:f.data.value||today(),titulo,
    status:aq?'feita':f.status.value,prestador:f.prestador.value.trim()||null,descricao:f.descricao.value.trim()||null,
    materiais:aq?null:(f.materiais.value.trim()||null),quantidade:aq?(f.quantidade.value.trim()||null):null,valor,fotos:[...mfotos,...novas]};
  delete rec._local;
  await S.save('manutencoes',rec);
  for(const p of mpend)URL.revokeObjectURL(p.url);mpend=[];
  $('#mdlg').close();await load();toast(navigator.onLine?'Registro salvo':'Salvo no aparelho. Envio quando tiver internet');
});
$('#mdel').addEventListener('click',()=>{
  const r=mcur&&mcur.rec;if(!r)return;$('#mdlg').close();
  $('#askt').textContent='Excluir registro?';$('#askp').textContent=r.titulo+' ('+fdate(r.data)+') será removido.';
  const d=$('#ask');d.returnValue='';d.showModal();
  d.onclose=async()=>{if(d.returnValue==='y'){await S.remove('manutencoes',r.id);await load();toast('Excluído')}};
});

// visualizar registro
function viewMan(r){
  const c=condos.find(x=>x.id===r.condominio_id)||{nome:''};
  const aq=r.tipo==='aquisicao';
  const rows=[['Data',fdate(r.data)],[aq?'Item':'Serviço',r.titulo],!aq&&['Situação',r.status==='a_fazer'?'A fazer':'Feita'],[aq?'Fornecedor':'Prestador',r.prestador],['Descrição',r.descricao],!aq&&['Materiais',r.materiais],aq&&['Quantidade',r.quantidade],['Valor',money(r.valor)]].filter(x=>x&&x[1]);
  const grupos=ETAPAS[r.tipo||'manutencao'].map(([k,t])=>{const fs=(r.fotos||[]).filter(f=>f.etapa===k);return fs.length?`<h4>${t}</h4><div class="big">${fs.map(f=>`<a target="_blank" rel="noopener" data-src="${esc(f.path)}"><img alt="${t}" data-src="${esc(f.path)}"></a>`).join('')}</div>`:''}).join('');
  $('#mvbody').innerHTML=`<div class="vw" style="display:grid;gap:12px"><h3>${aq?'Aquisição':'Manutenção'}</h3><p class="muted">${esc(c.nome)}</p>
<dl>${rows.map(([k,v])=>`<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>${grupos||'<p class="muted">Sem fotos.</p>'}
<div class="row"><button value="x">Fechar</button><button type="button" class="pri" id="medit">Editar</button></div></div>`;
  for(const el of $('#mvbody').querySelectorAll('[data-src]'))S.fileUrl(el.dataset.src).then(u=>{if(!u)return;if(el.tagName==='IMG')el.src=u;else el.href=u});
  $('#medit').onclick=()=>{$('#mview').close();openMan(c,r.tipo,r)};
  $('#mview').showModal();
}
$('#mlist').addEventListener('click',e=>{
  const card=e.target.closest('.c');if(!card)return;
  const c=condos.find(x=>x.id===card.dataset.id);if(!c)return;
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.m)openMan(c,b.dataset.m);
  else if(b.dataset.r){const r=manuts.find(x=>x.id===b.dataset.r);if(r)viewMan(r)}
  else if(b.dataset.all){openHist.has(c.id)?openHist.delete(c.id):openHist.add(c.id);renderMan()}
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
