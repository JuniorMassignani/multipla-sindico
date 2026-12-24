{
const S = window.Store;
const FIELDS = [['cnpj','CNPJ'],['endereco','Endereço'],['cidade','Cidade / UF'],['cep','CEP'],['sindico_nome','Síndico'],['sindico_contato','Contato do síndico'],['sindico_email','E-mail do síndico'],['zelador_nome','Zeladoria'],['zelador_contato','Contato da zeladoria'],['obs','Observações']];
const CARD = ['cnpj','endereco','cidade','cep','obs'];
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let condos = [], manuts = [], aptos = [], leits = [], finC = [], finM = [], finX = [], finA = [], nfC = [], nfM = [], nfS = [], nfN = [], nfE = [], finE = [], admA = [], admD = [], editing = null;

function maskCnpj(v){const d=v.replace(/\D/g,'').slice(0,14);return d.replace(/^(\d{2})(\d)/,'$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/,'$1.$2.$3').replace(/\.(\d{3})(\d)/,'.$1/$2').replace(/(\d{4})(\d)/,'$1-$2')}
// telefone (__) _____-____ ; se tiver letras (ex.: e-mail antigo) não mexe
function maskTel(v){if(/[a-z@]/i.test(v))return v;let d=v.replace(/\D/g,'');if(d.length>11&&d.startsWith('55'))d=d.slice(2);d=d.slice(0,11);
  if(!d)return '';if(d.length<3)return '('+d;const r=d.slice(2);return '('+d.slice(0,2)+') '+(r.length>(d.length===11?5:4)?r.slice(0,d.length===11?5:4)+'-'+r.slice(d.length===11?5:4):r)}
function waLink(v){const d=String(v||'').replace(/\D/g,'');return /[a-z@]/i.test(v||'')||d.length<10||d.length>11?'':'https://wa.me/55'+d}
function drawWa(){for(const a of document.querySelectorAll('#frm .wa')){const u=waLink($('#frm')[a.dataset.wa].value);a.classList.toggle('off',!u);if(u)a.href=u;else a.removeAttribute('href')}}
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

// permissões da pessoa (Equipe): abas visíveis e condomínios liberados (admin vê tudo)
// partes do Setor Financeiro: 'fin' = Envio Mensal Balancetes, 'finc' = Contas Pool/Acerto, 'fina' = Controle API Sicredi, 'finn' = Emissões de NF, 'fine' = Acesso Manut Elevador; do Administrativo: 'adma' = Controle de Assembleias
const ABAS=['cad','man','relm','lei','rell','fin','finc','fina','finn','fine','adma'];
// 'rel' era a aba única de Relatórios: quem tinha ela continua vendo as duas novas
const expAbas=a=>a?a.flatMap(t=>t==='rel'?['relm','rell']:[t]):a;
const setor=t=>/^(fin|adm)/.test(t)?t.slice(0,3):null; // aba do menu que junta várias permissões
// Financeiro e Administrativo só aparecem para Adm Master ou para quem tem um perfil com eles: acesso antigo (sem perfil) não inclui
const minhasAbas=()=>!me||me.admin?ABAS:!me.abas||!me.abas.length?ABAS.filter(t=>!setor(t)):ABAS.filter(t=>expAbas(me.abas).includes(t));
const condoOk=id=>!me||me.admin||!me.condos||me.condos.includes(id);
function aplicaPerm(){const ab=[...new Set(minhasAbas().map(t=>setor(t)||t))];for(const b of document.querySelectorAll('nav .tab'))b.hidden=!ab.includes(b.dataset.tab);
  if(!ab.includes(tab))showTab(ab[0]);$('#add').hidden=!!(me&&!me.admin&&me.condos)}
async function load(){ condos = (await S.all('condominios')).filter(c=>condoOk(c.id)); manuts = (await S.all('manutencoes')).filter(r=>condoOk(r.condominio_id)); aptos = (await S.all('apartamentos')).filter(r=>condoOk(r.condominio_id)); leits = (await S.all('leituras')).filter(r=>condoOk(r.condominio_id)); finC = (await S.all('fin_condominios')).filter(r=>condoOk(r.id)); finM = (await S.all('fin_mensal')).filter(r=>condoOk(r.condominio_id)); finX = await S.all('fin_contas'); finA = await S.all('fin_api'); nfC = (await S.all('fin_nf_condominios')).filter(r=>condoOk(r.id)); nfM = (await S.all('fin_nf')).filter(r=>condoOk(r.condominio_id)); nfS = await S.all('fin_nf_clientes'); nfN = await S.all('fin_nf_seguros'); nfE = await S.all('fin_nf_empresas'); finE = await S.all('fin_acessos'); admA = await S.all('adm_assembleias'); admD = await S.all('adm_designacoes'); render(); renderMan(); renderLei(); if(tab==='relm'||tab==='rell')renderRel(); if(tab==='fin')renderFin(); if(tab==='adm')renderAdm(); if($('#lgrid').open)drawGrid(); }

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
<button type="button" data-a="edit">Editar</button>
<a class="wa wac" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(ficha(c))}" aria-label="Enviar ficha pelo WhatsApp" title="Enviar ficha pelo WhatsApp"></a>
</div></article>`).join('');
}

async function copy(t){
  try{await navigator.clipboard.writeText(t);toast('Copiado');return}catch(e){}
  const a=document.createElement('textarea');a.value=t;a.style.position='fixed';a.style.opacity='0';document.body.append(a);a.select();
  let ok=false;try{ok=document.execCommand('copy')}catch(e){}
  a.remove();toast(ok?'Copiado':'Não foi possível copiar');
}
let tt;function toast(m,ms=1800){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('on'),ms)}

function openForm(c){
  editing=c||null;const f=$('#frm');f.reset();$('#ferr').textContent='';
  $('#dt').textContent=c?'Editar condomínio':'Novo condomínio';
  if(c)for(const el of f.elements)if(el.name){if(el.type==='checkbox')el.checked=/^leitura_/.test(el.name)?c[el.name]!==false:!!c[el.name];else el.value=c[el.name]||''}
  for(const n of ['sindico_contato','zelador_contato'])f[n].value=maskTel(f[n].value);drawWa();
  medForm();
  $('#del').hidden=!c;
  $('#ubtn').hidden=!c;if(c)drawUbtn();
  $('#linit').hidden=!c;if(c){limRef=prevRef(curRef());limT=cMed(c)[0];try{drawLim()}catch(e){}}
  $('#dlg').showModal();
}
function confirmDel(c){
  $('#askt').textContent='Excluir condomínio?';
  $('#askp').textContent=c.nome+' será removido do app em todos os aparelhos.';
  const d=$('#ask');d.returnValue='';d.showModal();d.addEventListener('close',()=>{$('#askok').textContent='Excluir'},{once:true});
  d.onclose=async()=>{if(d.returnValue==='y'){await S.remove('condominios',c.id);await load();toast('Excluído')}};
}

$('#frm').cnpj.addEventListener('input',e=>e.target.value=maskCnpj(e.target.value));
$('#frm').cep.addEventListener('input',e=>e.target.value=maskCep(e.target.value));
for(const n of ['sindico_contato','zelador_contato'])$('#frm')[n].addEventListener('input',e=>{const del=e.inputType&&e.inputType.startsWith('delete');if(!del)e.target.value=maskTel(e.target.value);drawWa()});
$('#cancel').addEventListener('click',()=>$('#dlg').close());
$('#del').addEventListener('click',()=>{const c=editing;if(!c)return;$('#dlg').close();confirmDel(c)});
$('#frm').addEventListener('submit',async e=>{
  e.preventDefault();const f=e.target,o={};
  for(const el of f.elements)if(el.name)o[el.name]=el.type==='checkbox'?el.checked:(el.value.trim()||null);
  if(!o.nome){$('#ferr').textContent='Informe o nome do condomínio.';f.nome.focus();return}
  if(o.leitura&&!o.leitura_gas&&!o.leitura_agua){$('#ferr').textContent='Marque pelo menos um medidor (gás ou água).';return}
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
let tab=localStorage.getItem('ms.tab')||'cad';if(tab==='rel')tab=localStorage.getItem('ms.rt')==='lei'?'rell':'relm';
function showTab(t){
  tab=t;localStorage.setItem('ms.tab',t);
  for(const b of document.querySelectorAll('nav .tab')){const on=b.dataset.tab===t;b.classList.toggle('on',on);on?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current');if(on)$('#sec').textContent=b.textContent.trim()}
  $('#cadv').hidden=t!=='cad';$('#manv').hidden=t!=='man';$('#leiv').hidden=t!=='lei';$('#relv').hidden=t!=='relm'&&t!=='rell';$('#finv').hidden=t!=='fin';$('#admv').hidden=t!=='adm';
  if(t==='relm'||t==='rell')try{renderRel()}catch(e){}
  if(t==='fin')try{renderFin()}catch(e){}
  if(t==='adm')try{renderAdm()}catch(e){}
}
for(const b of document.querySelectorAll('nav .tab'))b.addEventListener('click',()=>{showTab(b.dataset.tab);scrollTo(0,0)});
// menu lateral: fixo no computador; no celular abre pelos três tracinhos e some depois da escolha
const navCel=matchMedia('(max-width:899px)');
function menu(on){
  on=!!on&&navCel.matches;const era=document.body.classList.contains('menu');
  document.body.classList.toggle('menu',on);$('#navbg').hidden=!on;$('#menub').setAttribute('aria-expanded',on);
  $('#app').inert=on;document.querySelector('header').inert=on;
  if(on)($('nav .tab.on')||$('#navx')).focus({preventScroll:true});else if(era)$('#menub').focus({preventScroll:true});
}
$('#menub').addEventListener('click',()=>menu(true));
$('#navbg').addEventListener('click',()=>menu(false));
$('#nav').addEventListener('click',e=>{if(e.target.closest('button'))menu(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape')menu(false)});
navCel.addEventListener('change',()=>menu(false));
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
  $('#mfotos').innerHTML=ETAPAS[tipo].map(([k,t])=>`<div class="fg" data-e="${k}"><h4>${t}<button type="button" data-add="${k}">Foto</button></h4><div class="th">${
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
  const file=e.target.files[0];e.target.value='';if(!file)return;
  // uma foto por etapa: a nova substitui a anterior
  mfotos=mfotos.filter(f=>f.etapa!==metapa);
  for(const p of mpend.filter(x=>x.etapa===metapa))URL.revokeObjectURL(p.url);
  mpend=mpend.filter(x=>x.etapa!==metapa);
  const blob=await compress(file);mpend.push({etapa:metapa,blob,url:URL.createObjectURL(blob),key:Math.random().toString(36).slice(2)});
  fotosUI();
});
$('#mcancel').addEventListener('click',()=>$('#mdlg').close());
$('#mfrm').addEventListener('submit',async e=>{
  e.preventDefault();const f=e.target;
  const titulo=f.titulo.value.trim();
  if(!titulo){$('#merr').textContent=f.tipo.value==='aquisicao'?'Informe o item adquirido.':'Informe o serviço.';f.titulo.focus();return}
  const base=mcur.rec?{...mcur.rec}:{id:S.uuid(),condominio_id:mcur.cond.id};
  const id=base.id;
  const novas=[];
  for(const p of mpend)novas.push({path:await S.putFile('manutencoes/'+id,p.blob),etapa:p.etapa});
  const aq=f.tipo.value==='aquisicao';
  const rec={...base,id,tipo:f.tipo.value,data:f.data.value||today(),titulo,
    status:aq?'feita':f.status.value,prestador:f.prestador.value.trim()||null,descricao:f.descricao.value.trim()||null,
    materiais:aq?null:(f.materiais.value.trim()||null),quantidade:aq?(f.quantidade.value.trim()||null):null,fotos:[...mfotos,...novas]};
  delete rec._local;
  await S.save('manutencoes',rec);
  for(const p of mpend)URL.revokeObjectURL(p.url);mpend=[];
  $('#mdlg').close();await load();toast(navigator.onLine?'Registro salvo':'Salvo no aparelho. Envio quando tiver internet');
});
$('#mdel').addEventListener('click',()=>{
  const r=mcur&&mcur.rec;if(!r)return;$('#mdlg').close();
  $('#askt').textContent='Excluir registro?';$('#askp').textContent=r.titulo+' ('+fdate(r.data)+') será removido.';
  const d=$('#ask');d.returnValue='';d.showModal();d.addEventListener('close',()=>{$('#askok').textContent='Excluir'},{once:true});
  d.onclose=async()=>{if(d.returnValue==='y'){await S.remove('manutencoes',r.id);await load();toast('Excluído')}};
});

// visualizar registro
function viewMan(r){
  const c=condos.find(x=>x.id===r.condominio_id)||{nome:''};
  const aq=r.tipo==='aquisicao';
  const rows=[['Data',fdate(r.data)],[aq?'Item':'Serviço',r.titulo],!aq&&['Situação',r.status==='a_fazer'?'A fazer':'Feita'],[aq?'Fornecedor':'Prestador',r.prestador],['Descrição',r.descricao],!aq&&['Materiais',r.materiais],aq&&['Quantidade',r.quantidade]].filter(x=>x&&x[1]);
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


// ---------- Leituras de gás e água ----------
const MESES=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const curRef=()=>today().slice(0,7);
const refName=r=>MESES[+r.slice(5,7)-1]+'/'+r.slice(0,4);
const prevRef=r=>{let[y,m]=r.split('-').map(Number);m--;if(!m){m=12;y--}return y+'-'+String(m).padStart(2,'0')};
const lref={}; // mês escolhido em cada card
const nextRef=r=>{let[y,m]=r.split('-').map(Number);m++;if(m>12){m=1;y++}return y+'-'+String(m).padStart(2,'0')};
// mês padrão: o atual; se ele já estiver todo lido, o próximo
const fech=(c,r)=>(c.leituras_fechadas||{})[r];
function defRef(c){
  if(lref[c.id])return lref[c.id];
  const aps=aptsOf(c.id);let r=curRef();
  while(fech(c,r)||(aps.length&&aps.every(a=>uStatus(a,r)==='ok')))r=nextRef(r);
  return r;
}
async function detId(s){
  const h=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(b=>b.toString(16).padStart(2,'0')).join('');
  return h.slice(0,8)+'-'+h.slice(8,12)+'-4'+h.slice(13,16)+'-'+(8|parseInt(h[16],16)&3).toString(16)+h.slice(17,20)+'-'+h.slice(20,32);
}
const num=v=>v==null||v===''?null:Number(v);
const ordA=(a,b)=>(a.ordem??1e9)-(b.ordem??1e9)||String(a.bloco||'').localeCompare(String(b.bloco||''))||String(a.unidade).localeCompare(String(b.unidade),'pt-BR',{numeric:true});
const aptsOf=cid=>aptos.filter(a=>a.condominio_id===cid).sort(ordA);
const aptName=a=>(a.bloco?'Bl. '+a.bloco+' · ':'')+a.unidade;
const leitOf=(aid,ref)=>leits.find(l=>l.apartamento_id===aid&&l.referencia===ref);
function anterior(a,ref,tipo){
  const l=leitOf(a.id,ref);if(l&&l[tipo+'_anterior']!=null)return num(l[tipo+'_anterior']);
  const p=leitOf(a.id,prevRef(ref));return p&&p[tipo]!=null?num(p[tipo]):null;
}
function uStatus(a,ref){
  const l=leitOf(a.id,ref);if(!l)return'';
  const need=meters(a);
  if(need.some(t=>l['conf_'+t]||l['ler_'+t]))return'cf';
  const done=need.filter(t=>l[t]!=null&&(l['foto_'+t]||l.obs==='importado'));
  return done.length===need.length?'ok':(l.gas!=null||l.agua!=null)?'pa':'';
}
// medidores do condomínio (Editar > Medidores) e, dentro dele, os que a unidade tem identificador
const cMed=c=>{const m=[];if(!c||c.leitura_gas!==false)m.push('gas');if(!c||c.leitura_agua!==false)m.push('agua');return m.length?m:['gas','agua']};
const meters=a=>{const cm=cMed(condos.find(c=>c.id===a.condominio_id));const m=[];if(a.id_gas||!a.id_agua)m.push('gas');if(a.id_agua||!a.id_gas)m.push('agua');const r=m.filter(t=>cm.includes(t));return r.length?r:cm};

let prefDone=new Set(),prefOn=false;
async function prefetchPrev(){
  if(prefOn||!navigator.onLine)return;prefOn=true;
  try{
    for(const c of condos.filter(x=>x.leitura)){
      const pr=prevRef(defRef(c));
      for(const l of leits.filter(x=>x.condominio_id===c.id&&x.referencia===pr))
        for(const p of [l.foto_gas,l.foto_agua])if(p&&!prefDone.has(p)){try{const u=await S.fileUrl(p);if(u){prefDone.add(p);URL.revokeObjectURL(u)}}catch(e){}if(!navigator.onLine)return}
    }
  }finally{prefOn=false}
}
function renderLei(){
  setTimeout(prefetchPrev,1500);setTimeout(lerPendentes,2500);
  const list=condos.filter(c=>c.leitura).sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));
  if(!list.length){$('#llist').innerHTML='<div class="empty">Nenhum condomínio marcado para Leituras.</div>';return}
  $('#llist').innerHTML=list.map(c=>{
    const ref=defRef(c),aps=aptsOf(c.id);
    const ok=aps.filter(a=>uStatus(a,ref)==='ok').length,has=aps.some(a=>leitOf(a.id,ref)),fz=fech(c,ref),dis=fz?'disabled':'';
    return `<article class="c lc" data-id="${esc(c.id)}">
<h2>${esc(c.nome)}<small>${aps.length?aps.length+' unidades':'Sem unidades: importe o modelo do seu sistema'}</small></h2>
<div class="ref"><span class="mp"><button type="button" data-mv="-1" aria-label="Mês anterior">‹</button><b>${refName(ref)}</b><button type="button" data-mv="1" aria-label="Próximo mês">›</button></span><span class="muted">${ok} de ${aps.length} lidas</span><button type="button" class="lock ${fz?'on':''}" data-l="lock" ${aps.length?'':'disabled'} title="${fz?'Leitura finalizada. Toque para reabrir':'Finalizar e travar a leitura do mês'}">${fz?'🔒 Finalizada':'🔓 Finalizar'}</button></div>
${fz?`<p class="fz">Leitura de ${refName(ref)} finalizada em ${dBR(fz.slice(0,10))}. Para mudar algo, toque no cadeado.</p>`:''}
<div class="prog"><i style="width:${aps.length?Math.round(ok/aps.length*100):0}%"></i></div>
<div class="act"><button type="button" class="pri" data-l="reg" ${aps.length&&!fz?'':'disabled'}>Registrar leitura</button><button type="button" data-l="edit" ${has&&!fz?'':'disabled'}>Editar leitura</button><button type="button" class="danger" data-l="del" ${has&&!fz?'':'disabled'}>Excluir</button></div>
</article>`}).join('');
}

// lista de unidades
let lcur=null;
function openGrid(c){
  lcur={c,ref:defRef(c)};
  $('#lgt').textContent='Leitura de '+refName(lcur.ref);$('#lgs').textContent=c.nome;$('#lgq').value='';
  drawGrid();$('#lgrid').showModal();
}
function drawGrid(){
  const q=$('#lgq').value.trim().toLowerCase();
  const aps=aptsOf(lcur.c.id).filter(a=>!q||aptName(a).toLowerCase().includes(q));
  $('#lgl').innerHTML=aps.map(a=>{const s=uStatus(a,lcur.ref),l=leitOf(a.id,lcur.ref)||{};
    const m=t=>{const st=l['ler_'+t]?'le':l['conf_'+t]?'cf':l[t]!=null&&(l['foto_'+t]||l.obs==='importado')?'ok':'no';
      return `<span class="k ${st}">${t==='gas'?'Gás':'Água'} ${st==='ok'?'✓':st==='cf'?'!':st==='le'?'…':'—'}</span>`};
    return `<button type="button" class="ub ${s}" data-a="${esc(a.id)}">${esc(aptName(a))}<span class="ms">${meters(a).slice().reverse().map(m).join('')}</span></button>`}).join('')||'<p class="muted">Nenhuma unidade.</p>';
}
$('#lgq').addEventListener('input',drawGrid);
$('#lgl').addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;const a=aptos.find(x=>x.id===b.dataset.a);if(a)openUnit(a)});

// leitura de uma unidade
let lu=null;
function openUnit(a){
  const l=leitOf(a.id,lcur.ref)||{};
  lu={a,l,pend:{},auto:{},fotos:{gas:l.foto_gas||null,agua:l.foto_agua||null},urls:[]};
  $('#lut').textContent='Unidade '+aptName(a);$('#lus').textContent=lcur.c.nome+' · '+refName(lcur.ref);$('#luerr').textContent='';
  const pr=prevRef(lcur.ref),pl=leitOf(a.id,pr)||{};
  $('#lum').innerHTML=meters(a).map(t=>{const an=anterior(a,lcur.ref,t);return `<div class="mt" data-t="${t}">
<h4>${t==='gas'?'Gás':'Água'}</h4>
<div class="ult"><div class="uv"><small>Última leitura · ${refName(pr)}</small><b>${an!=null?an.toLocaleString('pt-BR'):'—'}</b></div>${pl['foto_'+t]?`<a class="pf" data-pf="${esc(pl['foto_'+t])}" target="_blank" rel="noopener"><img alt="Foto de ${refName(pr)}" data-pimg="${esc(pl['foto_'+t])}"><small>Foto de ${MESES[+pr.slice(5,7)-1].slice(0,3).toLowerCase()}</small></a>`:''}</div>
<div class="ph"><img alt="" data-img="${t}" hidden><button type="button" class="pri" data-f="${t}">Foto do medidor</button></div>
<label>Leitura atual <small class="muted">(só os números pretos)</small><input name="${t}" inputmode="decimal" autocomplete="off" value="${l[t]??''}"></label>
<div class="cs" data-cs="${t}"></div>
<p class="ocr" data-ocr="${t}">${l['ler_'+t]?'Foto salva. O número será lido quando tiver internet.':l['conf_'+t]?(l[t]!=null?'Número lido pela foto. Confira antes de salvar.':'Não consegui ler a foto. Digite o número.'):''}</p>
</div>`}).join('');
  for(const el of $('#lum').querySelectorAll('[data-pimg]'))S.fileUrl(el.dataset.pimg).then(u=>{if(u){el.src=u;el.closest('a').href=u}else el.closest('a').remove()});
  for(const t of meters(a)){showPh(t);calc(t)}
  $('#lunext').hidden=!nextApt(a);
  $('#lgrid').open&&$('#lgrid').close();$('#lu').showModal();
}
function showPh(t){
  const img=$(`#lum img[data-img="${t}"]`);if(!img)return;
  if(lu.pend[t]){img.src=lu.pend[t].url;img.hidden=false}
  else if(lu.fotos[t]){S.fileUrl(lu.fotos[t]).then(u=>{if(u){img.src=u;img.hidden=false}})}
  else img.hidden=true;
  $(`#lum [data-f="${t}"]`).textContent=lu.pend[t]||lu.fotos[t]?'Tirar outra foto':'Foto do medidor';
}
function calc(t){
  const el=$(`#lum [data-cs="${t}"]`),v=$('#lufrm')[t].value.trim().replace(',','.'),an=anterior(lu.a,lcur.ref,t);
  if(v===''||an==null){el.textContent='';return}
  const c=Number(v)-an;el.textContent='Consumo: '+(isNaN(c)?'—':c.toLocaleString('pt-BR'));el.classList.toggle('neg',c<0);
}
$('#lum').addEventListener('input',e=>{if(e.target.name)calc(e.target.name)});
let lft='';
$('#lum').addEventListener('click',e=>{const b=e.target.closest('[data-f]');if(b){lft=b.dataset.f;$('#lfile').click()}});
$('#lfile').addEventListener('change',async e=>{
  const f=e.target.files[0];e.target.value='';if(!f||!lu)return;
  const blob=await compress(f);if(lu.pend[lft])URL.revokeObjectURL(lu.pend[lft].url);
  lu.pend[lft]={blob,url:URL.createObjectURL(blob)};showPh(lft);
  const t=lft,cur=lu,inp=$('#lufrm')[t],msg=$(`#lum [data-ocr="${t}"]`);
  if(!navigator.onLine){msg.textContent='Sem internet: pode salvar só com a foto. O número será lido depois.';return}
  msg.textContent='Lendo o número da foto...';
  const r=await ocr(blob,t,anterior(cur.a,lcur.ref,t));
  if(lu!==cur||!$('#lu').open)return;
  if(r&&r.leitura!=null){
    if(inp.value.trim()===''||cur.auto[t]===inp.value.trim()){inp.value=r.leitura;cur.auto[t]=String(r.leitura);calc(t)}
    msg.textContent='Lido pela foto: '+r.leitura+(r.confianca==='alta'?'':' (confira'+(r.obs?': '+r.obs:'')+')')+'. Confira antes de salvar.';
  }else msg.textContent=r?'Não consegui ler: '+(r.obs||'digite o número.'):'Não deu para ler agora. Pode salvar só com a foto que leio depois.';
});

// leitura do número pela foto (Claude, via função do Supabase)
async function b64(blob){
  try{
    const bmp=await createImageBitmap(blob);const k=Math.min(1,1280/Math.max(bmp.width,bmp.height));
    const cv=document.createElement('canvas');cv.width=Math.round(bmp.width*k);cv.height=Math.round(bmp.height*k);
    cv.getContext('2d').drawImage(bmp,0,0,cv.width,cv.height);
    blob=await new Promise(r=>cv.toBlob(b=>r(b||blob),'image/jpeg',.85));
  }catch(e){}
  const u=new Uint8Array(await blob.arrayBuffer());let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));
  return btoa(s);
}
async function ocr(blob,tipo,anterior){
  try{
    const{data,error}=await S.sb.functions.invoke('ler-medidor',{body:{image:await b64(blob),tipo,anterior}});
    if(error)return error.name==='FunctionsFetchError'?undefined:null; // undefined = sem rede, null = a leitura falhou
    return !data||data.error?null:data;
  }catch(e){return null}
}
// fotos salvas sem número (sem internet): lê quando a internet volta
let lendo=false;
async function lerPendentes(){
  if(lendo||!navigator.onLine)return;lendo=true;let n=0,rede=true;
  const ids=leits.filter(x=>!x.deleted&&(x.ler_gas||x.ler_agua)).map(x=>x.id);
  // lê uma foto e grava na hora. Usa sempre a linha atual: a pessoa pode ter mexido na unidade enquanto isso
  const ler=async(id,t)=>{
    const vale=l=>l&&!l.deleted&&l['ler_'+t]&&l['foto_'+t];
    const l=await S.get('leituras',id);if(!vale(l))return;
    const u=await S.fileUrl(l['foto_'+t]);if(!u)return;
    const blob=await (await fetch(u)).blob();URL.revokeObjectURL(u);
    const p=leitOf(l.apartamento_id,prevRef(l.referencia));
    const r=await ocr(blob,t,l[t+'_anterior']??(p&&p[t]!=null?num(p[t]):null));
    if(r===undefined)rede=false;
    if(!r)return;
    const rec=await S.get('leituras',id);if(!vale(rec)||rec['foto_'+t]!==l['foto_'+t])return;
    if(rec[t]==null&&r.leitura!=null)rec[t]=r.leitura;
    rec['ler_'+t]=false;rec['conf_'+t]=true;
    const salvo=await S.save('leituras',rec);n++;
    leits=leits.map(x=>x.id===id?salvo:x);renderLei();if($('#lgrid').open)drawGrid();lidaNaTela(salvo,t);
  };
  // três unidades por vez; gás e água da mesma unidade em sequência
  const fila=async()=>{while(ids.length&&rede&&navigator.onLine){const id=ids.shift();for(const t of ['gas','agua'])try{await ler(id,t)}catch(e){console.warn('ler',e)}}};
  try{await Promise.all([fila(),fila(),fila()])}finally{lendo=false}
  if(n)toast(n+' leitura(s) lida(s) pelas fotos. Confira.');
}
// a unidade está aberta na tela quando o número chega
function lidaNaTela(l,t){
  if(!lu||!$('#lu').open||lu.a.id!==l.apartamento_id||lcur.ref!==l.referencia)return;
  lu.l=l;const inp=$('#lufrm')[t];if(!inp||lu.pend[t])return;
  if(inp.value.trim()===''&&l[t]!=null){inp.value=l[t];calc(t)}
  $(`#lum [data-ocr="${t}"]`).textContent=l[t]!=null?'Número lido pela foto. Confira antes de salvar.':'Não consegui ler a foto. Digite o número.';
}
window.addEventListener('online',()=>setTimeout(lerPendentes,3000));
function nextApt(a){const aps=aptsOf(lcur.c.id);const i=aps.findIndex(x=>x.id===a.id);return aps.slice(i+1).find(x=>uStatus(x,lcur.ref)!=='ok')}
function closeUnit(){for(const t in lu.pend)URL.revokeObjectURL(lu.pend[t].url);$('#lu').close()}
$('#lucancel').addEventListener('click',()=>{closeUnit();drawGrid();$('#lgrid').showModal()});
$('#lufrm').addEventListener('submit',async e=>{
  e.preventDefault();const f=e.target,go=e.submitter&&e.submitter.value==='n';
  const a=lu.a,rec={...lu.l};delete rec._local;
  if(!rec.id)rec.id=await detId(a.id+'|'+lcur.ref);
  Object.assign(rec,{condominio_id:a.condominio_id,apartamento_id:a.id,referencia:lcur.ref,deleted:false});
  if(!rec.data)rec.data=today();
  for(const t of meters(a)){
    const raw=f[t].value.trim().replace(',','.');
    const v=raw===''?null:Number(raw);
    if(v!=null&&isNaN(v)){$('#luerr').textContent='Leitura de '+(t==='gas'?'gás':'água')+' inválida.';return}
    const hasPh=!!(lu.pend[t]||lu.fotos[t]);
    if(v!=null&&!hasPh){$('#luerr').textContent='Tire a foto do medidor de '+(t==='gas'?'gás':'água')+'.';return}
    rec[t]=v;rec['conf_'+t]=false;rec['ler_'+t]=v==null&&hasPh;
    const an=anterior(a,lcur.ref,t);if(rec[t+'_anterior']==null&&an!=null)rec[t+'_anterior']=an;
    if(lu.pend[t])rec['foto_'+t]=await S.putFile('leituras/'+lcur.ref+'/'+a.id,lu.pend[t].blob);
  }
  await S.save('leituras',rec);
  leits=await S.all('leituras');
  const nx=go&&nextApt(a);closeUnit();renderLei();
  if(nx)openUnit(nx);else{drawGrid();$('#lgrid').showModal();toast(navigator.onLine?'Leitura salva':'Salva no aparelho. Envio quando tiver internet')}
});

// finalizar / reabrir a leitura do mês
function lockMonth(c){
  const ref=defRef(c),fz=fech(c,ref),aps=aptsOf(c.id),falt=aps.filter(a=>uStatus(a,ref)!=='ok').length;
  if(fz){
    $('#askt').textContent='⚠️ Leitura já finalizada';
    $('#askp').textContent='A leitura de '+refName(ref)+' de '+c.nome+' foi finalizada em '+dBR(fz.slice(0,10))+'. Reabrir permite alterar e excluir leituras desse mês. Deseja reabrir?';
  }else{
    $('#askt').textContent='Finalizar leitura de '+refName(ref)+'?';
    $('#askp').textContent=(falt?'Atenção: ainda faltam '+falt+' unidade(s). ':'Todas as unidades foram lidas. ')+'Depois de finalizada, a leitura fica travada para não ser alterada por engano.';
  }
  $('#askok').textContent=fz?'Reabrir':'Finalizar';
  const d=$('#ask');d.returnValue='';d.showModal();d.addEventListener('close',()=>{$('#askok').textContent='Excluir'},{once:true});
  d.onclose=async()=>{if(d.returnValue!=='y')return;
    const lf={...(c.leituras_fechadas||{})};if(fz)delete lf[ref];else lf[ref]=new Date().toISOString();
    const nc={...c,leituras_fechadas:lf};delete nc._local;
    if(!fz)lref[c.id]=ref; // continua mostrando o mês recém-finalizado
    await S.save('condominios',nc);await load();toast(fz?'Leitura reaberta':'Leitura finalizada e travada')};
}

// excluir leitura do mês
function delMonth(c){
  const ref=defRef(c),rows=leits.filter(l=>l.condominio_id===c.id&&l.referencia===ref);
  $('#askt').textContent='Excluir leitura de '+refName(ref)+'?';
  $('#askp').textContent='As '+rows.length+' leituras de '+c.nome+' em '+refName(ref)+' serão apagadas para começar de novo. A leitura de '+refName(prevRef(ref))+' continua como está.';
  const d=$('#ask');d.returnValue='';d.showModal();d.addEventListener('close',()=>{$('#askok').textContent='Excluir'},{once:true});
  d.onclose=async()=>{if(d.returnValue==='y'){for(const r of rows)await S.save('leituras',{...r,deleted:true,gas:null,agua:null,foto_gas:null,foto_agua:null});await load();toast('Leitura excluída')}};
}

// importar modelo do sistema (CSV ou XLSX: Identificador, Unidade, Bloco, Tipo, Leitura Anterior, Leitura Atual)
const semAc=x=>String(x??'').normalize('NFD').replace(/[̀-ͯ]/g,'');
const nUn=x=>String(x??'').trim().toLowerCase().replace(/^0+(?=.)/,'');
const nKey=(bl,un)=>nUn(bl)+'|'+nUn(un);
async function lerModelo(file){
  const rows=await XL.readFile(file);
  const hd=(rows[0]||[]).map(x=>semAc(x).trim().toLowerCase());
  const ix=k=>hd.findIndex(x=>x.startsWith(k));
  const I={id:ix('identificador'),un:ix('unidade'),bl:ix('bloco'),tp:ix('tipo'),an:ix('leitura anterior'),at:ix('leitura atual')};
  if(I.un<0||I.tp<0)throw new Error(file.name+': colunas Unidade e Tipo não encontradas.');
  const vv=(r,k)=>{if(I[k]<0)return null;const x=String(r[I[k]]??'').trim().replace(/\.(?=\d{3}(\D|$))/g,'').replace(',','.');return x===''||isNaN(Number(x))?null:Number(x)};
  const itens=[];
  for(const [i,r] of rows.slice(1).entries()){
    const un=String(r[I.un]||'').trim();if(!un)continue;
    const tp=semAc(r[I.tp]).toUpperCase();const t=tp.includes('AGUA')?'agua':tp.includes('GAS')?'gas':null;if(!t)continue;
    const at0=vv(r,'at'); // no arquivo de leitura nova do sistema a "Leitura Atual" vem 0 = ainda não lida
    itens.push({i,un,bl:I.bl>=0?String(r[I.bl]||'').trim():'',t,id:I.id>=0?String(r[I.id]||'').trim():'',an:vv(r,'an'),at:at0===0?null:at0});
  }
  const tipos=[...new Set(itens.map(x=>x.t))];
  return {name:file.name,itens,tipo:tipos.length===1?tipos[0]:'misto'};
}
// atualiza unidades e identificadores; só grava leitura do mês anterior se o app ainda não tiver
async function importItens(c,ref,itens){
  const u=new Set();
  for(const it of itens){
    const id=await detId(c.id+'|'+it.bl+'|'+it.un);
    // unidade já cadastrada com outro formato (ex.: 401 x 00401) é reaproveitada
    let a=aptos.find(x=>x.id===id)||aptos.find(x=>x.condominio_id===c.id&&!x.deleted&&nKey(x.bloco,x.unidade)===nKey(it.bl,it.un));
    const aid=a?a.id:id;
    const upd={...(a||{id:aid,condominio_id:c.id,unidade:it.un,bloco:it.bl||null}),ordem:a&&a.ordem!=null?Math.min(a.ordem,it.i):it.i,deleted:false};
    if(it.id)upd['id_'+it.t]=it.id;
    delete upd._local;
    a=await S.save('apartamentos',upd);aptos=aptos.filter(x=>x.id!==aid).concat(a);u.add(aid);
    const val=it.at??it.an;
    const pr=prevRef(ref),lid=await detId(aid+'|'+pr),l0=leits.find(x=>x.id===lid&&!x.deleted);
    if(val!=null&&!(l0&&l0[it.t]!=null)){
      const l=l0||{id:lid,condominio_id:c.id,apartamento_id:aid,referencia:pr,data:today()};
      const nl={...l,[it.t]:val,[it.t+'_anterior']:it.at!=null?it.an:(l[it.t+'_anterior']??null),obs:'importado',deleted:false};delete nl._local;
      await S.save('leituras',nl);leits=leits.filter(x=>x.id!==lid).concat(nl);
    }
  }
  return u.size;
}
// leitura inicial (no Editar do condomínio): escolhe medidor e mês, importa o arquivo ou digita
let impC=null,limRef=null,limT='gas';
const tNome=t=>t==='gas'?'gás':'água';
const iniLk=(c,t)=>c&&(c.leituras_fechadas||{})['inicial_'+t];
function medForm(){const f=$('#frm');$('#lmed').hidden=!f.leitura.checked;
  const m=[f.leitura_gas.checked&&'gas',f.leitura_agua.checked&&'agua'].filter(Boolean);
  for(const b of $('#litp').children)b.hidden=m.length>0&&!m.includes(b.dataset.lt);
  $('#litp').style.gridTemplateColumns=m.length===1?'1fr':'';
  if(m.length&&!m.includes(limT)){limT=m[0];if(editing&&limRef)drawLim()}}
$('#frm').addEventListener('change',e=>{if(/^leitura/.test(e.target.name||''))medForm()});
function drawLim(){
  const k=iniLk(editing,limT);if(k&&k.ref)limRef=k.ref;
  $('#lim b').textContent=refName(limRef);for(const b of $('#litp').children)b.classList.toggle('on',b.dataset.lt===limT);
  for(const el of [...$('#lim').querySelectorAll('button'),$('#linitb'),$('#linitd')])el.disabled=!!k;
  $('#lilk').hidden=!k;if(k)$('#lilkt').textContent='🔒 Leitura inicial de '+tNome(limT)+' cadastrada ('+refName(limRef)+') e bloqueada.';
}
// grava no condomínio em edição e mantém o formulário atualizado (o Salvar usa "editing")
async function patchCondo(patch){const nc={...editing,...patch};delete nc._local;await S.save('condominios',nc);editing=nc;condos=condos.map(x=>x.id===nc.id?nc:x);return nc}
async function trancaIni(t,ref){const lf={...(editing.leituras_fechadas||{}),['inicial_'+t]:{ref,em:new Date().toISOString()}};const p={leituras_fechadas:lf};if(!editing.leitura){p.leitura=true;$('#frm').leitura.checked=true}await patchCondo(p);drawLim()}
$('#lilkb').addEventListener('click',()=>{
  if(!editing)return;const t=limT;
  $('#askt').textContent='⚠️ Leitura inicial já cadastrada';$('#askok').textContent='Desbloquear';
  $('#askp').textContent='A leitura inicial de '+tNome(t)+' deste condomínio já foi cadastrada e é a base do consumo do mês seguinte. Só desbloqueie se precisar corrigir. Desbloquear mesmo assim?';
  const d=$('#ask');d.returnValue='';d.showModal();d.addEventListener('close',()=>{$('#askok').textContent='Excluir'},{once:true});
  d.onclose=async()=>{if(d.returnValue!=='y'||!editing)return;const lf={...(editing.leituras_fechadas||{})};delete lf['inicial_'+t];await patchCondo({leituras_fechadas:lf});drawLim();toast('Leitura inicial de '+tNome(t)+' desbloqueada')};
});
$('#litp').addEventListener('click',e=>{const b=e.target.closest('[data-lt]');if(b){limT=b.dataset.lt;drawLim()}});
$('#lim').addEventListener('click',e=>{const b=e.target.closest('[data-mv]');if(!b)return;limRef=+b.dataset.mv>0?nextRef(limRef):prevRef(limRef);drawLim()});
$('#linitb').addEventListener('click',()=>{if(!editing||iniLk(editing,limT))return;impC=editing;$('#limp').click()});
$('#limp').addEventListener('change',async e=>{
  const file=e.target.files[0];e.target.value='';if(!file||!impC)return;
  const c=impC,t=limT,ref=nextRef(limRef);
  try{
    const m=await lerModelo(file),it=m.itens.filter(x=>x.t===t);
    if(!it.length)throw new Error('Este arquivo não tem leituras de '+tNome(t)+'. Confira o medidor escolhido.');
    const n=await importItens(c,ref,it);
    await trancaIni(t,limRef);await load();toast('Leitura inicial de '+tNome(t)+' ('+refName(limRef)+') cadastrada e bloqueada: '+n+' unidades');
  }catch(err){console.warn(err);toast(err.message||'Não foi possível ler o arquivo')}
});
let lid=null;
$('#linitd').addEventListener('click',()=>{
  if(!editing||iniLk(editing,limT))return;const c=editing,t=limT,ref=limRef,aps=aptsOf(c.id).filter(a=>!a.deleted);
  if(!aps.length){toast('Nenhuma unidade cadastrada neste condomínio. Importe o arquivo primeiro.');return}
  lid={c,t,ref,aps};
  $('#lidt').textContent='Leitura inicial de '+tNome(t);$('#lids').textContent=c.nome+' · '+refName(ref);$('#liderr').textContent='';
  $('#lidl').innerHTML=aps.map(a=>{const l=leitOf(a.id,ref)||{};return `<label>Unidade ${esc(aptName(a))}<input data-a="${a.id}" inputmode="decimal" autocomplete="off" value="${l[t]??''}"></label>`}).join('');
  $('#lid').showModal();
});
$('#lidc').addEventListener('click',()=>$('#lid').close());
$('#lidok').addEventListener('click',async()=>{
  if(!lid)return;const {c,t,ref}=lid;let n=0;
  const ins=[...$('#lidl').querySelectorAll('input')];
  for(const i of ins){const x=i.value.trim().replace(/\.(?=\d{3}(\D|$))/g,'').replace(',','.');if(x!==''&&isNaN(Number(x))){$('#liderr').textContent='Número inválido: '+i.value;i.focus();return}}
  try{
    for(const i of ins){
      const x=i.value.trim().replace(/\.(?=\d{3}(\D|$))/g,'').replace(',','.'),v=x===''?null:Number(x);
      const aid=i.dataset.a,id=await detId(aid+'|'+ref),l0=leits.find(l=>l.id===id&&!l.deleted);
      if(v==null&&!(l0&&l0[t]!=null))continue;
      if(l0&&l0[t]===v)continue;
      const l=l0||{id,condominio_id:c.id,apartamento_id:aid,referencia:ref,data:today(),obs:'importado'};
      const nl={...l,[t]:v,deleted:false};delete nl._local;
      await S.save('leituras',nl);leits=leits.filter(x=>x.id!==id).concat(nl);if(v!=null)n++;
    }
    $('#lid').close();if(n)await trancaIni(t,ref);await load();toast('Leitura inicial de '+tNome(t)+' ('+refName(ref)+') salva'+(n?' e bloqueada':''));
  }catch(err){console.warn(err);$('#liderr').textContent=err.message||'Não foi possível salvar'}
});



// Unidades do condomínio (Editar > Unidades): total, lista em mini botões e dados do proprietário
function drawUbtn(){const n=aptsOf(editing.id).length,t=editing.num_unidades;$('#ubtn').textContent=(uLk(editing)?'🔒':'🏢')+' Unidades: '+(t??n)}
$('#ubtn').addEventListener('click',()=>{if(!editing)return;$('#uerr').textContent='';$('#uaun').value='';$('#uabl').value='';$('#unum').value=editing.num_unidades??'';drawUnid();$('#udl').showModal()});
const uLk=c=>c&&(c.leituras_fechadas||{}).unidades;
function drawUnid(){
  const c=editing,aps=aptsOf(c.id),t=c.num_unidades,lk=uLk(c);
  $('#ulock').textContent=lk?'🔒 Travado':'🔓 Travar';$('#ulock').classList.toggle('on',!!lk);
  $('#ulock').title=lk?'Cadastro de unidades travado. Toque para destravar':'Travar o cadastro de unidades';
  $('#unum').disabled=!!lk;$('#uaddf').disabled=!!lk;
  $('#uds').textContent=c.nome;
  $('#ucnt').textContent=aps.length?(aps.length+' cadastrada(s)'+(t!=null&&t!==aps.length?' de '+t:'')+'. Toque numa unidade para ver o proprietário.'):'Nenhuma unidade cadastrada ainda. Adicione abaixo.';
  $('#ugr').innerHTML=aps.map(a=>`<button type="button" data-u="${esc(a.id)}" class="${a.proprietario?'tem':''}" title="${esc(a.proprietario||'')}">${esc((a.bloco?a.bloco+'-':'')+a.unidade)}</button>`).join('');
  drawUbtn();
}
$('#ulock').addEventListener('click',()=>{
  if(!editing)return;const lk=uLk(editing);
  const set=async v=>{const lf={...(editing.leituras_fechadas||{})};if(v)lf.unidades=new Date().toISOString();else delete lf.unidades;await patchCondo({leituras_fechadas:lf});drawUnid();toast(v?'Cadastro de unidades travado':'Cadastro de unidades destravado')};
  $('#askt').textContent=lk?'⚠️ Destravar unidades?':'Travar cadastro de unidades?';$('#askok').textContent=lk?'Destravar':'Travar';
  $('#askp').textContent=lk?'O cadastro de unidades deste condomínio está travado. Só destrave se precisar incluir, excluir ou mudar o total de unidades.':'Depois de travado, não dá para adicionar, excluir unidades nem mudar o total. Os dados dos proprietários continuam editáveis.';
  const d=$('#ask');d.returnValue='';d.showModal();d.addEventListener('close',()=>{$('#askok').textContent='Excluir'},{once:true});
  d.onclose=()=>{if(d.returnValue==='y')set(!lk)};
});
$('#unum').addEventListener('change',async()=>{if(!editing||uLk(editing))return;const v=$('#unum').value.trim();const n=v===''?null:Math.max(0,parseInt(v,10)||0);await patchCondo({num_unidades:n});drawUnid()});
function faixas(txt){const out=[];for(const p of txt.split(/[,;\s]+/).filter(Boolean)){const m=p.match(/^(\d+)-(\d+)$/);
  if(m){const a=+m[1],b=+m[2];if(b<a||b-a>500)throw new Error('Faixa inválida: '+p);for(let i=a;i<=b;i++)out.push(String(i).padStart(m[1].length,'0'))}else out.push(p)}return out}
$('#uaok').addEventListener('click',async()=>{
  if(!editing||uLk(editing))return;const c=editing,bl=$('#uabl').value.trim();let lista;
  try{lista=faixas($('#uaun').value.trim())}catch(e){$('#uerr').textContent=e.message;return}
  if(!lista.length){$('#uerr').textContent='Digite o número da unidade.';return}
  let n=0,ord=aptsOf(c.id).reduce((m,a)=>Math.max(m,a.ordem??-1),-1);
  for(const un of lista){
    if(aptos.some(a=>a.condominio_id===c.id&&nKey(a.bloco,a.unidade)===nKey(bl,un)))continue;
    const id=await detId(c.id+'|'+bl+'|'+un);const a={id,condominio_id:c.id,bloco:bl||null,unidade:un,ordem:++ord,deleted:false};
    await S.save('apartamentos',a);aptos=aptos.filter(x=>x.id!==id).concat(a);n++;
  }
  $('#uerr').textContent='';$('#uaun').value='';drawUnid();toast(n?n+' unidade(s) adicionada(s)':'Essas unidades já existem');
});
let uapA=null;
$('#ugr').addEventListener('click',e=>{const b=e.target.closest('[data-u]');if(!b)return;const a=aptos.find(x=>x.id===b.dataset.u);if(!a)return;uapA=a;
  const f=$('#uapf');$('#uapt').textContent='Unidade '+aptName(a);$('#uaps').textContent=editing.nome;$('#uaperr').textContent='';
  f.proprietario.value=a.proprietario||'';f.prop_contato.value=maskTel(a.prop_contato||'');f.prop_email.value=a.prop_email||'';uapWa();
  $('#uapdel').hidden=!!uLk(editing)||leits.some(l=>l.apartamento_id===a.id);$('#uap').showModal()});
function uapWa(){const u=waLink($('#uapf').prop_contato.value),el=$('#uapwa');el.classList.toggle('off',!u);if(u)el.href=u;else el.removeAttribute('href')}
$('#uapf').prop_contato.addEventListener('input',e=>{if(!(e.inputType||'').startsWith('delete'))e.target.value=maskTel(e.target.value);uapWa()});
$('#uapc').addEventListener('click',()=>$('#uap').close());
$('#uapok').addEventListener('click',async()=>{
  if(!uapA)return;const f=$('#uapf'),em=f.prop_email.value.trim();
  if(em&&!/^\S+@\S+\.\S+$/.test(em)){$('#uaperr').textContent='E-mail inválido.';return}
  const a={...uapA,proprietario:f.proprietario.value.trim()||null,prop_contato:f.prop_contato.value.trim()||null,prop_email:em||null};delete a._local;
  await S.save('apartamentos',a);aptos=aptos.map(x=>x.id===a.id?a:x);$('#uap').close();drawUnid();toast('Unidade salva');
});
$('#uapdel').addEventListener('click',async()=>{
  if(!uapA||uLk(editing)||leits.some(l=>l.apartamento_id===uapA.id))return;
  const a=uapA;$('#askt').textContent='Excluir unidade?';$('#askp').textContent='A unidade '+aptName(a)+' será removida deste condomínio.';$('#askok').textContent='Excluir';
  const d=$('#ask');d.returnValue='';d.showModal();
  d.onclose=async()=>{if(d.returnValue!=='y')return;await S.remove('apartamentos',a.id);aptos=aptos.filter(x=>x.id!==a.id);$('#uap').close();drawUnid();toast('Unidade excluída')};
});

// exportar no formato do sistema
function baixar(file){
  const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=file.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
const podeComp=(()=>{try{return !!navigator.canShare&&navigator.canShare({files:[new File(['x'],'x.pdf',{type:'application/pdf'})]})}catch(e){return false}})();
// PDF que demorou a ficar pronto: o navegador só abre o compartilhar logo após um toque, então fica guardado 3 min para o próximo
const prontos=new Map();
const pronto=k=>{const p=prontos.get(k);if(p&&Date.now()-p.t<180000)return p.files;prontos.delete(k);return null};
async function compartilhar(files,k,titulo){
  try{await navigator.share({files,title:titulo});prontos.delete(k)}
  catch(e){
    if(e.name==='AbortError'){prontos.delete(k);return}
    if(e.name!=='NotAllowedError')throw new Error('Não foi possível compartilhar. Use o botão de baixar.');
    prontos.set(k,{files,t:Date.now()});toast('Pronto! Toque de novo no ícone.',4000);
  }
}
const ICO_COMP='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg>';
// texto em Windows-1252 (ANSI), como o Excel em português salva o "CSV separado por ;"
function planilha(c,t,ref){
  // planilha Excel simples (uma linha por unidade) para o Claude Code ler e lançar no AlmahCondos
  const aps=aptsOf(c.id).filter(a=>meters(a).includes(t)),tipo=t==='gas'?'GÁS':'ÁGUA';
  const rows=[['Condomínio','Mês','Tipo','Bloco','Unidade','Identificador','Leitura Anterior','Leitura Atual','Consumo','Data da Leitura','Situação']];
  let lidas=0;
  for(const a of aps){const l=leitOf(a.id,ref)||{};const at=l[t]!=null?num(l[t]):null,an=anterior(a,ref,t);
    if(at!=null)lidas++;
    rows.push([c.nome,ref,tipo,a.bloco||'',a.unidade,a['id_'+t]||'',an??'',at??'',at!=null&&an!=null?at-an:'',at!=null&&l.data?l.data.split('-').reverse().join('/'):'',
      at==null?'Sem leitura':l['conf_'+t]?'Conferir (lida pela foto)':'OK'])}
  if(!lidas)return null;
  const mes=MESES[+ref.slice(5,7)-1].toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g,'');
  const base='Leituras '+(t==='gas'?'GAS':'AGUA')+' '+mes+' '+ref.slice(0,4)+' - '+c.nome.replace(/[\\/:*?"<>|]/g,'');
  const type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const csv='\ufeff'+rows.map(r=>r.map(v=>{const x=typeof v==='number'?String(v).replace('.',','):String(v);return /[;"\n]/.test(x)?'"'+x.replace(/"/g,'""')+'"':x}).join(';')).join('\r\n');
  return{file:new File([XL.toXLSX(rows,[6,7,8])],base+'.xlsx',{type}),csv:new File([csv],base+'.csv',{type:'text/csv'}),falta:aps.length-lidas,t};
}
// planilhas de cada medidor do condomínio (gás e/ou água) do mês escolhido
function planilhas(c,ref){
  const ps=cMed(c).map(t=>planilha(c,t,ref)).filter(Boolean);
  if(!ps.length)throw new Error('Nenhuma unidade com leitura em '+refName(ref)+'.');
  const fal=ps.filter(p=>p.falta).map(p=>p.falta+' sem leitura de '+tNome(p.t));
  return{ps,aviso:(ps.length>1?'2 planilhas baixadas':'Planilha baixada')+(fal.length?' · '+fal.join(', ')+' (marcadas na planilha)':'')};
}
// Chrome, Edge e afins recusam compartilhar .xlsx (só aceitam .csv); o iPhone aceita
const soCSV=!!navigator.userAgentData||/Chrome|Chromium/.test(navigator.userAgent);

$('#llist').addEventListener('click',e=>{const b=e.target.closest('[data-mv]');if(!b)return;const id=b.closest('.c').dataset.id,c=condos.find(x=>x.id===id);const r=defRef(c);lref[id]=+b.dataset.mv>0?nextRef(r):prevRef(r);renderLei()});
$('#llist').addEventListener('click',e=>{
  const b=e.target.closest('button[data-l]');if(!b)return;
  const c=condos.find(x=>x.id===b.closest('.c').dataset.id);if(!c)return;
  const k=b.dataset.l;
  if(k==='reg')openGrid(c);
  else if(k==='edit')openGrid(c);
  else if(k==='del')delMonth(c);
  else if(k==='lock')lockMonth(c);
});

// ---------- Relatórios ----------
let rref=null;
// uma linha: botão que baixa e, ao lado, o ícone de compartilhar
const linhaRl=(k,n,cl,c,on,tit)=>`<div><button type="button" class="${cl}" data-rl="${k}" data-c="${esc(c.id)}" title="${tit}" ${on?'':'disabled'}>${n}</button>${podeComp?`<button type="button" class="comp${pronto(k+c.id+rref)?' ok':''}" data-rl="${k}" data-comp data-c="${esc(c.id)}" title="Compartilhar" aria-label="Compartilhar: ${n}" ${on?'':'disabled'}>${ICO_COMP}</button>`:''}</div>`;
function renderRel(){
  const rtipo=tab==='rell'?'lei':'man';
  if(!rref)rref=curRef();
  $('#rref b').textContent=refName(rref);
  $('#rtit').textContent=(rtipo==='man'?'Manutenções':'Leituras de gás e água')+' · '+refName(rref);
  const q=semAc($('#rq').value).trim().toLowerCase(),busca=c=>!q||semAc(c.nome).toLowerCase().includes(q);
  const porNum=(a,b)=>a.nome.localeCompare(b.nome,'pt-BR',{numeric:true});
  let html='';
  if(rtipo==='man'){
    const list=condos.filter(c=>c.manutencao&&busca(c)).sort(porNum);
    html=list.map(c=>{
      const rs=manuts.filter(r=>r.condominio_id===c.id&&!r.deleted&&String(r.data||'').slice(0,7)===rref);
      const nm=rs.filter(r=>(r.tipo||'manutencao')==='manutencao').length,na=rs.length-nm;
      return `<article class="c rc"><h2>${esc(c.nome)}<small>${rs.length?nm+' manutenç'+(nm===1?'ão':'ões')+' · '+na+' aquisiç'+(na===1?'ão':'ões'):'Nada registrado neste mês'}</small></h2>
<div class="act"><button type="button" class="pri" disabled title="Próximo passo">Gerar relatório</button></div></article>`}).join('')||(q?'<div class="empty">Nada encontrado para essa busca.</div>':'<div class="empty">Nenhum condomínio marcado para Manutenções.</div>');
  }else{
    const list=condos.filter(c=>c.leitura&&busca(c)).sort(porNum);
    html=list.map(c=>{
      const aps=aptsOf(c.id),ok=aps.filter(a=>uStatus(a,rref)==='ok').length;
      return `<article class="c rc"><h2>${esc(c.nome)}<small>${ok} de ${aps.length} unidades lidas</small></h2>
<div class="prog"><i style="width:${aps.length?Math.round(ok/aps.length*100):0}%"></i></div>
<div class="act2 dl">${linhaRl('exp','Exportar '+(cMed(c).length>1?'planilhas (gás e água)':'planilha ('+tNome(cMed(c)[0])+')'),'',c,aps.length&&fech(c,rref),'Baixar a planilha')}${aps.length&&!fech(c,rref)?'<span class="muted">Libera quando a leitura de '+refName(rref)+' for finalizada (cadeado na aba Leituras).</span>':''}</div>
<div class="act dl">${linhaRl('rel','Gerar relatório','pri',c,aps.length,'Baixar o PDF')}${linhaRl('fot','Fotos dos relógios','',c,aps.length,'Baixar o PDF')}</div></article>`}).join('')||(q?'<div class="empty">Nada encontrado para essa busca.</div>':'<div class="empty">Nenhum condomínio marcado para Leituras.</div>');
  }
  $('#rlist').innerHTML=html;
}
$('#rq').addEventListener('input',renderRel);
$('#rref').addEventListener('click',e=>{const b=e.target.closest('[data-mv]');if(!b)return;rref=+b.dataset.mv>0?nextRef(rref):prevRef(rref);renderRel()});

$('#rlist').addEventListener('click',async e=>{
  const b=e.target.closest('[data-rl]');if(!b||b.disabled)return;
  const c=condos.find(x=>x.id===b.dataset.c);if(!c)return;
  // o andamento aparece no botão com nome, mesmo quando o toque foi no ícone de compartilhar
  const comp='comp' in b.dataset,rl=b.dataset.rl,ref=rref,k=b.dataset.rl+c.id+rref,bs=[...b.parentElement.children],m=bs[0],sh=bs[1];
  const t0=m.textContent;bs.forEach(x=>x.disabled=true);
  try{
    let fs=comp&&pronto(k),aviso=rl==='rel'?'Relatório baixado':'Fotos baixadas';
    if(!fs){
      m.textContent='Gerando...';
      if(rl==='exp'){const r=planilhas(c,ref);aviso=r.aviso;fs=r.ps.map(p=>comp&&soCSV?p.csv:p.file)}
      else fs=[rl==='rel'?await pdfLeituras(c,ref):await pdfFotos(c,ref,(i,n)=>m.textContent='Fotos '+i+' de '+n)];
    }
    if(comp)await compartilhar(fs,k,fs.length>1?'Leituras '+refName(ref):fs[0].name);
    else{fs.forEach((f,i)=>setTimeout(()=>baixar(f),i*400));toast(aviso,rl==='exp'?3000:1800)}
  }catch(err){console.warn(err);toast(err.message||'Não foi possível gerar o PDF',4000)}
  finally{bs.forEach(x=>x.disabled=false);m.textContent=t0;if(sh)sh.classList.toggle('ok',!!pronto(k))}
});

// ---------- PDF ----------
const EMPRESA=['MULTIPLA CONDOMINIOS (CC LANGARO)','26.686.275/0001-14','RUA 284, 447 - SALA','MEIA PRAIA - ITAPEMA/SC - 88220-000'];
let jsLoad=null;
function loadPDF(){
  if(window.jspdf)return Promise.resolve();
  return jsLoad||(jsLoad=new Promise((ok,no)=>{const sc=document.createElement('script');sc.src='vendor/jspdf-4.2.1.min.js';sc.onload=ok;sc.onerror=()=>{jsLoad=null;no(new Error('Não foi possível carregar o gerador de PDF'))};document.head.append(sc)}));
}
let logoPng=null;
async function logo(){
  if(logoPng)return logoPng;
  const img=new Image();img.src='icons/logo.svg';await img.decode();
  const cv=document.createElement('canvas');cv.width=cv.height=240;cv.getContext('2d').drawImage(img,0,0,240,240);
  return logoPng=cv.toDataURL('image/png');
}
const n3=v=>v==null||isNaN(v)?'':Number(v).toLocaleString('pt-BR',{minimumFractionDigits:3,maximumFractionDigits:3});
const dBR=d=>d?d.slice(8,10)+'/'+d.slice(5,7)+'/'+d.slice(0,4):'';
const agora=()=>{const d=new Date();return d.toLocaleDateString('pt-BR')+' '+d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})};
async function novoPDF(){
  await loadPDF();const doc=new jspdf.jsPDF({unit:'mm',format:'a4'});
  const lg=await logo().catch(()=>null);
  return {doc,lg};
}
function cabec(doc,lg,titulo){
  const W=210;
  if(lg)doc.addImage(lg,'PNG',14,9,17,17);
  doc.setFont('helvetica','bold');doc.setFontSize(17);doc.setTextColor(11,99,173);doc.text('Múltipla',33,17);
  doc.setFontSize(7.5);doc.text('CONDOMÍNIOS',33,22);doc.setTextColor(0);
  doc.setFont('courier','bold');doc.setFontSize(9.5);doc.text(EMPRESA[0],W-14,13,{align:'right'});
  doc.setFont('courier','normal');doc.setFontSize(7.5);EMPRESA.slice(1).forEach((t,i)=>doc.text(t,W-14,17+i*3.3,{align:'right'}));
  doc.setLineWidth(.3);doc.line(14,29,W-14,29);
  doc.setFont('courier','bold');doc.setFontSize(13);doc.text(titulo,W/2,37,{align:'center'});
}
function rodape(doc){
  const n=doc.getNumberOfPages();
  for(let i=1;i<=n;i++){doc.setPage(i);doc.setFont('courier','normal');doc.setFontSize(7.5);doc.setTextColor(0);
    doc.text('Emitido em '+agora()+(me&&me.nome?' por '+me.nome:'')+' - Múltipla Pro',14,289);doc.text(i+' de '+n,196,289,{align:'right'})}
}
function caixa(doc,y,linhas){
  const h=6+linhas.length*5.5;doc.setLineWidth(.3);doc.rect(14,y,182,h);
  linhas.forEach(([k,v],i)=>{doc.setFont('courier','bold');doc.setFontSize(9);doc.text(k,70,y+6+i*5.5,{align:'right'});doc.setFont('courier','normal');doc.text(String(v),72,y+6+i*5.5)});
  return y+h+5;
}
function periodo(c,ref){
  const ds=r=>leits.filter(l=>l.condominio_id===c.id&&l.referencia===r).map(l=>l.data).filter(Boolean).sort();
  const p=ds(prevRef(ref)),a=ds(ref);
  const fim=a.length?a[a.length-1]:'',ini=p.length?p[p.length-1]:'';
  return ini&&fim?dBR(ini)+' à '+dBR(fim):fim?dBR(fim):refName(ref);
}
async function pdfLeituras(c,ref){
  const {doc,lg}=await novoPDF();const aps=aptsOf(c.id);
  ['agua','gas'].filter(t=>cMed(c).includes(t)).forEach((t,pi)=>{
    if(pi)doc.addPage();cabec(doc,lg,'RELATÓRIO DE LEITURAS E CONSUMOS');
    let y=caixa(doc,42,[['Condomínio',c.nome],['Leitura',t==='gas'?'GÁS':'ÁGUA'],['Referência',refName(ref)],['Data Leitura',periodo(c,ref)]]);
    const X=[15,45,112,150,195],H=['UNIDADE','BLOCO','LEITURA ANTERIOR','LEITURA ATUAL','CONSUMO'];
    const head=()=>{doc.setFillColor(225,225,225);doc.rect(14,y,182,6,'F');doc.setFont('courier','bold');doc.setFontSize(8);
      H.forEach((h,i)=>doc.text(h,X[i],y+4.2,i>=2?{align:'right'}:undefined));y+=6};
    head();let tot=0,n=0;doc.setFontSize(8.5);
    for(const a of aps.filter(a=>meters(a).includes(t))){
      if(y>275){doc.addPage();cabec(doc,lg,'RELATÓRIO DE LEITURAS E CONSUMOS');y=44;head()}
      const l=leitOf(a.id,ref),at=l&&l[t]!=null?num(l[t]):null,an=anterior(a,ref,t),cs=at!=null&&an!=null?at-an:null;
      if(cs!=null)tot+=cs;n++;
      if(n%2===0){doc.setFillColor(244,246,248);doc.rect(14,y,182,5.6,'F')}
      doc.setFont('courier','normal');doc.text(String(a.unidade),X[0],y+4);doc.text(String(a.bloco||''),X[1],y+4);
      doc.text(n3(an),X[2],y+4,{align:'right'});doc.text(at==null?'—':n3(at),X[3],y+4,{align:'right'});doc.text(cs==null?'':n3(cs),X[4],y+4,{align:'right'});
      doc.setDrawColor(150);doc.setLineWidth(.15);doc.line(14,y+5.6,196,y+5.6);doc.setDrawColor(0);y+=5.6;
    }
    doc.setLineWidth(.3);doc.line(14,y+9,196,y+9);doc.setFont('courier','bold');
    doc.text(n+' registro(s) encontrado(s)',X[1],y+4.5);doc.text(n3(tot),X[4],y+4.5,{align:'right'});
  });
  rodape(doc);
  return new File([doc.output('blob')],'Relatório de Leituras - '+c.nome.replace(/[\\/:*?"<>|]/g,'')+' - '+ref+'.pdf',{type:'application/pdf'});
}
async function imgData(path){
  const u=path&&await S.fileUrl(path);if(!u)return null;
  try{const im=new Image();im.src=u;await im.decode();
    const k=Math.min(1,900/Math.max(im.naturalWidth,im.naturalHeight));const cv=document.createElement('canvas');
    cv.width=Math.round(im.naturalWidth*k);cv.height=Math.round(im.naturalHeight*k);cv.getContext('2d').drawImage(im,0,0,cv.width,cv.height);
    return {d:cv.toDataURL('image/jpeg',.75),w:cv.width,h:cv.height}}catch(e){return null}finally{URL.revokeObjectURL(u)}
}
async function pdfFotos(c,ref,prog){
  const {doc,lg}=await novoPDF();const aps=aptsOf(c.id);let y=0,first=true,falt=0;
  const nova=()=>{if(!first)doc.addPage();first=false;cabec(doc,lg,'FOTOS DOS RELÓGIOS');doc.setFont('courier','normal');doc.setFontSize(9);
    doc.text(c.nome+' · '+refName(ref),105,43,{align:'center'});y=48};
  nova();
  for(const [i,a] of aps.entries()){
    prog&&prog(i+1,aps.length);
    const l=leitOf(a.id,ref)||{},ms=meters(a).slice().reverse(); // água, depois gás
    const BH=110;if(y+BH>282)nova();
    doc.setFont('courier','bold');doc.setFontSize(11);doc.text('Unidade '+aptName(a).replace('·','-'),14,y+5);
    const colW=88;
    for(const [j,t] of ms.entries()){
      const x=14+j*(colW+6),at=l[t]!=null?num(l[t]):null,an=anterior(a,ref,t);
      doc.setFont('courier','bold');doc.setFontSize(9);doc.text(t==='gas'?'GÁS':'ÁGUA',x,y+11);
      doc.setFont('courier','normal');doc.text('Atual: '+(at==null?'—':n3(at))+'   Anterior: '+(an==null?'—':n3(an)),x,y+15.5);
      const im=await imgData(l['foto_'+t]);
      doc.setDrawColor(180);doc.rect(x,y+18,colW,84);doc.setDrawColor(0);
      if(im){const k=Math.min(colW/im.w,84/im.h),w=im.w*k,h=im.h*k;doc.addImage(im.d,'JPEG',x+(colW-w)/2,y+18+(84-h)/2,w,h)}
      else{falt++;doc.setTextColor(140);doc.text(l['foto_'+t]?'Foto não disponível offline':'Sem foto',x+colW/2,y+60,{align:'center'});doc.setTextColor(0)}
    }
    y+=BH+4;
  }
  rodape(doc);
  return new File([doc.output('blob')],'Fotos dos Relógios - '+c.nome.replace(/[\\/:*?"<>|]/g,'')+' - '+ref+'.pdf',{type:'application/pdf'});
}

// ---------- Setor Financeiro ----------
// finC: condomínios do controle (o que se repete todo mês); finM: situação de cada mês; finX: contas Pool/Acerto; finA: etapas da API Sicredi
let fref=null,fsec='ctl',fresp='',fpend=false,fed=null,fce=null,fgr='',fgq=false;
const FSEC={ctl:'fin',cts:'finc',api:'fina',nf:'finn',ace:'fine'}; // sub-aba e a permissão dela no perfil
// ordem da tela e das exportações: '' = a da planilha, 'nome' ou 'status' (em aberto primeiro); com '-' na frente, ao contrário
let ford=localStorage.getItem('ms.ford')||'';
const finMes=(id,ref)=>finM.find(m=>m.condominio_id===id&&m.referencia===ref);
const finNome=f=>(condos.find(c=>c.id===f.id)||{}).nome||'';
const finResps=()=>[...new Set(finC.map(f=>f.responsavel))].sort((a,b)=>b.localeCompare(a,'pt-BR'));
// o mês com OK guarda a observação que valia naquele dia; os outros mostram a atual
function finLinhas(ref){
  return finC.filter(f=>f.inicio<=ref&&(!f.fim||ref<f.fim)&&finNome(f)).map(f=>{const m=finMes(f.id,ref)||{};
    return{f,m,nome:finNome(f),ok:!!m.ok,obs:(m.ok?m.observacao:f.observacao)||'',pend:m.pendencia||''}})
    .sort((a,b)=>{const n=a.nome.localeCompare(b.nome,'pt-BR',{numeric:true}),s=ford[0]==='-'?-1:1;
      if(ford.endsWith('nome'))return s*n;
      return(ford.endsWith('status')?s*(a.ok-b.ok):0)||(a.f.ordem??1e9)-(b.f.ordem??1e9)||n});
}
const finBotoes=n=>`<button type="button" data-x="pdf" ${n?'':'disabled'}>Exportar PDF</button>${podeComp?`<button type="button" class="comp" data-x="comp" title="Compartilhar o PDF" aria-label="Compartilhar o PDF" ${n?'':'disabled'}>${ICO_COMP}</button>`:''}<button type="button" data-x="xls" ${n?'':'disabled'}>Exportar Excel</button>`;
const finOkTxt=m=>[m.ok_por?m.ok_por.split(' ')[0]:'',m.ok_em?new Date(m.ok_em).toLocaleDateString('pt-BR'):''].filter(Boolean).join(' · ');
function renderFin(){
  // o balancete fechado em um mês é o do mês anterior
  if(!fref)fref=prevRef(curRef());
  // cada parte é liberada no perfil (o banco também confere)
  const ab=minhasAbas(),pode=Object.keys(FSEC).filter(k=>ab.includes(FSEC[k]));$('#fsec').hidden=pode.length<2;if(!pode.includes(fsec))fsec=pode[0]||'ctl';
  const parcial=!!(me&&!me.admin&&me.condos); // vê só alguns condomínios: renomear pegaria só parte do quadro
  const ctl=fsec==='ctl',q=semAc($('#fq').value).trim().toLowerCase(),acha=(...t)=>!q||semAc(t.join(' ')).toLowerCase().includes(q);
  for(const b of $('#fsec').children){b.hidden=!pode.includes(b.dataset.fs);b.classList.toggle('on',b.dataset.fs===fsec);b.setAttribute('aria-pressed',b.dataset.fs===fsec)}
  $('#fctl').hidden=!ctl;$('#fcts').hidden=fsec!=='cts';$('#fapi').hidden=fsec!=='api';$('#fnf').hidden=fsec!=='nf';$('#face').hidden=fsec!=='ace';$('#fref').hidden=!ctl&&fsec!=='nf';
  const ano=fsec==='nf'&&nvis==='ano';$('#fq').hidden=ano;$('#fref [data-mv="-1"]').setAttribute('aria-label',ano?'Ano anterior':'Mês anterior');$('#fref [data-mv="1"]').setAttribute('aria-label',ano?'Próximo ano':'Próximo mês');
  $('#fq').placeholder=fsec==='cts'?'Buscar conta':fsec==='nf'?'Buscar condomínio ou seguradora':fsec==='ace'?'Buscar condomínio ou empresa':'Buscar condomínio';
  if(!ctl){fsec==='api'?renderApi(acha):fsec==='nf'?renderNf(acha):fsec==='ace'?renderAce(acha):renderContas(acha);return}
  $('#fref b').textContent=refName(fref);
  const todas=finLinhas(fref),rs=finResps().filter(r=>todas.some(x=>x.f.responsavel===r));if(fresp&&!rs.includes(fresp))fresp='';
  const conta=r=>{const l=todas.filter(x=>!r||x.f.responsavel===r);return l.filter(x=>x.ok).length+'/'+l.length};
  $('#fres').innerHTML=['',...rs].map(r=>`<button type="button" data-r="${esc(r)}" class="${r===fresp?'on':''}" aria-pressed="${r===fresp}">${esc(r||'Todos')} <small>${conta(r)}</small></button>`).join('');
  $('#fpend').checked=fpend;
  const base=todas.filter(x=>!fresp||x.f.responsavel===fresp),ok=base.filter(x=>x.ok).length;
  $('#fprog').style.width=(base.length?Math.round(ok/base.length*100):0)+'%';
  $('#ftot').textContent=!base.length?'':ok===base.length?'Tudo com OK em '+refName(fref):ok+' de '+base.length+' com OK em '+refName(fref);
  $('#fexp').innerHTML=finBotoes(base.length);
  const vis=base.filter(x=>(!fpend||!x.ok)&&acha(x.nome,x.obs,x.pend));
  const so=(k,t)=>{const on=ford.endsWith(k),d=ford[0]==='-';return`<button type="button" class="so${on?' on':''}" data-so="${k}" aria-label="Ordenar por ${t}${on?d?', agora decrescente':', agora crescente':''}">${t}<i aria-hidden="true">${on?d?'▼':'▲':'↕'}</i></button>`};
  $('#flist').innerHTML=rs.filter(r=>vis.some(x=>x.f.responsavel===r)).map(r=>`<section class="fg2"><h2>${esc(r)}${parcial?'':`<button type="button" class="ren" data-ren="${esc(r)}" aria-label="Renomear o quadro ${esc(r)}">Renomear</button>`}</h2>
<div class="fh">${so('nome','Condomínio')}<span>Observação</span><span>Pendências</span>${so('status','Status')}</div>
${vis.filter(x=>x.f.responsavel===r).map(x=>`<div class="fl${x.ok?' ok':x.pend?' pd':''}" data-id="${esc(x.f.id)}">
<button type="button" class="fn" data-f="ed" title="Editar observação e pendências">${esc(x.nome)}</button>
<div class="fo">${esc(x.obs)}</div>
<div class="fp">${x.pend?`<b>Pendência: </b>${esc(x.pend)}`:''}</div>
<div class="fs"><button type="button" class="fok" data-f="ok" aria-pressed="${x.ok}" aria-label="${x.ok?'Tirar o OK de ':'Dar OK em '}${esc(x.nome)}">${x.ok?'✓ OK':'Dar OK'}</button>${x.ok&&finOkTxt(x.m)?`<small>${esc(finOkTxt(x.m))}</small>`:''}</div>
</div>`).join('')}</section>`).join('')||`<div class="empty">${!todas.length?'Nenhum condomínio no controle em '+refName(fref)+'.':fpend&&!q?'Nenhuma pendência: todos estão com OK.':'Nada encontrado.'}</div>`;
}
async function finSalvaMes(id,ref,patch){
  const m=finMes(id,ref)||{id:await detId('fin|'+id+'|'+ref),condominio_id:id,referencia:ref,ok:false,deleted:false};
  const r={...m,...patch};delete r._local;await S.save('fin_mensal',r);
}
const finSalvo=t=>toast(navigator.onLine?t:'Salvo no aparelho. Envio quando tiver internet');
async function finOk(id){
  const f=finC.find(x=>x.id===id),m=finMes(id,fref),ref=fref;if(!f)return;
  if(!m||!m.ok){
    await finSalvaMes(id,ref,{ok:true,ok_em:new Date().toISOString(),ok_por:me&&me.nome||null,observacao:f.observacao||null});
    await load();finSalvo('OK em '+finNome(f));return;
  }
  $('#askt').textContent='Tirar o OK?';$('#askp').textContent=finNome(f)+' volta a ficar em aberto em '+refName(ref)+'.';$('#askok').textContent='Tirar o OK';
  const d=$('#ask');d.returnValue='';d.showModal();d.addEventListener('close',()=>{$('#askok').textContent='Excluir'},{once:true});
  d.onclose=async()=>{if(d.returnValue!=='y')return;await finSalvaMes(id,ref,{ok:false,ok_em:null,ok_por:null,observacao:null});await load();finSalvo('OK retirado')};
}
$('#fsec').addEventListener('click',e=>{const b=e.target.closest('[data-fs]');if(b){fsec=b.dataset.fs;ever.clear();$('#fq').value='';renderFin()}});
$('#fq').addEventListener('input',renderFin);
$('#fref').addEventListener('click',e=>{const b=e.target.closest('[data-mv]');if(!b)return;const anda=+b.dataset.mv>0?nextRef:prevRef;if(fsec==='nf')nref=nvis==='ano'?+nref.slice(0,4)+ +b.dataset.mv+nref.slice(4):anda(nref);else fref=anda(fref);renderFin()});
$('#fres').addEventListener('click',e=>{const b=e.target.closest('[data-r]');if(b){fresp=b.dataset.r;renderFin()}});
$('#fpend').addEventListener('change',e=>{fpend=e.target.checked;renderFin()});
$('#flist').addEventListener('click',e=>{const n=e.target.closest('[data-ren]');if(n){openNome(n.dataset.ren,true);return}
  // cada toque: crescente, decrescente, ordem da planilha
  const o=e.target.closest('[data-so]');if(o){const k=o.dataset.so;ford=ford===k?'-'+k:ford==='-'+k?'':k;localStorage.setItem('ms.ford',ford);renderFin();return}
  const b=e.target.closest('[data-f]');if(!b)return;const id=b.closest('.fl').dataset.id;b.dataset.f==='ok'?finOk(id):openFin(finC.find(f=>f.id===id))});

// editar a linha, ou pôr mais um condomínio no controle
function openFin(f){
  fed={f,ref:fref};const x=$('#ffrm'),m=f&&finMes(f.id,fref);x.reset();$('#fferr').textContent='';
  $('#fft').textContent=f?finNome(f):'Pôr condomínio no controle';
  $('#ffcl').hidden=!!f;$('#ffdel').hidden=!f;
  if(!f){const fora=condos.filter(c=>!finC.some(y=>y.id===c.id&&(!y.fim||fref<y.fim))).sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR',{numeric:true}));
    x.condo.innerHTML='<option value="">Escolha</option>'+fora.map(c=>`<option value="${esc(c.id)}">${esc(c.nome)}</option>`).join('')}
  $('#ffrs').innerHTML=finResps().map(r=>`<option value="${esc(r)}">`).join('');
  x.responsavel.value=f?f.responsavel:fresp;x.observacao.value=f&&f.observacao||'';x.pendencia.value=m&&m.pendencia||'';
  $('#ffpl').textContent='Pendências de '+refName(fref);
  $('#ffok').textContent=m&&m.ok?refName(fref)+' já está com OK e guarda a observação daquele dia. O que você mudar aqui aparece nos meses em aberto.':'';
  $('#fdlg').showModal();
}
$('#fadd').addEventListener('click',()=>openFin(null));
$('#ffc').addEventListener('click',()=>$('#fdlg').close());
$('#ffrm').addEventListener('submit',async e=>{
  e.preventDefault();const x=e.target,{f,ref}=fed,err=$('#fferr'),t=n=>x[n].value.trim()||null;
  const id=f?f.id:x.condo.value,resp=t('responsavel'),pend=t('pendencia');
  if(!id){err.textContent='Escolha o condomínio.';return}
  if(!resp){err.textContent='Informe o responsável.';return}
  // quem saiu do controle e volta continua com o histórico
  const ant=f||finC.find(y=>y.id===id);
  const r={...(ant||{id,inicio:ref,ordem:Math.max(0,...finC.filter(y=>y.responsavel===resp).map(y=>y.ordem||0))+1,deleted:false}),responsavel:resp,observacao:t('observacao')};
  if(!f){r.fim=null;if(r.inicio>ref)r.inicio=ref}
  delete r._local;await S.save('fin_condominios',r);
  const m=finMes(id,ref);if((m&&m.pendencia||null)!==pend)await finSalvaMes(id,ref,{pendencia:pend});
  $('#fdlg').close();await load();finSalvo('Salvo');
});
$('#ffdel').addEventListener('click',()=>{
  const{f,ref}=fed;$('#fdlg').close();
  $('#askt').textContent='Tirar do controle?';$('#askp').textContent=finNome(f)+' deixa de aparecer a partir de '+refName(ref)+'. Os meses anteriores continuam guardados.';$('#askok').textContent='Tirar';
  const d=$('#ask');d.returnValue='';d.showModal();d.addEventListener('close',()=>{$('#askok').textContent='Excluir'},{once:true});
  d.onclose=async()=>{if(d.returnValue!=='y')return;const r={...f,fim:ref};delete r._local;await S.save('fin_condominios',r);await load();finSalvo('Retirado do controle')};
});

// contas Pool/Acerto
const porOrdem=(a,b)=>(a.ordem??1e9)-(b.ordem??1e9);
function renderContas(acha){
  const xs=[...finX].sort(porOrdem),gs=[...new Set(xs.map(x=>x.grupo))];
  $('#fcl').innerHTML=gs.map(g=>{
    const its=xs.filter(x=>x.grupo===g),vis=its.filter(x=>acha(g,x.nome,x.conta||''));if(!vis.length)return'';
    const desp=its.some(x=>x.tipo==='despesa');
    return `<article class="c xc" data-g="${esc(g)}"><h2>${esc(g)}</h2>
${vis.map(x=>`<div class="xi"><button type="button" class="xn" data-x="${esc(x.id)}" title="Editar">${esc(x.nome)}${x.periodicidade?`<small>${esc(x.periodicidade)}</small>`:''}</button>${x.tipo==='despesa'?`<b>${esc(money(x.valor))}</b>`:x.conta?`<b>${esc(x.conta)}</b>${/\d/.test(x.conta)?`<button type="button" class="cp" data-cp="${esc(x.conta)}" aria-label="Copiar conta de ${esc(x.nome)}">Copiar</button>`:''}`:''}</div>`).join('')}
${desp?`<div class="xi xt"><span>Total</span><b>${esc(money(its.reduce((s,x)=>s+Number(x.valor||0),0)))}</b></div>`:''}
<div class="act"><button type="button" data-a="add">+ Adicionar</button><button type="button" data-a="ren">Mudar título</button></div></article>`}).join('')||`<div class="empty">${finX.length?'Nada encontrado.':'Nenhuma conta cadastrada.'}</div>`;
}
function contaTipo(){const d=$('#xfrm').tipo.value==='despesa';$('#xlc').hidden=d;$('#xlv').hidden=$('#xlp').hidden=!d}
function openConta(c,grupo){
  fce=c;const x=$('#xfrm');x.reset();$('#xerr').textContent='';$('#xt').textContent=c?'Editar item':'Novo item';$('#xdel').hidden=!c;
  $('#xgs').innerHTML=[...new Set(finX.map(y=>y.grupo))].map(g=>`<option value="${esc(g)}">`).join('');
  const irmao=finX.find(y=>y.grupo===grupo);
  x.grupo.value=c?c.grupo:grupo||'';x.tipo.value=c?c.tipo:irmao?irmao.tipo:'conta';
  if(c){x.nome.value=c.nome;x.conta.value=c.conta||'';x.valor.value=c.valor==null?'':String(c.valor).replace('.',',');x.periodicidade.value=c.periodicidade||''}
  contaTipo();$('#xdlg').showModal();
}
$('#xfrm').tipo.addEventListener('change',contaTipo);
$('#xnew').addEventListener('click',()=>openConta(null,''));
$('#xc').addEventListener('click',()=>$('#xdlg').close());
$('#fcl').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;const g=b.closest('.xc').dataset.g;
  if(b.dataset.cp)copy(b.dataset.cp);
  else if(b.dataset.x)openConta(finX.find(x=>x.id===b.dataset.x));
  else if(b.dataset.a==='add')openConta(null,g);
  else if(b.dataset.a==='ren')openNome(g,false);
});
// aceita 1.234,56 e 1234.56
const lerValor=v=>{v=v.replace(/[R$\s]/g,'');if(v==='')return null;return Number(v.includes(',')?v.replace(/\./g,'').replace(',','.'):/^\d{1,3}(\.\d{3})+$/.test(v)?v.replace(/\./g,''):v)};
$('#xfrm').addEventListener('submit',async e=>{
  e.preventDefault();const x=e.target,err=$('#xerr'),t=n=>x[n].value.trim()||null,desp=x.tipo.value==='despesa',valor=desp?lerValor(x.valor.value):null;
  if(!t('grupo')){err.textContent='Informe o título da tabela.';return}
  if(!t('nome')){err.textContent='Informe o nome.';return}
  if(valor!=null&&isNaN(valor)){err.textContent='Valor inválido. Ex.: 145,00';return}
  const r={...(fce||{ordem:Math.max(0,...finX.map(y=>y.ordem||0))+1,deleted:false}),grupo:t('grupo'),tipo:x.tipo.value,nome:t('nome'),conta:desp?null:t('conta'),valor,periodicidade:desp?t('periodicidade'):null};
  delete r._local;await S.save('fin_contas',r);$('#xdlg').close();await load();finSalvo('Salvo');
});
$('#xdel').addEventListener('click',()=>{
  const c=fce;$('#xdlg').close();$('#askt').textContent='Excluir item?';$('#askp').textContent=c.nome+' sai de '+c.grupo+'.';
  const d=$('#ask');d.returnValue='';d.showModal();
  d.onclose=async()=>{if(d.returnValue!=='y')return;await S.remove('fin_contas',c.id);await load();finSalvo('Excluído')};
});
// renomear um quadro do controle (quadro=true), da API (quadro='api') ou uma tabela de contas; nome que já existe junta os dois
function openNome(n,quadro){
  fgr=n;fgq=quadro;$('#gt').textContent=quadro?'Renomear quadro':'Mudar título';$('#gl').textContent=quadro?'Nome do quadro':'Título da tabela';
  const i=$('#gfrm').grupo;i.maxLength=quadro?40:120;i.value=n;avisaNome();$('#gdlg').showModal();
}
function avisaNome(){const g=$('#gfrm').grupo.value.trim(),ha=g!==fgr&&(fgq==='api'?finA.some(a=>a.grupo===g):fgq==='ace'?finE.some(a=>a.grupo===g):fgq==='res'?admD.some(a=>a.grupo===g):fgq?finC.some(f=>f.responsavel===g):finX.some(x=>x.grupo===g));
  $('#gav').textContent=ha?'Já existe '+(fgq?'um quadro':'uma tabela')+' com esse nome. Ao salvar, os dois ficam juntos.':''}
$('#gfrm').grupo.addEventListener('input',avisaNome);
$('#gc').addEventListener('click',()=>$('#gdlg').close());
$('#gfrm').addEventListener('submit',async e=>{
  e.preventDefault();const g=e.target.grupo.value.trim();if(!g)return;
  if(g!==fgr&&fgq==='api'){
    for(const a of finA.filter(y=>y.grupo===fgr))await apiSalva(a,{grupo:g});
    if(agr===fgr)agr=g;
  }else if(g!==fgr&&fgq==='res'){
    for(const a of admD.filter(y=>y.grupo===fgr)){await admSalva('adm_designacoes',a,{grupo:g});await dPropaga(a.nome,dPessoa(g))}
  }else if(g!==fgr&&fgq==='ace'){
    for(const a of finE.filter(y=>y.grupo===fgr))await aceSalva(a,{grupo:g});
    if(egr===fgr)egr=g;
  }else if(g!==fgr&&fgq){
    for(const f of finC.filter(y=>y.responsavel===fgr)){const r={...f,responsavel:g};delete r._local;await S.save('fin_condominios',r)}
    if(fresp===fgr)fresp=g;
  }else if(g!==fgr)for(const x of finX.filter(y=>y.grupo===fgr)){const r={...x,grupo:g};delete r._local;await S.save('fin_contas',r)}
  $('#gdlg').close();await load();finSalvo('Salvo');
});

// exportar o mês que está na tela: o responsável escolhido, ou os dois
const finGrupos=()=>{const l=finLinhas(fref);return finResps().filter(r=>!fresp||r===fresp).map(r=>[r,l.filter(x=>x.f.responsavel===r)]).filter(g=>g[1].length)};
const finArq=()=>'Envio Mensal Balancetes'+(fresp?' '+fresp:'')+' - '+fref;
function finXlsx(){
  const rows=[['Envio Mensal Balancetes - '+refName(fref),'','','','']],est=[1];
  for(const[r,l]of finGrupos()){
    rows.push(['','','','',''],[r.toUpperCase(),'','','',''],['Condomínio','Observação','Status','Pendências','OK dado por']);est.push(0,1,2);
    for(const x of l){rows.push([x.nome,x.obs,x.ok?'OK':'',x.pend,x.ok?finOkTxt(x.m):'']);est.push(x.ok?3:4)}
  }
  return new File([XL.toXLSX(rows,[],{larguras:[46,62,9,40,22],estilos:est})],finArq()+'.xlsx',{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
async function finPdf(){
  const{doc,lg}=await novoPDF(),X=[14,68,130,154],L=[54,62,24,42],tit='ENVIO MENSAL BALANCETES';let y;
  const topo=()=>{cabec(doc,lg,tit);doc.setFont('courier','normal');doc.setFontSize(9);doc.text(refName(fref),105,42,{align:'center'});y=47};
  const cab=r=>{doc.setFont('helvetica','bold');doc.setFontSize(10);doc.setTextColor(0);doc.text(r,14,y+4);y+=6;
    doc.setFillColor(225,225,225);doc.rect(14,y,182,6,'F');doc.setFontSize(8);['Condomínio','Observação','Status','Pendências'].forEach((h,i)=>doc.text(h,X[i]+1.5,y+4.2));y+=6};
  topo();
  for(const[r,l]of finGrupos()){
    const n=l.filter(x=>x.ok).length,t=r+' · '+n+' de '+l.length+' com OK';
    if(y>255){doc.addPage();topo()}
    cab(t);
    for(const x of l){
      doc.setFontSize(7.5);doc.setFont('helvetica','normal');
      const cs=[x.nome,x.obs,x.ok?'OK':'',x.pend].map((v,i)=>v?doc.splitTextToSize(v,L[i]-3):[]);if(x.ok&&finOkTxt(x.m))cs[2].push(...doc.splitTextToSize(finOkTxt(x.m),L[2]-3));
      const h=Math.max(...cs.map(c=>c.length),1)*3.2+2.6;
      if(y+h>281){doc.addPage();topo();cab(r+' (continuação)');doc.setFontSize(7.5)}
      if(x.ok){doc.setFillColor(146,208,80);doc.rect(14,y,182,h,'F')}
      doc.setDrawColor(120);doc.setLineWidth(.15);
      cs.forEach((c,i)=>{doc.rect(X[i],y,L[i],h);doc.setFont('helvetica',i===0||i===2?'bold':'normal');c.forEach((s,k)=>{if(i===2&&k)doc.setFont('helvetica','normal');doc.text(s,X[i]+1.5,y+3.6+k*3.2)})});
      doc.setDrawColor(0);y+=h;
    }
    y+=6;
  }
  rodape(doc);
  return new File([doc.output('blob')],finArq()+'.pdf',{type:'application/pdf'});
}
const finExporta=(sel,chave,pdf,xls,arq)=>$(sel).addEventListener('click',async e=>{
  const b=e.target.closest('[data-x]');if(!b)return;const k=chave();
  b.disabled=true;
  try{
    if(b.dataset.x==='xls'){baixar(xls());toast('Planilha baixada')}
    else if(b.dataset.x==='comp')await compartilhar([await pdf()],k,arq());
    else{baixar(await pdf());toast('PDF baixado')}
  }catch(err){console.warn(err);toast(err.message||'Não foi possível gerar o arquivo',4000)}
  finally{b.disabled=false}
});
finExporta('#fexp',()=>'fin'+fref+fresp,finPdf,finXlsx,finArq);

// Controle API Sicredi: as etapas de cada condomínio, na ordem em que acontecem
const APIE=[['solicitado','Solicitado'],['termo','Termo SI'],['client_id','Client ID'],['remessa','Remessa'],['qitech','QITECH Cancel']];
let agr='',apend=false,acomp=false,aed=null;
const apiFim=a=>a.dispensa||APIE.every(([k])=>a[k]);
const apiGrupos=()=>[...new Set(finA.map(a=>a.grupo))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
const apiLinhas=g=>finA.filter(a=>!g||a.grupo===g).sort((a,b)=>porOrdem(a,b)||a.nome.localeCompare(b.nome,'pt-BR',{numeric:true}));
// quem não precisa da API não entra na conta
const apiConta=l=>{const p=l.filter(a=>!a.dispensa);return[p.filter(apiFim).length,p.length]};
async function apiSalva(a,patch){const r={...a,...patch};delete r._local;await S.save('fin_api',r)}
function renderApi(acha){
  const gs=apiGrupos();if(agr&&!gs.includes(agr))agr='';
  $('#ares').innerHTML=['',...gs].map(g=>`<button type="button" data-r="${esc(g)}" class="${g===agr?'on':''}" aria-pressed="${g===agr}">${esc(g||'Todos')} <small>${apiConta(apiLinhas(g)).join('/')}</small></button>`).join('');
  $('#apend').checked=apend;$('#acomp').checked=acomp;
  const base=apiLinhas(agr),[ok,n]=apiConta(base);
  $('#aprog').style.width=(n?Math.round(ok/n*100):0)+'%';
  $('#atot').textContent=n?ok+' de '+n+' com todas as etapas concluídas':'';
  $('#aexp').innerHTML=finBotoes(base.length);
  const vis=base.filter(a=>(!apend||!apiFim(a))&&(!acomp||apiFim(a))&&acha(a.nome,a.observacao||''));
  $('#alist').innerHTML=gs.filter(g=>vis.some(a=>a.grupo===g)).map(g=>`<section class="fg2"><h2>${esc(g)}<button type="button" class="ren" data-ren="${esc(g)}" aria-label="Renomear o quadro ${esc(g)}">Renomear</button></h2>
<div class="fh ah"><span>Condomínio</span>${APIE.map(([,t])=>`<span>${t}</span>`).join('')}</div>
${vis.filter(a=>a.grupo===g).map(a=>`<div class="fl al${apiFim(a)?' ok':''}" data-id="${esc(a.id)}">
<button type="button" class="fn" data-f="ed" title="Editar">${esc(a.nome)}${a.observacao?`<small>${esc(a.observacao)}</small>`:''}</button>
${a.dispensa?'<div class="an">Não precisa da API</div>':APIE.map(([k,t])=>`<button type="button" class="ae${a[k]?' on':''}" data-f="${k}" aria-pressed="${!!a[k]}" aria-label="${t} de ${esc(a.nome)}"><span>${t}</span><b>${a[k]?'✓ OK':'Falta'}</b></button>`).join('')}
</div>`).join('')}</section>`).join('')||`<div class="empty">${!finA.length?'Nenhum condomínio neste controle.':apend&&!$('#fq').value.trim()?'Nenhuma pendência: todas as etapas estão concluídas.':acomp&&!$('#fq').value.trim()?'Nenhum condomínio com status completo.':'Nada encontrado.'}</div>`;
}
$('#ares').addEventListener('click',e=>{const b=e.target.closest('[data-r]');if(b){agr=b.dataset.r;renderFin()}});
// um filtro é o contrário do outro: marcar um desmarca o outro
$('#apend').addEventListener('change',e=>{apend=e.target.checked;if(apend)acomp=false;renderFin()});
$('#acomp').addEventListener('change',e=>{acomp=e.target.checked;if(acomp)apend=false;renderFin()});
$('#alist').addEventListener('click',async e=>{
  const n=e.target.closest('[data-ren]');if(n){openNome(n.dataset.ren,'api');return}
  const b=e.target.closest('[data-f]');if(!b)return;const id=b.closest('.fl').dataset.id,k=b.dataset.f,a=finA.find(x=>x.id===id);if(!a)return;
  if(k==='ed'){openApi(a);return}
  const v=!a[k];await apiSalva(a,{[k]:v});await load();
  finSalvo(APIE.find(x=>x[0]===k)[1]+(v?' OK em ':' volta a faltar em ')+a.nome);
});
function openApi(a){
  aed=a;const x=$('#afrm');x.reset();$('#aerr').textContent='';$('#at').textContent=a?a.nome:'Novo condomínio';$('#adel').hidden=!a;
  $('#ags').innerHTML=apiGrupos().map(g=>`<option value="${esc(g)}">`).join('');
  x.grupo.value=a?a.grupo:agr;x.nome.value=a?a.nome:'';x.observacao.value=a&&a.observacao||'';x.dispensa.checked=!!(a&&a.dispensa);
  $('#adlg').showModal();
}
$('#anew').addEventListener('click',()=>openApi(null));
$('#ac').addEventListener('click',()=>$('#adlg').close());
$('#afrm').addEventListener('submit',async e=>{
  e.preventDefault();const x=e.target,err=$('#aerr'),t=n=>x[n].value.trim()||null,g=t('grupo');
  if(!t('nome')){err.textContent='Informe o condomínio.';return}
  if(!g){err.textContent='Informe o grupo.';return}
  // novo ou mudou de grupo: vai para o fim do quadro
  const fim=()=>Math.max(0,...finA.filter(y=>y.grupo===g).map(y=>y.ordem||0))+1;
  const a=aed||{solicitado:false,termo:false,client_id:false,remessa:false,qitech:false,deleted:false};
  await apiSalva(a,{grupo:g,nome:t('nome'),observacao:t('observacao'),dispensa:x.dispensa.checked,ordem:aed&&aed.grupo===g?aed.ordem:fim()});
  $('#adlg').close();await load();finSalvo('Salvo');
});
$('#adel').addEventListener('click',()=>{
  const a=aed;$('#adlg').close();$('#askt').textContent='Excluir do controle?';$('#askp').textContent=a.nome+' sai do Controle API Sicredi.';
  const d=$('#ask');d.returnValue='';d.showModal();
  d.onclose=async()=>{if(d.returnValue!=='y')return;await S.remove('fin_api',a.id);await load();finSalvo('Excluído')};
});
const apiQuadros=()=>apiGrupos().filter(g=>!agr||g===agr).map(g=>[g,apiLinhas(g)]);
const apiArq=()=>'Controle API Sicredi'+(agr?' '+agr.replace(/[\\/:*?"<>|]+/g,'-'):'')+' - '+new Date().toLocaleDateString('sv-SE');
const apiCols=a=>a.dispensa?['Não precisa','','','','']:APIE.map(([k])=>a[k]?'OK':'');
function apiXlsx(){
  const v=['','','','','',''],rows=[['Controle API Sicredi - '+new Date().toLocaleDateString('pt-BR'),...v]],est=[1];
  for(const[g,l]of apiQuadros()){
    rows.push(['',...v],[g,...v],['Condomínio',...APIE.map(x=>x[1]),'Observação']);est.push(0,1,2);
    for(const a of l){rows.push([a.nome,...apiCols(a),a.observacao||'']);est.push(apiFim(a)?3:4)}
  }
  return new File([XL.toXLSX(rows,[],{larguras:[36,14,12,12,12,16,30],estilos:est})],apiArq()+'.xlsx',{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
async function apiPdf(){
  const{doc,lg}=await novoPDF(),L=[72,22,22,22,22,22],X=L.map((_,i)=>14+L.slice(0,i).reduce((s,w)=>s+w,0));let y;
  const topo=()=>{cabec(doc,lg,'CONTROLE API SICREDI');doc.setFont('courier','normal');doc.setFontSize(9);doc.text(new Date().toLocaleDateString('pt-BR'),105,42,{align:'center'});y=47};
  const cab=t=>{doc.setFont('helvetica','bold');doc.setFontSize(10);doc.setTextColor(0);doc.text(t,14,y+4);y+=6;
    doc.setFillColor(225,225,225);doc.rect(14,y,182,6,'F');doc.setFontSize(7.5);['Condomínio',...APIE.map(x=>x[1])].forEach((h,i)=>i?doc.text(h,X[i]+L[i]/2,y+4.2,{align:'center'}):doc.text(h,X[i]+1.5,y+4.2));y+=6};
  topo();
  for(const[g,l]of apiQuadros()){
    const[ok,n]=apiConta(l);
    if(y>255){doc.addPage();topo()}
    cab(g+' · '+ok+' de '+n+' com todas as etapas');
    for(const a of l){
      doc.setFontSize(7.5);doc.setFont('helvetica','normal');
      const c=doc.splitTextToSize(a.nome+(a.observacao?' ('+a.observacao+')':''),L[0]-3),h=c.length*3.2+2.2;
      if(y+h>281){doc.addPage();topo();cab(g+' (continuação)');doc.setFontSize(7.5);doc.setFont('helvetica','normal')}
      if(apiFim(a)){doc.setFillColor(146,208,80);doc.rect(14,y,182,h,'F')}
      doc.setDrawColor(120);doc.setLineWidth(.15);doc.rect(X[0],y,L[0],h);c.forEach((s,k)=>doc.text(s,X[0]+1.5,y+3.6+k*3.2));
      if(a.dispensa){doc.rect(X[1],y,110,h);doc.text('Não precisa da API',X[1]+55,y+3.6,{align:'center'})}
      else apiCols(a).forEach((t,i)=>{doc.rect(X[i+1],y,L[i+1],h);if(t)doc.text(t,X[i+1]+L[i+1]/2,y+3.6,{align:'center'})});
      doc.setDrawColor(0);y+=h;
    }
    y+=6;
  }
  rodape(doc);
  return new File([doc.output('blob')],apiArq()+'.pdf',{type:'application/pdf'});
}
finExporta('#aexp',()=>'api'+agr,apiPdf,apiXlsx,apiArq);

// Emissões de NF, por empresa que emite:
//   'mult' = honorários dos condomínios. nfC: quem recebe nota e o valor atual (repete todo mês); nfM: a nota de cada mês
//   'seg'  = comissões das seguradoras. nfS: seguradoras; nfN: as notas de cada mês (o valor muda; pode haver mais de uma por seguradora)
//   outras = empresas de nfE, com a lista em nfS (campo empresa): serviço e valor que repete todo mês; as notas também ficam em nfN
const nfEmps=()=>[{k:'seg',nome:'CC LANGARO SEGUROS',curto:'Seguros'},{k:'mult',nome:'MÚLTIPLA CONDOMÍNIOS (CC LANGARO)',curto:'Condomínios'},...[...nfE].sort(porOrdem).map(e=>({k:e.id,nome:e.nome,curto:e.curto||e.nome,cnpj:e.cnpj,e}))];
const nfEmp=k=>nfEmps().find(e=>e.k===k);
const nfQuem=k=>k==='seg'?'Seguradora':'Condomínio';
const nfServs=k=>[...new Set(nfS.filter(f=>f.empresa===k).sort(porOrdem).map(f=>f.servico||''))];
let nref=null,npend=false,nemp='',nvis='mes',ned=null,nalvo=null;
const nfMes=(id,ref)=>nfM.find(m=>m.condominio_id===id&&m.referencia===ref);
const nfNotas=(id,ref)=>nfN.filter(m=>m.cliente_id===id&&m.referencia===ref).sort((a,b)=>a.seq-b.seq);
const vale=(f,ref)=>f.inicio<=ref&&(!f.fim||ref<f.fim);
// nos condomínios, nota emitida guarda o valor daquele dia; as em aberto mostram o valor atual
function nfLinhas(ref,emp){
  if(!emp)return nfEmps().flatMap(e=>nfLinhas(ref,e.k));
  if(emp==='mult')return nfC.filter(f=>vale(f,ref)&&finNome(f)).map(f=>{const m=nfMes(f.id,ref)||{},c=condos.find(x=>x.id===f.id);
    return{emp,k:f.id,f,m,nome:c.nome,cnpj:c.cnpj||'',ok:!!m.emitida,valor:m.emitida?m.valor:f.valor}}).sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR',{numeric:true}));
  if(emp!=='seg'){const sv=nfServs(emp);return nfS.filter(f=>f.empresa===emp).map(f=>({f,m:nfNotas(f.id,ref).find(m=>m.seq===1)||{seq:1}})).filter(x=>vale(x.f,ref)||x.m.emitida)
    .map(({f,m})=>({emp,k:f.id+'|1',f,m,seq:1,serv:f.servico||'',nome:f.nome,cnpj:f.cnpj||'',ok:!!m.emitida,valor:m.emitida?m.valor:f.valor})).sort((a,b)=>sv.indexOf(a.serv)-sv.indexOf(b.serv)||porOrdem(a.f,b.f))}
  return nfS.filter(f=>!f.empresa&&(vale(f,ref)||nfNotas(f.id,ref).length)).sort(porOrdem).flatMap(f=>{
    const ns=nfNotas(f.id,ref);if(!ns.some(m=>m.seq===1)&&vale(f,ref))ns.unshift({seq:1});
    return ns.map((m,i)=>({emp,k:f.id+'|'+m.seq,f,m,seq:m.seq,nome:f.nome+(i?' ('+(i+1)+'ª nota)':''),cnpj:f.cnpj||'',ok:!!m.emitida,valor:m.valor??null}))});
}
const nfAcha=(k,ref)=>nfLinhas(ref).find(x=>x.k===k);
const nfSoma=l=>l.reduce((s,x)=>s+Number(x.valor||0),0);
// seguradora sem valor no mês ainda não é uma nota a emitir
const nfConta=l=>l.filter(x=>x.ok||x.valor!=null);
const nfOkTxt=m=>[m.emitida_por?m.emitida_por.split(' ')[0]:'',m.emitida_em?new Date(m.emitida_em).toLocaleDateString('pt-BR'):''].filter(Boolean).join(' · ');
const brl=v=>v==null?'':Number(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
const nfLinhaHtml=x=>`<div class="fl nl${x.ok?' ok':''}" data-id="${esc(x.k)}">
<div class="nn"><button type="button" class="fn" data-f="ed" title="Editar dados">${esc(x.nome)}</button>
<small>${x.cnpj?`<button type="button" class="nk" data-cp="${esc(x.cnpj)}" title="Copiar CNPJ">${esc(x.cnpj)}</button>`:x.emp!=='mult'?'<button type="button" class="nk" data-f="ed">Informar CNPJ</button>':'Sem CNPJ no cadastro'}${x.f.observacao?' · '+esc(x.f.observacao):''}${x.emp==='seg'&&x.seq===1?` · <button type="button" class="nk" data-f="mais">+ outra nota</button>`:''}</small></div>
<div class="nv">${x.emp==='seg'&&!x.ok?`<input class="ni" data-v="${esc(x.k)}" inputmode="decimal" autocomplete="off" placeholder="0,00" aria-label="Valor da nota de ${esc(x.nome)}" value="${esc(brl(x.valor))}">`:x.valor==null?'<b>Sem valor</b>':`<button type="button" class="nk" data-cp="${esc(brl(x.valor))}" title="Copiar valor">${esc(money(x.valor))}</button>`}</div>
<div class="np">${x.m.pdf?`<button type="button" data-f="bx">Baixar</button>`:`<button type="button" data-f="ax">Anexar PDF</button>`}</div>
<div class="fs"><button type="button" class="fok" data-f="ok" aria-pressed="${x.ok}" aria-label="${x.ok?'Desfazer a emissão de ':'Marcar como emitida: '}${esc(x.nome)}">${x.ok?'✓ Emitida':'Marcar emitida'}</button>${x.ok?`<small>${esc([x.m.numero?'Nº '+x.m.numero:'',nfOkTxt(x.m)].filter(Boolean).join(' · '))}</small>`:''}</div>
</div>`;
let ndes=false; // redesenhando: o campo que sai da tela não conta como "terminou de digitar"
function renderNf(acha){
  if(!nref)nref=curRef();$('#fref b').textContent=refName(nref);if(nemp&&!nfEmp(nemp))nemp='';
  const ano=nvis==='ano';for(const b of $('#nvis').children){b.classList.toggle('on',b.dataset.v===nvis);b.setAttribute('aria-pressed',b.dataset.v===nvis)}
  $('#nmes').hidden=$('#npl').hidden=$('#nexp').hidden=ano;$('#nano').hidden=$('#nexa').hidden=!ano;if(ano){renderNfAno();return}
  const l=nfLinhas(nref,nemp),c=nfConta(l),ok=c.filter(x=>x.ok),pdf=l.filter(x=>x.m.pdf).length;
  $('#nemp').innerHTML=[{k:'',curto:'Todas'},...nfEmps()].map(({k,curto})=>{const t=nfConta(nfLinhas(nref,k));return`<button type="button" data-e="${k}" class="${k===nemp?'on':''}" aria-pressed="${k===nemp}">${esc(curto)} <small>${t.filter(x=>x.ok).length}/${t.length}</small></button>`}).join('');
  $('#npend').checked=npend;
  $('#nprog').style.width=(c.length?Math.round(ok.length/c.length*100):0)+'%';
  $('#ntot').textContent=c.length?ok.length+' de '+c.length+' emitidas em '+refName(nref)+' · '+money(nfSoma(ok))+' de '+money(nfSoma(c)):'';
  $('#nexp').innerHTML=`<button type="button" data-lote ${pdf?'':'disabled'}>Baixar notas (${pdf})</button>`+finBotoes(c.length);
  const vis=l.filter(x=>(!npend||!x.ok)&&acha(x.nome,x.cnpj,x.cnpj.replace(/\D/g,''),x.f.observacao||'',x.m.numero||'')),busca=npend||$('#fq').value.trim();
  // a sincronização pode redesenhar no meio da digitação: guarda o campo e devolve
  const a=document.activeElement,foco=a&&a.dataset&&a.dataset.v&&a.closest('#nlist')?{k:a.dataset.v,v:a.value,s:a.selectionStart,e:a.selectionEnd}:null;
  ndes=true;
  $('#nlist').innerHTML=nfEmps().filter(e=>!nemp||nemp===e.k).map(({k,nome,cnpj,e})=>{const v=vis.filter(x=>x.emp===k);if(!v.length&&busca)return'';
    const t=nfConta(l.filter(x=>x.emp===k));
    return`<section class="fg2" data-emp="${esc(k)}"><h2>${esc(nome)}${e?`<button type="button" class="ren" data-em="${esc(k)}" aria-label="Editar a empresa ${esc(nome)}">Editar</button>`:''}<small class="nt2">${esc(money(nfSoma(t)))}</small>${cnpj?`<small class="ncn">CNPJ ${esc(cnpj)}</small>`:''}</h2><div class="fh nh"><span>${nfQuem(k)}</span><span>Valor</span><span>Nota em PDF</span><span>Situação</span></div>
${v.map((x,i)=>(x.serv&&(!i||v[i-1].serv!==x.serv)?`<h3 class="nsv">${esc(x.serv)}<span>${esc(money(nfSoma(t.filter(y=>y.serv===x.serv))))}</span></h3>`:'')+nfLinhaHtml(x)).join('')||'<div class="empty">Nenhuma nota em '+refName(nref)+'.</div>'}
<div class="act"><button type="button" data-add="${k}">${k==='seg'?'+ Seguradora':'+ Condomínio que recebe nota'}</button></div></section>`}).join('')||`<div class="empty">${npend&&!$('#fq').value.trim()?'Todas as notas do mês foram emitidas.':'Nada encontrado.'}</div>`;
  ndes=false;
  if(foco){const i=[...document.querySelectorAll('#nlist .ni')].find(i=>i.dataset.v===foco.k);if(i){i.value=foco.v;i.focus({preventScroll:true});i.setSelectionRange(foco.s,foco.e)}}
}
async function nfSalva(x,ref,patch){
  const r=x.emp==='mult'?{...(nfMes(x.f.id,ref)||{id:await detId('nf|'+x.f.id+'|'+ref),condominio_id:x.f.id,referencia:ref,emitida:false,deleted:false}),...patch}
    :{...(nfN.find(m=>m.cliente_id===x.f.id&&m.referencia===ref&&m.seq===x.seq)||{id:await detId('nfs|'+x.f.id+'|'+ref+'|'+x.seq),cliente_id:x.f.id,referencia:ref,seq:x.seq,valor:null,emitida:false}),deleted:false,...patch};
  delete r._local;await S.save(x.emp==='mult'?'fin_nf':'fin_nf_seguros',r);
}
const nfEmitida=v=>({emitida:true,emitida_em:new Date().toISOString(),emitida_por:me&&me.nome||null,valor:v});
const nfNomeArq=(x,ref)=>(semAc(x.nome)+' - NF '+ref.split('-').reverse().join('-')).replace(/[\\/:*?"<>|]+/g,'-');
// guarda o valor digitado na linha; devolve o valor, ou undefined se não dá para entender
async function nfValor(i,ref){
  const x=nfAcha(i.dataset.v,ref);if(!x||x.ok)return x?x.valor:null;
  const t=i.value.trim(),n=t?lerValor(t):null,v=n==null?null:Math.round(n*100)/100;
  if(v!=null&&!(v>0)){toast('Valor inválido. Ex.: 1.726,00',4000);return undefined}
  if(v!==(x.valor==null?null:Number(x.valor))){await nfSalva(x,ref,{valor:v});nfN=await S.all('fin_nf_seguros')}
  return v;
}
$('#nemp').addEventListener('click',e=>{const b=e.target.closest('[data-e]');if(b){nemp=b.dataset.e;renderFin()}});
$('#npend').addEventListener('change',e=>{npend=e.target.checked;renderFin()});
$('#nlist').addEventListener('focusout',async e=>{
  const i=e.target;if(ndes||!i.dataset||!i.dataset.v)return;
  if(await nfValor(i,nref)===undefined)return;
  // espera um instante: redesenhar agora faria perder o toque no botão ao lado
  setTimeout(()=>{if(fsec==='nf'&&!document.querySelector('dialog[open]'))renderFin()},250);
});
$('#nlist').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.dataset.v){e.preventDefault();
  const is=[...document.querySelectorAll('#nlist .ni')],p=is[is.indexOf(e.target)+1];p?p.focus():e.target.blur()}});
$('#nlist').addEventListener('click',async e=>{
  const c=e.target.closest('[data-cp]');if(c){copy(c.dataset.cp);return}
  const em=e.target.closest('[data-em]');if(em){openNfEmp(nfE.find(x=>x.id===em.dataset.em));return}
  const ad=e.target.closest('[data-add]');if(ad){openNf(null,ad.dataset.add);return}
  const b=e.target.closest('[data-f]');if(!b)return;const li=b.closest('.fl'),ref=nref,f=b.dataset.f,inp=li.querySelector('.ni'),key=li.dataset.id;
  let x=nfAcha(key,ref);if(!x)return;
  if(f==='ed'){openNf(x,x.emp);return}
  if(f==='mais'){const s=Math.max(1,...nfN.filter(m=>m.cliente_id===x.f.id&&m.referencia===ref).map(m=>m.seq))+1;
    await nfSalva({...x,seq:s},ref,{});await load();const i=[...document.querySelectorAll('#nlist .ni')].find(i=>i.dataset.v===x.f.id+'|'+s);if(i)i.focus();return}
  if(f==='bx'){b.disabled=true;try{const bl=await S.fileBlob(x.m.pdf,'notas');if(bl)baixar(new File([bl],nfNomeArq(x,ref)+'.pdf',{type:'application/pdf'}));else toast(navigator.onLine?'Nota ainda não disponível. Tente de novo.':'Sem internet para baixar esta nota',4000)}finally{b.disabled=false}return}
  // o valor pode ter acabado de ser digitado e o navegador só abre a escolha de arquivo logo após o toque: lê direto do campo
  const v=inp?(inp.value.trim()?lerValor(inp.value.trim()):null):x.valor;
  if((f==='ax'||!x.ok)&&!(v>0)){toast('Informe o valor da nota primeiro');if(x.emp==='seg'){const i=[...document.querySelectorAll('#nlist .ni')].find(i=>i.dataset.v===key);if(i)i.focus()}else openNf(x,x.emp);return}
  if(f==='ax'){nalvo={k:key,ref,v:Math.round(v*100)/100};$('#nfile').value='';$('#nfile').click();return}
  if(!x.ok){await nfSalva(x,ref,nfEmitida(Math.round(v*100)/100));await load();finSalvo('Nota emitida: '+x.nome);return}
  $('#askt').textContent='Desfazer a emissão?';$('#askp').textContent=x.nome+' volta a ficar em aberto em '+refName(ref)+(x.m.pdf?', e o PDF sai deste mês.':'.')+' Isso não cancela a nota no site da Receita.';$('#askok').textContent='Desfazer';
  const d=$('#ask');d.returnValue='';d.showModal();d.addEventListener('close',()=>{$('#askok').textContent='Excluir'},{once:true});
  d.onclose=async()=>{if(d.returnValue!=='y')return;await nfSalva(x,ref,{emitida:false,emitida_em:null,emitida_por:null,numero:null,pdf:null,...(x.emp!=='seg'?{valor:null}:{})});await load();finSalvo('Nota em aberto')};
});
$('#nfile').addEventListener('change',async e=>{
  const a=e.target.files[0],t=nalvo;if(!a||!t)return;
  // confere pelo conteúdo: outro arquivo renomeado para .pdf não entra
  if(!(await a.slice(0,1024).text()).includes('%PDF-')){toast('Escolha um arquivo PDF',4000);return}
  if(a.size>10485760){toast('PDF muito grande (máximo 10 MB)',4000);return}
  const x=nfAcha(t.k,t.ref);if(!x)return;
  const pdf=await S.putFile((x.emp==='mult'?'':'seguros/')+x.f.id+'/'+t.ref,a,'notas');
  await nfSalva(x,t.ref,{...(x.ok?{}:nfEmitida(t.v)),pdf});await load();finSalvo('PDF anexado: '+x.nome);
});
// x = linha tocada, ou null para incluir
function openNf(x,emp){
  const f=x&&x.f,m=x&&x.m,ok=!!(x&&x.ok),seg=emp==='seg',mult=emp==='mult',i=$('#nfrm');ned={x,emp,ref:nref};i.reset();$('#nerr').textContent='';
  $('#nt').textContent=x?x.nome:seg?'Nova seguradora':!mult?'Nova nota de '+nfEmp(emp).nome:'Condomínio que recebe nota';
  $('#ncl').hidden=!!f||!mult;$('#nsl').hidden=$('#njl').hidden=mult;$('#nsv').hidden=seg||mult;$('#nsn').textContent=nfQuem(emp);
  $('#nsd').innerHTML=nfServs(emp).filter(Boolean).map(s=>`<option value="${esc(s)}">`).join('');i.servico.value=f&&f.servico||'';$('#nvl').hidden=seg;$('#ndel').hidden=!f;$('#nnl').hidden=!ok;
  $('#ndel').textContent=x&&x.seq>1?'Excluir esta nota':'Tirar da lista';
  if(!f&&mult)i.condo.innerHTML='<option value="">Escolha</option>'+condos.filter(c=>!nfC.some(y=>y.id===c.id&&(!y.fim||nref<y.fim))).sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR',{numeric:true})).map(c=>`<option value="${esc(c.id)}">${esc(c.nome)}</option>`).join('');
  i.nome.value=f&&f.nome||'';i.cnpj.value=f&&f.cnpj||'';
  i.valor.value=f?brl(f.valor):'';i.observacao.value=f&&f.observacao||'';i.numero.value=m&&m.numero||'';
  $('#nnt').textContent='Número da nota de '+refName(nref);
  $('#nok').textContent=seg?'O valor é preenchido na lista, a cada mês.':ok?'A nota de '+refName(nref)+' já foi emitida e guarda o valor de '+money(m.valor)+'. O valor novo vale para os meses em aberto.':'O valor vale para todos os meses em aberto.';
  $('#ndlg').showModal();
}
$('#nc').addEventListener('click',()=>$('#ndlg').close());
$('#nfrm').addEventListener('submit',async e=>{
  e.preventDefault();const i=e.target,{x,emp,ref}=ned,f=x&&x.f,err=$('#nerr'),t=n=>i[n].value.trim()||null;
  if(emp!=='mult'){
    const seg=emp==='seg',v=lerValor(i.valor.value.trim()),c=(t('cnpj')||'').replace(/\D/g,'');
    if(!t('nome')){err.textContent=seg?'Informe o nome da seguradora.':'Informe quem recebe a nota.';return}
    if(!seg&&!(v>0)){err.textContent='Informe o valor. Ex.: 1.726,00';return}
    if(c&&!cnpjOk(c)){err.textContent='CNPJ inválido. Confira os números.';return}
    const r={...(f||{inicio:ref,ordem:Math.max(0,...nfS.map(y=>y.ordem||0))+1,deleted:false}),nome:t('nome'),cnpj:c?c.replace(/(..)(...)(...)(....)(..)/,'$1.$2.$3/$4-$5'):null,observacao:t('observacao'),...(seg?{}:{empresa:emp,servico:t('servico'),valor:Math.round(v*100)/100})};
    delete r._local;await S.save('fin_nf_clientes',r);
  }else{
    const id=f?f.id:i.condo.value,v=lerValor(i.valor.value.trim());
    if(!id){err.textContent='Escolha o condomínio.';return}
    if(v==null||!(v>0)){err.textContent='Informe o valor. Ex.: 1.726,00';return}
    const ant=f||nfC.find(y=>y.id===id),r={...(ant||{id,inicio:ref,deleted:false}),valor:Math.round(v*100)/100,observacao:t('observacao')};
    if(!f){r.fim=null;if(r.inicio>ref)r.inicio=ref}
    delete r._local;await S.save('fin_nf_condominios',r);
  }
  if(x&&x.ok&&(x.m.numero||null)!==t('numero'))await nfSalva(x,ref,{numero:t('numero')});
  $('#ndlg').close();await load();finSalvo('Salvo');
});
$('#ndel').addEventListener('click',()=>{
  const{x,emp,ref}=ned,f=x.f,uma=x.seq>1;$('#ndlg').close();
  $('#askt').textContent=uma?'Excluir esta nota?':'Tirar da lista?';$('#askp').textContent=uma?x.nome+' sai de '+refName(ref)+'. Isso não cancela a nota no site da Receita.':x.nome+' deixa de aparecer a partir de '+refName(ref)+'. As notas já lançadas continuam guardadas.';$('#askok').textContent=uma?'Excluir':'Tirar';
  const d=$('#ask');d.returnValue='';d.showModal();d.addEventListener('close',()=>{$('#askok').textContent='Excluir'},{once:true});
  d.onclose=async()=>{if(d.returnValue!=='y')return;
    if(uma)await nfSalva(x,ref,{deleted:true,valor:null,emitida:false,emitida_em:null,emitida_por:null,numero:null,pdf:null});
    else{
      const r={...f,fim:ref};delete r._local;await S.save(emp==='mult'?'fin_nf_condominios':'fin_nf_clientes',r);
      // seguradora só com valor digitado, sem emitir: a linha do mês sai junto
      if(emp==='seg')for(const m of nfNotas(f.id,ref).filter(m=>!m.emitida))await nfSalva({emp,f,seq:m.seq},ref,{deleted:true,valor:null});
    }
    await load();finSalvo(uma?'Nota excluída':'Retirado da lista')};
});
// empresa que emite nota
let need=null;
function openNfEmp(e){
  need=e;const x=$('#nefrm');x.reset();$('#neerr').textContent='';$('#net').textContent=e?e.nome:'Nova empresa';$('#nedel').hidden=!e;
  for(const n of ['nome','cnpj','curto'])x[n].value=e&&e[n]||'';$('#nedlg').showModal();
}
$('#nemn').addEventListener('click',()=>openNfEmp(null));
$('#nec').addEventListener('click',()=>$('#nedlg').close());
$('#nefrm').addEventListener('submit',async e=>{
  e.preventDefault();const x=e.target,err=$('#neerr'),t=n=>x[n].value.trim()||null,c=(t('cnpj')||'').replace(/\D/g,'');
  if(!t('nome')){err.textContent='Informe o nome da empresa.';return}
  if(c&&!cnpjOk(c)){err.textContent='CNPJ inválido. Confira os números.';return}
  const r={...(need||{id:S.uuid(),ordem:Math.max(0,...nfE.map(y=>y.ordem||0))+1,deleted:false}),nome:t('nome'),curto:t('curto'),cnpj:c?c.replace(/(..)(...)(...)(....)(..)/,'$1.$2.$3/$4-$5'):null};
  delete r._local;await S.save('fin_nf_empresas',r);$('#nedlg').close();if(!need)nemp=r.id;await load();finSalvo('Salvo');
});
$('#nedel').addEventListener('click',()=>{
  const e=need;if(nfS.some(f=>f.empresa===e.id)){$('#neerr').textContent='Esta empresa tem notas na lista ou já lançadas, então não dá para excluir.';return}
  $('#nedlg').close();$('#askt').textContent='Excluir a empresa?';$('#askp').textContent=e.nome+' sai da Emissões de NF.';
  const d=$('#ask');d.returnValue='';d.showModal();d.onclose=async()=>{if(d.returnValue!=='y')return;await S.remove('fin_nf_empresas',e.id);await load();finSalvo('Excluída')};
});
const nfaNome=k=>k==='mult'?'Condominios':k?semAc(nfEmp(k).curto).replace(/[\\/:*?"<>|]+/g,'-').trim():'',nfaSuf=k=>k?' '+nfaNome(k):'';
const nfArq=()=>'Emissoes de NF'+nfaSuf(nemp)+' - '+nref;
// [título, coluna, notas]: um quadro por empresa e serviço
const nfQuadros=()=>nfEmps().filter(e=>!nemp||e.k===nemp).flatMap(e=>{const l=nfConta(nfLinhas(nref,e.k));return[...new Set(l.map(x=>x.serv||''))].map(s=>[e.nome+(s?' - '+s:''),nfQuem(e.k),l.filter(x=>(x.serv||'')===s)])});
// todas as notas do mês em um arquivo só (com mais de uma empresa, uma pasta para cada)
$('#nexp').addEventListener('click',async e=>{
  const b=e.target.closest('[data-lote]');if(!b)return;const ref=nref,emp=nemp,l=nfLinhas(ref,emp).filter(x=>x.m.pdf);b.disabled=true;
  try{
    const ent=[],falta=[],usa=new Set(),duas=new Set(l.map(x=>x.emp)).size>1;
    for(const[i,x]of l.entries()){
      b.textContent='Baixando '+(i+1)+' de '+l.length;
      const bl=await S.fileBlob(x.m.pdf,'notas').catch(()=>null);
      // o mesmo condomínio pode ter nota de dois serviços
      const p=(duas?nfaNome(x.emp)+'/':'')+nfNomeArq(x,ref);let nm=p,n=1;while(usa.has(nm))nm=p+' ('+(++n)+')';if(bl)usa.add(nm);
      if(bl)ent.push({name:nm+'.pdf',data:new Uint8Array(await bl.arrayBuffer())});else falta.push(x.nome);
    }
    if(!ent.length)throw new Error('Não foi possível baixar as notas. Confira a internet.');
    baixar(new File([XL.zip(ent)],'Notas fiscais'+nfaSuf(emp)+' - '+ref+'.zip',{type:'application/zip'}));
    toast(falta.length?ent.length+' notas baixadas. Faltaram: '+falta.join(', '):ent.length+(ent.length===1?' nota baixada':' notas baixadas'),falta.length?8000:undefined);
  }catch(err){console.warn(err);toast(err.message,4000)}
  finally{renderFin()}
});
function nfXlsx(){
  const v=['','','','','',''],rows=[['Emissões de NF - '+refName(nref),...v]],est=[1];
  for(const[t,q,l]of nfQuadros()){
    rows.push(['',...v],[t,...v],[q,'CNPJ','Valor','Situação','Número','Emitida por','Observação']);est.push(0,1,2);
    for(const x of l){rows.push([x.nome,x.cnpj,x.valor??'',x.ok?'Emitida':'Em aberto',x.m.numero||'',x.ok?nfOkTxt(x.m):'',x.f.observacao||'']);est.push(x.ok?3:4)}
    rows.push(['TOTAL','',Math.round(nfSoma(l)*100)/100,'','','','']);est.push(2);
  }
  return new File([XL.toXLSX(rows,[2],{larguras:[50,20,13,12,12,22,30],estilos:est})],nfArq()+'.xlsx',{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
async function nfPdf(){
  const{doc,lg}=await novoPDF(),L=[76,36,26,44],X=[14,90,126,152];let y;
  const topo=()=>{cabec(doc,lg,'EMISSÕES DE NF');doc.setFont('courier','normal');doc.setFontSize(9);doc.text(refName(nref),105,42,{align:'center'});y=47};
  const cab=(t,q)=>{doc.setFont('helvetica','bold');doc.setFontSize(10);doc.setTextColor(0);doc.text(t,14,y+4);y+=6;
    doc.setFillColor(225,225,225);doc.rect(14,y,182,6,'F');doc.setFontSize(8);[q,'CNPJ','Valor','Situação'].forEach((h,i)=>doc.text(h,X[i]+1.5,y+4.2));y+=6};
  topo();
  for(const[t,q,l]of nfQuadros()){
    if(y>250){doc.addPage();topo()}
    cab(t,q);
    for(const x of l){
      doc.setFontSize(7.5);doc.setFont('helvetica','normal');
      const cs=[x.nome,x.cnpj,x.valor==null?'':money(x.valor),x.ok?['Emitida',x.m.numero?'Nº '+x.m.numero:'',nfOkTxt(x.m)].filter(Boolean).join(' · '):'Em aberto'].map((v,i)=>doc.splitTextToSize(v,L[i]-3)),h=Math.max(...cs.map(c=>c.length))*3.2+2.6;
      if(y+h>273){doc.addPage();topo();cab(t+' (continuação)',q);doc.setFontSize(7.5);doc.setFont('helvetica','normal')}
      if(x.ok){doc.setFillColor(146,208,80);doc.rect(14,y,182,h,'F')}
      doc.setDrawColor(120);doc.setLineWidth(.15);cs.forEach((c,i)=>{doc.rect(X[i],y,L[i],h);c.forEach((s,k)=>doc.text(s,X[i]+1.5,y+3.6+k*3.2))});doc.setDrawColor(0);y+=h;
    }
    doc.setFont('helvetica','bold');doc.setFontSize(9);doc.text('Total: '+money(nfSoma(l)),196,y+5,{align:'right'});y+=11;
  }
  rodape(doc);
  return new File([doc.output('blob')],nfArq()+'.pdf',{type:'application/pdf'});
}
finExporta('#nexp',()=>'nf'+nref+nemp,nfPdf,nfXlsx,nfArq);

// Acumulado: total das notas de cada mês e do ano, por empresa. Emitido = notas marcadas como emitidas.
$('#nvis').addEventListener('click',e=>{const b=e.target.closest('[data-v]');if(b){nvis=b.dataset.v;$('#fq').value='';renderFin()}});
const nfAnoRef=()=>nref.slice(0,4);
// os doze meses de uma empresa; "em aberto" só até o mês atual, porque os próximos ainda não têm nota a emitir
function nfMeses(k){
  let ac=0;
  return MESES.map((nome,i)=>{const ref=nfAnoRef()+'-'+String(i+1).padStart(2,'0'),l=nfConta(nfLinhas(ref,k)),ok=l.filter(x=>x.ok),ab=ref<=curRef()?l.filter(x=>!x.ok):[];
    ac=Math.round((ac+nfSoma(ok))*100)/100;return{nome,n:ok.length,v:Math.round(nfSoma(ok)*100)/100,a:Math.round(nfSoma(ab)*100)/100,ac}});
}
const nfTot=(l,c)=>Math.round(l.reduce((s,m)=>s+m[c],0)*100)/100;
const nfAnos=()=>nfEmps().filter(e=>!nemp||e.k===nemp).map(e=>({...e,l:nfMeses(e.k)}));
const reais=v=>v?money(v):'-';
const NACAB=['Mês','Notas','Emitido','Em aberto','Acumulado'];
const nfAnoLinhas=l=>[...l.map(m=>[m.nome,m.n||'-',reais(m.v),reais(m.a),reais(m.ac)]),['Total de '+nfAnoRef(),nfTot(l,'n'),money(nfTot(l,'v')),money(nfTot(l,'a')),money(nfTot(l,'v'))]];
// todas as empresas lado a lado, só com o que foi emitido
const nfResumo=es=>{const soma=i=>es.reduce((s,e)=>s+e.l[i].v,0),t=es.map(e=>nfTot(e.l,'v'));let ac=0;
  return{cab:['Mês',...es.map(e=>e.curto),'Total do mês','Acumulado'],lin:[...MESES.map((nome,i)=>{ac+=soma(i);return[nome,...es.map(e=>reais(e.l[i].v)),reais(soma(i)),reais(ac)]}),['Total de '+nfAnoRef(),...t.map(money),money(t.reduce((s,v)=>s+v,0)),money(ac)]]}};
function renderNfAno(){
  const y=nfAnoRef(),es=nfAnos(),em=es.reduce((s,e)=>s+nfTot(e.l,'v'),0),ab=es.reduce((s,e)=>s+nfTot(e.l,'a'),0),tem=em>0||ab>0;
  $('#fref b').textContent=y;
  $('#nemp').innerHTML=[{k:'',curto:'Todas'},...nfEmps()].map(({k,curto})=>`<button type="button" data-e="${esc(k)}" class="${k===nemp?'on':''}" aria-pressed="${k===nemp}">${esc(curto)}</button>`).join('');
  $('#nexa').innerHTML=finBotoes(tem?1:0);
  $('#natot').textContent='Acumulado de '+y+': '+money(em)+' emitidos'+(ab?' · '+money(ab)+' em aberto':'');
  const tab=(cab,lin)=>`<div class="nax"><table class="na"><thead><tr>${cab.map(h=>`<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${lin.map(r=>`<tr>${r.map((v,i)=>i?`<td>${esc(v)}</td>`:`<th scope="row">${esc(v)}</th>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const r=nfResumo(es);
  $('#nalist').innerHTML=(es.length>1?`<section class="fg2"><h2>Todas as empresas<small class="nt2">${esc(money(em))}</small></h2>${tab(r.cab,r.lin)}</section>`:'')+
    es.map(e=>`<section class="fg2"><h2>${esc(e.nome)}<button type="button" class="ren" data-np="${esc(e.k)}" aria-label="Imprimir o acumulado de ${esc(e.nome)} em PDF" ${nfTot(e.l,'v')||nfTot(e.l,'a')?'':'disabled'}>Imprimir (PDF)</button><small class="nt2">${esc(money(nfTot(e.l,'v')))}</small>${e.cnpj?`<small class="ncn">CNPJ ${esc(e.cnpj)}</small>`:''}</h2>${tab(NACAB,nfAnoLinhas(e.l))}</section>`).join('');
}
$('#nalist').addEventListener('click',async e=>{
  const b=e.target.closest('[data-np]');if(!b)return;b.disabled=true;
  try{baixar(await nfAnoPdf(b.dataset.np));toast('PDF baixado')}catch(err){console.warn(err);toast('Não foi possível gerar o arquivo',4000)}finally{b.disabled=false}
});
const nfAnoArq=(k=nemp)=>'Acumulado de NF'+nfaSuf(k)+' - '+nfAnoRef();
// uma página por empresa; com todas, a primeira é o resumo
async function nfAnoPdf(k=nemp){
  const{doc,lg}=await novoPDF(),es=nfAnos().filter(e=>!k||e.k===k);let pag=0;
  const folha=(t,sub,cab,lin,L)=>{
    if(pag++)doc.addPage();cabec(doc,lg,'ACUMULADO DE NOTAS FISCAIS');doc.setFont('courier','normal');doc.setFontSize(9);doc.text(nfAnoRef(),105,42,{align:'center'});
    let y=52;doc.setFont('helvetica','bold');doc.setFontSize(12);doc.text(doc.splitTextToSize(t,182)[0],14,y);y+=5;if(sub){doc.setFont('helvetica','normal');doc.setFontSize(9);doc.text(sub,14,y);y+=5}
    const X=L.map((_,i)=>14+L.slice(0,i).reduce((s,w)=>s+w,0)),f=cab.length>7?6.5:cab.length>5?7.5:9;doc.setDrawColor(120);doc.setLineWidth(.15);
    const linha=(r,h,cor,neg)=>{doc.setFont('helvetica',neg?'bold':'normal');doc.setFontSize(f);r.forEach((v,i)=>{if(cor){doc.setFillColor(...cor);doc.rect(X[i],y,L[i],h,'FD')}else doc.rect(X[i],y,L[i],h);
      const s=doc.splitTextToSize(String(v),L[i]-2);s.forEach((z,n)=>{const ty=y+h/2+1.2+(n-(s.length-1)/2)*3.4;i?doc.text(z,X[i]+L[i]-1.5,ty,{align:'right'}):doc.text(z,X[i]+1.5,ty)})});y+=h};
    linha(cab,10,[225,225,225],true);lin.forEach((r,i)=>linha(r,8,i===lin.length-1?[225,225,225]:null,i===lin.length-1));doc.setDrawColor(0);
  };
  if(es.length>1){const r=nfResumo(es),w=156/(r.cab.length-1);folha('TODAS AS EMPRESAS','Notas emitidas',r.cab,r.lin,[26,...r.cab.slice(1).map(()=>w)])}
  for(const e of es)folha(e.nome,e.cnpj?'CNPJ '+e.cnpj:'',NACAB,nfAnoLinhas(e.l),[42,20,40,40,40]);
  rodape(doc);
  return new File([doc.output('blob')],nfAnoArq(k)+'.pdf',{type:'application/pdf'});
}
function nfAnoXlsx(){
  const es=nfAnos(),n=Math.max(5,es.length>1?es.length+3:0),ench=r=>[...r,...Array(n-r.length).fill('')],rows=[ench(['Acumulado de notas fiscais - '+nfAnoRef()])],est=[1];
  const bloco=(t,cab,lin)=>{rows.push(ench(['']),ench([t]),ench(cab));est.push(0,1,2);lin.forEach((r,i)=>{rows.push(ench(r));est.push(i===lin.length-1?2:4)})};
  if(es.length>1){let ac=0;const s=i=>nfTot(es.map(e=>e.l[i]),'v'),t=es.map(e=>nfTot(e.l,'v')),tt=Math.round(t.reduce((x,v)=>x+v,0)*100)/100;
    bloco('Todas as empresas (emitido)',nfResumo(es).cab,[...MESES.map((nome,i)=>{ac=Math.round((ac+s(i))*100)/100;return[nome,...es.map(e=>e.l[i].v),s(i),ac]}),['TOTAL',...t,tt,tt]])}
  for(const e of es)bloco(e.nome+(e.cnpj?' - CNPJ '+e.cnpj:''),NACAB,[...e.l.map(m=>[m.nome,m.n,m.v,m.a,m.ac]),['TOTAL',nfTot(e.l,'n'),nfTot(e.l,'v'),nfTot(e.l,'a'),nfTot(e.l,'v')]]);
  return new File([XL.toXLSX(rows,Array.from({length:n-1},(_,i)=>i+1),{larguras:[28,...Array(n-1).fill(16)],estilos:est})],nfAnoArq()+'.xlsx',{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
finExporta('#nexa',()=>'nfa'+nref+nemp,()=>nfAnoPdf(),nfAnoXlsx,()=>nfAnoArq());

// Acesso Manut Elevador: onde e como buscar o boleto de manutenção de cada condomínio.
//   tipo 'condo' = uma linha do quadro; tipo 'portal' = site e acesso geral de uma empresa, que serve para todos os grupos
let egr='',eed=null,etp='condo',eab=innerWidth>=700; // eab: portais abertos (no celular começam fechados, para o quadro aparecer logo)
const ever=new Set(); // senhas que a pessoa pediu para ver
const aceGrupos=()=>[...new Set(finE.filter(a=>a.tipo==='condo').map(a=>a.grupo))].sort((a,b)=>/^contas/i.test(a)-/^contas/i.test(b)||a.localeCompare(b,'pt-BR'));
const aceLinhas=g=>finE.filter(a=>a.tipo==='condo'&&(!g||a.grupo===g)).sort((a,b)=>(a.vencimento??99)-(b.vencimento??99)||porOrdem(a,b)||a.nome.localeCompare(b.nome,'pt-BR',{numeric:true}));
const acePortais=()=>finE.filter(a=>a.tipo==='portal').sort((a,b)=>!!b.site-!!a.site||a.empresa.localeCompare(b.empresa,'pt-BR'));
async function aceSalva(a,patch){const r={...a,...patch};delete r._local;await S.save('fin_acessos',r)}
const aceSenha=a=>!a.senha?'':`<code>${ever.has(a.id)?esc(a.senha):'••••••'}</code><button type="button" data-f="ver" aria-pressed="${ever.has(a.id)}" aria-label="${ever.has(a.id)?'Esconder':'Mostrar'} a senha de ${esc(a.nome||a.empresa)}">${ever.has(a.id)?'Esconder':'Mostrar'}</button><button type="button" data-f="cs" aria-label="Copiar a senha de ${esc(a.nome||a.empresa)}">Copiar</button>`;
function renderAce(acha){
  const gs=aceGrupos();if(egr&&!gs.includes(egr))egr='';
  $('#eres').innerHTML=['',...gs].map(g=>`<button type="button" data-r="${esc(g)}" class="${g===egr?'on':''}" aria-pressed="${g===egr}">${esc(g||'Todos')} <small>${aceLinhas(g).length}</small></button>`).join('');
  $('#eexp').innerHTML=finBotoes(aceLinhas(egr).length);
  const vis=aceLinhas(egr).filter(a=>acha(a.nome,a.empresa,a.dados||'',a.observacao||'')),ps=acePortais().filter(a=>acha(a.empresa,a.observacao||''));
  $('#elist').innerHTML=(ps.length?`<details class="fg2 epd"${eab||$('#fq').value.trim()?' open':''}><summary>Portais das empresas <small>${ps.length}</small></summary><div class="eps">${ps.map(a=>`<div class="epc" data-id="${esc(a.id)}"><button type="button" class="fn" data-f="ed" title="Editar">${esc(a.empresa)}</button>
${/^https?:\/\//i.test(a.site||'')?`<a href="${esc(a.site)}" target="_blank" rel="noopener noreferrer">Abrir o portal</a>`:a.site?`<p>${esc(a.site)}</p>`:''}
${a.login?`<div class="es"><span>Login: ${esc(a.login)}</span><button type="button" data-f="cl" aria-label="Copiar o login de ${esc(a.empresa)}">Copiar</button></div>`:''}${a.senha?`<div class="es"><span>Senha:</span>${aceSenha(a)}</div>`:''}${a.observacao?`<p>${esc(a.observacao)}</p>`:''}</div>`).join('')}</div></details>`:'')+
  gs.filter(g=>vis.some(a=>a.grupo===g)).map(g=>`<section class="fg2"><h2>${esc(g)}<button type="button" class="ren" data-ren="${esc(g)}" aria-label="Renomear o quadro ${esc(g)}">Renomear</button></h2>
<div class="fh eh"><span>Condomínio</span><span>Empresa</span><span>Venc.</span><span>Valor</span><span>Dados para retirar o boleto</span><span>Senha</span></div>
${vis.filter(a=>a.grupo===g).map(a=>`<div class="fl el" data-id="${esc(a.id)}">
<button type="button" class="fn" data-f="ed" title="Editar">${esc(a.nome)}${a.observacao?`<small>${esc(a.observacao)}</small>`:''}</button>
<div>${esc(a.empresa)}</div><div class="ev">${a.vencimento?`<span class="ek">Dia </span>${a.vencimento}`:''}</div><div class="ev">${a.valor?`<span class="ek">R$ </span>${esc(a.valor)}`:''}</div>
<div class="ed">${esc(a.dados||'')}</div><div class="es">${aceSenha(a)}</div></div>`).join('')}</section>`).join('')||`<div class="empty">${finE.length?'Nada encontrado.':'Nenhum acesso cadastrado. Toque em Importar planilha para trazer todos de uma vez.'}</div>`;
}
$('#eres').addEventListener('click',e=>{const b=e.target.closest('[data-r]');if(b){egr=b.dataset.r;renderFin()}});
$('#elist').addEventListener('click',e=>{
  const m=e.target.closest('summary');if(m){eab=!m.parentElement.open;return}
  const n=e.target.closest('[data-ren]');if(n){openNome(n.dataset.ren,'ace');return}
  const b=e.target.closest('[data-f]');if(!b)return;const k=b.dataset.f,a=finE.find(x=>x.id===b.closest('[data-id]').dataset.id);if(!a)return;
  if(k==='ed')openAce(a,a.tipo);else if(k==='cs')copy(a.senha);else if(k==='cl')copy(a.login);
  else{ever.has(a.id)?ever.delete(a.id):ever.add(a.id);renderFin();const v=$('#elist').querySelector(`[data-id="${CSS.escape(a.id)}"] [data-f=ver]`);if(v)v.focus()}
});
function openAce(a,tipo){
  eed=a;etp=tipo;const x=$('#efrm'),c=tipo==='condo';x.reset();$('#eerr').textContent='';$('#et').textContent=a?(c?a.nome:a.empresa):c?'Novo acesso':'Novo portal de empresa';$('#edel').hidden=!a;
  for(const el of x.querySelectorAll('.ec'))el.hidden=!c;for(const el of x.querySelectorAll('.ep'))el.hidden=c;
  $('#eol').textContent=c?'Observação':'Como retirar o boleto';
  $('#egs').innerHTML=aceGrupos().map(g=>`<option value="${esc(g)}">`).join('');
  $('#ees').innerHTML=[...new Set(finE.map(y=>y.empresa))].sort((p,q)=>p.localeCompare(q,'pt-BR')).map(g=>`<option value="${esc(g)}">`).join('');
  for(const n of ['nome','grupo','empresa','vencimento','valor','dados','site','login','senha','observacao'])x[n].value=a&&a[n]!=null?a[n]:n==='grupo'&&!a?egr:'';
  $('#edlg').showModal();
}
$('#enew').addEventListener('click',()=>openAce(null,'condo'));
$('#epor').addEventListener('click',()=>openAce(null,'portal'));
$('#ec').addEventListener('click',()=>$('#edlg').close());
$('#efrm').addEventListener('submit',async e=>{
  e.preventDefault();const x=e.target,err=$('#eerr'),t=n=>x[n].value.trim()||null,c=etp==='condo',v=t('vencimento'),g=t('grupo');
  if(c&&!t('nome')){err.textContent='Informe o condomínio.';return}
  if(c&&!g){err.textContent='Informe o grupo.';return}
  if(!t('empresa')){err.textContent='Informe a empresa.';return}
  if(c&&v&&!(/^\d+$/.test(v)&&+v>=1&&+v<=31)){err.textContent='O vencimento é um dia de 1 a 31.';return}
  if(!c&&t('site')&&!/^https?:\/\/\S+$/i.test(t('site'))){err.textContent='O site precisa começar com https://';return}
  const r={empresa:t('empresa'),senha:t('senha'),observacao:t('observacao')};
  if(c)Object.assign(r,{nome:t('nome'),grupo:g,vencimento:v?+v:null,valor:t('valor'),dados:t('dados')});else Object.assign(r,{site:t('site'),login:t('login')});
  if(c&&!(eed&&eed.grupo===g))r.ordem=Math.max(0,...finE.filter(y=>y.grupo===g).map(y=>y.ordem||0))+1;
  await aceSalva(eed||{tipo:etp,deleted:false},r);
  $('#edlg').close();await load();finSalvo('Salvo');
});
$('#edel').addEventListener('click',()=>{
  const a=eed;$('#edlg').close();$('#askt').textContent='Excluir este acesso?';$('#askp').textContent=(a.nome?a.nome+' · ':'')+a.empresa+' sai de Acesso Manut Elevador.';
  const d=$('#ask');d.returnValue='';d.showModal();
  // a linha excluída fica no banco: vai sem os dados de acesso
  d.onclose=async()=>{if(d.returnValue!=='y')return;await aceSalva(a,{login:null,senha:null,dados:null,deleted:true});await load();finSalvo('Excluído')};
});

// Importar a planilha: um quadro por aba do arquivo e, embaixo da tabela, as instruções de cada empresa
const aceValor=v=>/^\$?\s*\d+([.,]\d+)?$/.test(v)?Number(v.replace(',','.').replace(/[^\d.]/g,'')).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}):v;
// separa a senha do resto: "senha: x", "login/senha" (quando o título da coluna diz isso) ou o último trecho com @, como a Otis usa
function aceSepara(t,par){
  let m=t.match(/^(.*?)[\s–-]*senha\s*:\s*([^\s,;]+)[,;]?\s*(.*)$/i);if(m)return[[m[1].trim(),m[3].trim()].filter(Boolean).join(' · '),m[2]];
  m=par&&t.match(/^([^\s\/]+)\/([^\s\/]+)$/);if(m)return[m[1],m[2]];
  m=t.match(/^(.*?)[\s–-]*[–-]\s*(\S*@\S+)$/);if(m&&!/^[\w.+-]+@[\w-]+\.[\w.]+$/.test(m[2]))return[m[1].trim(),m[2]];
  return[t.replace(/[\s–-]+$/,''),''];
}
async function aceLe(buf){
  const out=new Map(),limpa=v=>String(v??'').replace(/\s+/g,' ').trim();
  for(const{nome:aba,rows}of await XL.abasXLSX(buf)){
    const n=semAc(aba).toUpperCase(),g=/\bALFA\b/.test(n)?'Grupo Alfa':/\bBETA\b/.test(n)?'Grupo Beta':/CONTAS FIXAS/.test(n)?'Contas fixas':aba.trim().slice(0,40);
    const L=rows.map(r=>r.map(limpa)),h=L.findIndex(r=>/^CONDOMINIO/.test(semAc(r[0]||'').toUpperCase()));if(h<0)continue;
    const tit=L[h].map(x=>semAc(x).toUpperCase()),col=re=>tit.findIndex(x=>re.test(x)),cE=col(/^EMPRESA/),cV=col(/^VENC/),cD=col(/DADOS|LOGIN|SENHA/),cR=col(/^VALOR/);if(cE<0)continue;
    let ordem=0,por=null;
    for(const r of L.slice(h+1)){
      if(r[0]&&r[cE]){
        let[dados,senha]=aceSepara(r[cD]||'',/SENHA/.test(tit[cD]||''));
        const v=parseInt(r[cV],10),obs=r.filter((x,i)=>x&&i&&![cE,cV,cD,cR].includes(i)).join(' · ');
        let k='ace|'+[g,r[0],r[cE]].join('|').toUpperCase();while(out.has(k))k+='+';
        out.set(k,{tipo:'condo',grupo:g,nome:r[0],empresa:r[cE],vencimento:v>=1&&v<=31?v:null,valor:aceValor(r[cR]||'')||null,dados:dados||null,senha:senha||null,observacao:obs||null,ordem:++ordem,deleted:false});
        continue;
      }
      const t=r[0];if(!t)continue;
      const e=t.match(/^([^:]{2,60}):$/);
      if(e){const k='ace|portal|'+e[1].trim().toUpperCase();por=out.get(k);if(por){por=null;continue}por={tipo:'portal',empresa:e[1].trim(),site:null,login:null,senha:null,observacao:null,deleted:false};out.set(k,por);continue}
      if(!por)continue; // aba repetida ou resumo solto antes das instruções
      const u=t.match(/https?:\/\/\S+/i),s=t.match(/senha\s*:\s*(\S+)/i),l=t.match(/(?:login|acesso[^:]*)\s*:\s*(.+?)(?:[\s–-]*senha\s*:.*)?$/i);
      if(u)por.site=u[0];
      else if(s||l){if(s)por.senha=s[1];if(l)por.login=l[1]}
      else por.observacao=(por.observacao?por.observacao+'\n':'')+t;
    }
  }
  return Promise.all([...out].map(async([k,r])=>({id:await detId(k),...r})));
}
$('#eimp').addEventListener('click',()=>{$('#efile').value='';$('#efile').click()});
$('#efile').addEventListener('change',async e=>{
  const f=e.target.files[0];if(!f)return;let l;
  try{l=await aceLe(await f.arrayBuffer())}catch(err){console.warn(err);toast('Não consegui ler esta planilha. Use um arquivo .xlsx.',4000);return}
  if(!l.length){toast('Não achei as colunas CONDOMÍNIO e EMPRESA nesta planilha.',4000);return}
  // o que já está no app fica como está: importar de novo não desfaz o que foi editado aqui
  const novos=l.filter(r=>!finE.some(a=>a.id===r.id)),c=novos.filter(r=>r.tipo==='condo').length,p=novos.length-c,ja=l.length-novos.length;
  if(!novos.length){toast('Tudo desta planilha já está no app.',4000);return}
  $('#askt').textContent='Importar a planilha?';$('#askp').textContent=`Entram ${c} ${c===1?'acesso':'acessos'} de condomínio e ${p} ${p===1?'portal':'portais'} de empresa.${ja?` ${ja} já ${ja===1?'está':'estão'} no app e não ${ja===1?'muda':'mudam'}.`:''}`;
  const d=$('#ask'),ok=$('#askok'),antes=ok.textContent;ok.textContent='Importar';d.returnValue='';d.showModal();
  d.onclose=async()=>{ok.textContent=antes;if(d.returnValue!=='y')return;for(const r of novos)await S.save('fin_acessos',r);await load();finSalvo(novos.length+' importados')};
});

// exportar: as senhas ficam só no app
const aceQuadros=()=>aceGrupos().filter(g=>!egr||g===egr).map(g=>[g,aceLinhas(g)]);
const aceArq=()=>'Acesso Manut Elevador'+(egr?' '+egr.replace(/[\\/:*?"<>|]+/g,'-'):'')+' - '+new Date().toLocaleDateString('sv-SE');
const ACEC=['Condomínio','Empresa','Venc.','Valor','Dados para retirar o boleto','Observação'];
const aceCols=a=>[a.nome,a.empresa,a.vencimento?String(a.vencimento):'',a.valor||'',(a.dados||'')+(a.senha?(a.dados?' ':'')+'(senha no app)':''),a.observacao||''];
function aceXlsx(){
  const v=['','','','',''],rows=[['Acesso Manut Elevador - '+new Date().toLocaleDateString('pt-BR'),...v]],est=[1];
  for(const[g,l]of aceQuadros()){rows.push(['',...v],[g,...v],ACEC);est.push(0,1,2);for(const a of l){rows.push(aceCols(a));est.push(4)}}
  return new File([XL.toXLSX(rows,[],{larguras:[32,26,8,16,46,32],estilos:est})],aceArq()+'.xlsx',{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
async function acePdf(){
  const{doc,lg}=await novoPDF(),L=[42,36,11,21,48,24],X=L.map((_,i)=>14+L.slice(0,i).reduce((s,w)=>s+w,0));let y;
  const topo=()=>{cabec(doc,lg,'ACESSO MANUT ELEVADOR');doc.setFont('courier','normal');doc.setFontSize(9);doc.text(new Date().toLocaleDateString('pt-BR'),105,42,{align:'center'});y=47};
  const cab=t=>{doc.setFont('helvetica','bold');doc.setFontSize(10);doc.setTextColor(0);doc.text(t,14,y+4);y+=6;
    doc.setFillColor(225,225,225);doc.rect(14,y,182,6,'F');doc.setFontSize(7.5);ACEC.forEach((h,i)=>doc.text(h,X[i]+1.5,y+4.2));y+=6;doc.setFont('helvetica','normal')};
  topo();
  for(const[g,l]of aceQuadros()){
    if(y>255){doc.addPage();topo()}
    cab(g+' · '+l.length);
    for(const a of l){
      doc.setFontSize(7.5);doc.setFont('helvetica','normal');
      const c=aceCols(a).map((t,i)=>doc.splitTextToSize(t,L[i]-3)),h=Math.max(...c.map(x=>x.length))*3.2+2.2;
      if(y+h>281){doc.addPage();topo();cab(g+' (continuação)');doc.setFontSize(7.5)}
      doc.setDrawColor(120);doc.setLineWidth(.15);c.forEach((s,i)=>{doc.rect(X[i],y,L[i],h);s.forEach((t,k)=>doc.text(t,X[i]+1.5,y+3.6+k*3.2))});doc.setDrawColor(0);y+=h;
    }
    y+=6;
  }
  rodape(doc);
  return new File([doc.output('blob')],aceArq()+'.pdf',{type:'application/pdf'});
}
finExporta('#eexp',()=>'ace'+egr,acePdf,aceXlsx,aceArq);

// ---------- Setor Administrativo ----------
// Controle de Assembleias, no formato da planilha: o ano inteiro em uma tabela, com edição direto na célula.
// admA: assembleias; admD: quem da equipe cuida de cada condomínio (preenche a coluna Responsável) e o aviso do topo
let dano=null,dgr='',dvis='ass',dmais=false,dpm='',ded=null,dcel=null,dpende=false;
// [campo, título, tipo de edição, largura, dias antes]; tipo 'ok' liga e desliga com um toque
const DCOL=[['nome','CONDOMÍNIOS','',190],['grupo','GRUPO','grupo',70],['data','DATA','date',104],['dia','DIA','',92],['tipo','ASS.','tipo',58],['hora','HORA','time',66],['modalidade','MODALIDADE','lista',116],['local','LOCAL','lista',122],['dupla','DUPLA','lista',146],['responsavel','RESPONSÁVEL','resp',124],['mandato','MANDATO','lista',92],['cert','VENC. CERT. DIGITAL','cert',112],['eleicao','ELEIÇÃO','eleicao',82],['aprovado','APROVAÇÃO SÍNDICO','ok',138],['link','LINK MÚLTIPLA OU JR/FINANCEIRO','lista',130],['elevadores','ELEVADOR','num',88],['minuta','MINUTA EDITAL','ok',80],['edital','ENVIO EDITAL E-MAIL','ok',96,45],['env_elevador','ENVIO ELEVADOR','ok',96,45],['env_conselho','ENVIO CONSELHO FISCAL','ok',96,5],['env_demonst','ENVIO DEMONST.','ok',96,2],['env_lembrete','ENVIO LEMBRETE','ok',96,2],['antec_ago','ANTEC. AGO','lista',104],['antec_age','ANTEC. AGE','lista',122],['observacao','QUEM PRESIDE / OBS.','texto',220]];
const DEXT=['env_conselho','env_demonst','env_lembrete'],DOK=DCOL.filter(c=>c[2]==='ok').map(c=>c[0]);
const dCols=()=>DCOL.filter(c=>dmais||!DEXT.includes(c[0]));
const DOPC={grupo:['Alfa','Beta'],tipo:['AGO','AGE'],eleicao:['','Sim','Não','Ver']};
const DIAS=['DOMINGO','SEGUNDA','TERÇA','QUARTA','QUINTA','SEXTA','SÁBADO'],DIAC=['DOM','SEG','TERÇA','QUARTA','QUINTA','SEXTA','SAB'];
const dSem=d=>new Date(d+'T12:00').getDay(),dBr=d=>d.split('-').reverse().join('/');
const dMenos=(d,n)=>{const x=new Date(d+'T12:00Z');x.setUTCDate(x.getUTCDate()-n);return x.toISOString().slice(0,10)};
const dOrd=(a,b)=>(a.data||'9').localeCompare(b.data||'9')||(a.hora||'').localeCompare(b.hora||'')||a.nome.localeCompare(b.nome,'pt-BR');
// chave para comparar nomes: o cadastro escreve "079 - STELLA MARIS RESIDENCE" e a tabela "STELLA MARIS"
const DGEN=new Set(['CONDOMINIO','ASSOCIACAO','MORADORES','EDIFICIO','RESIDENCIAL','RESIDENCE','DE','DO','DA','DOS','DAS']);
const dN=s=>{const l=semAc(s).toUpperCase().replace(/^\s*\d+\s*-\s*/,'').replace(/\bPRINC\b/g,'PRINCIPE').split(/[^A-Z0-9]+/).filter(Boolean),k=l.filter(x=>!DGEN.has(x));return(k.length?k:l).sort().join('')};
const dCod=s=>(/^\s*(\d+)\s*-/.exec(s)||[])[1]||'';
const dDoAno=y=>admA.filter(a=>a.data?a.data.startsWith(y):y===dIni()).sort(dOrd); // sem data: fim da lista do ano em andamento
// abre no ano da próxima assembleia
const dIni=()=>(admA.filter(a=>a.data&&a.data>=today()).map(a=>a.data).sort()[0]||today()).slice(0,4);
const dAviso=()=>admD.find(a=>a.grupo==='AVISO');
// Responsáveis: o quadro pode se chamar "Grupo 1 - NOME"; na tabela aparece só o nome
const dPessoa=g=>g.replace(/^grupo\s*\d+\s*-\s*/i,'').trim();
const dDes=nome=>admD.find(x=>x.grupo!=='AVISO'&&dN(x.nome)===dN(nome));
// condomínios do cadastro que ainda não estão na lista de Responsáveis, pelo número ou pelo nome (000 é a própria Múltipla)
function dCadFora(){
  const l=admD.filter(a=>a.grupo!=='AVISO'),cod=new Set(l.map(a=>dCod(a.nome)).filter(Boolean)),nom=new Set(l.map(a=>dN(a.nome)));
  return condos.filter(c=>dCod(c.nome)!=='000'&&!cod.has(dCod(c.nome))&&!nom.has(dN(c.nome)));
}
const dResp=nome=>{const d=dDes(nome);return d?dPessoa(d.grupo):null};
const desGrupos=()=>[...new Set(admD.filter(a=>a.grupo!=='AVISO').map(a=>a.grupo))].sort((a,b)=>/^grupo/i.test(b)-/^grupo/i.test(a)||a.localeCompare(b,'pt-BR',{numeric:true}));
const desLinhas=g=>admD.filter(a=>a.grupo===g).sort((a,b)=>porOrdem(a,b)||a.nome.localeCompare(b.nome,'pt-BR',{numeric:true}));
const dQuadro=p=>desGrupos().find(g=>dN(g)===dN(p)||dN(dPessoa(g))===dN(p))||p; // aceita "Nome" ou "Grupo 1 - Nome"
// leva o responsável para a tabela: só de hoje em diante, para não mudar o que já aconteceu
async function dPropaga(nome,pessoa){const k=dN(nome),h=today();for(const a of admA)if(dN(a.nome)===k&&(!a.data||a.data>=h)&&(a.responsavel||null)!==(pessoa||null))await admSalva('adm_assembleias',a,{responsavel:pessoa||null})}
const desFim=g=>Math.max(0,...admD.filter(y=>y.grupo===g).map(y=>y.ordem||0))+1;
// troca feita pela própria tabela: muda na lista de Responsáveis e em todas as assembleias do condomínio
async function dDesigna(nome,pessoa){
  const d=dDes(nome);
  if(!pessoa){if(d)await S.remove('adm_designacoes',d.id);await dPropaga(nome,null);return}
  const g=dQuadro(pessoa);if(!d||d.grupo!==g)await admSalva('adm_designacoes',d||{nome,sindico:null,deleted:false},{grupo:g,ordem:desFim(g)});
  await dPropaga(nome,dPessoa(g));
}
const dCert=a=>a.cert_venc?dBr(a.cert_venc):a.cert_nota||'';
const dVal=(a,k)=>k==='dia'?(a.data?DIAS[dSem(a.data)]:''):k==='cert'?dCert(a):k==='data'?(a.data?dBr(a.data):''):k==='grupo'?a.grupo.toUpperCase():a[k]==null?'':String(a[k]);
async function admSalva(t,a,patch){const r={...a,...patch};delete r._local;await S.save(t,r)}
function dCelula(a,[k,t,tp,,dias],hoje){
  let v=dVal(a,k),cl='';
  if(tp==='ok'){
    const at=!a[k]&&dias&&a.data&&a.data>=hoje&&!(k==='env_elevador'&&a.elevadores===0)&&dMenos(a.data,dias)<hoje;
    v=k==='aprovado'?(a[k]?'OK - APROVADO':'A CONFIRMAR'):a[k]?'OK':at?'até '+dBr(dMenos(a.data,dias)).slice(0,5):'';if(at)cl=' at';
  }
  if(k==='dia')return`<td>${v}</td>`;
  return`<${k==='nome'?'th scope="row"':'td'} class="${cl}"><button type="button" data-k="${k}"${tp==='ok'?` aria-pressed="${!!a[k]}"`:''} aria-label="${esc(t+' de '+a.nome+': '+(v||'vazio'))}">${esc(v)}</button></${k==='nome'?'th':'td'}>`;
}
function renderAdm(){
  // editando uma célula: espera terminar para não perder o que está sendo digitado
  if(dcel){dpende=true;return}
  dpende=false;if(!dano)dano=dIni();
  const imp=dvis==='imp',res=dvis==='res',org=dvis==='org',q=semAc($('#dq').value).trim().toLowerCase(),acha=a=>!q||semAc([a.nome,a.dupla,a.responsavel,a.observacao,a.local].join(' ')).toLowerCase().includes(q);
  for(const b of $('#dvis').children){b.classList.toggle('on',b.dataset.v===dvis);b.setAttribute('aria-pressed',b.dataset.v===dvis)}
  $('#dass').hidden=imp||res||org;$('#dorg').hidden=!org;$('#dq').hidden=org;$('#dimp').hidden=!imp;$('#dres').hidden=!res;$('#dref').hidden=$('#dgr').hidden=res;$('#dq').placeholder=res?'Buscar condomínio, responsável ou síndico':'Buscar condomínio ou responsável';if(res){renderRes(q);return}$('#dref b').textContent=dano;$('#dmais').checked=dmais;
  const l=dDoAno(dano),base=imp?l.filter(a=>a.data&&a.aprovado):l,n=g=>base.filter(a=>!g||a.grupo===g).length;
  $('#dgr').innerHTML=['','Alfa','Beta'].map(g=>`<button type="button" data-r="${g}" class="${g===dgr?'on':''}" aria-pressed="${g===dgr}">${g||'Todos'} <small>${n(g)}</small></button>`).join('');
  if(imp){renderImp(acha);return}
  if(org){renderOrg();return}
  const vis=l.filter(a=>(!dgr||a.grupo===dgr)&&acha(a)),cols=dCols(),hoje=today(),av=dAviso(),falta=dFaltam(),y=+dano-1,ok=l.filter(a=>a.aprovado).length;
  $('#dcop').hidden=!falta.length;$('#dcop').textContent=falta.length?`Copiar ${falta.length} de ${y}`:'';
  $('#dtot').textContent=l.length?`${l.length} em ${dano} · ${ok} ${ok===1?'confirmada':'confirmadas'} · ${l.length-ok} a confirmar`:'';
  const cx=$('#dlist');
  if(!vis.length){cx.innerHTML=`<div class="empty">${l.length?'Nada encontrado.':falta.length?`${dano} ainda está vazio. Toque em "Copiar ${falta.length} de ${y}" para começar com as informações do ano anterior.`:'Nenhuma assembleia em '+dano+'.'}</div>`;return}
  cx.innerHTML=`<table class="dt" style="width:${cols.reduce((s,c)=>s+c[3],0)}px"><colgroup>${cols.map(c=>`<col style="width:${c[3]}px">`).join('')}</colgroup>
<thead><tr><th class="dav" colspan="${cols.length}"><button type="button" data-k="aviso" title="Editar o aviso"><b>ASSEMBLEIAS ${dano}</b>${av?' - '+esc(av.nome):' - toque para escrever um aviso'}</button></th></tr>
<tr>${cols.map(c=>`<th scope="col">${c[1]}${c[4]?`<small>${c[4]} dias antes</small>`:''}</th>`).join('')}</tr></thead>
<tbody>${vis.map(a=>`<tr data-id="${esc(a.id)}" class="m${a.data?a.data.slice(5,7):'00'}${a.aprovado?(a.data&&a.data<hoje?' ft':' ok'):''}">${cols.map(c=>dCelula(a,c,hoje)).join('')}</tr>`).join('')}</tbody></table>`;
}
$('#dvis').addEventListener('click',e=>{const b=e.target.closest('[data-v]');if(b){dvis=b.dataset.v;renderAdm()}});
$('#dq').addEventListener('input',()=>renderAdm());
$('#dref').addEventListener('click',e=>{const b=e.target.closest('[data-mv]');if(!b)return;dano=String(+(dano||dIni())+ +b.dataset.mv);dpm='';renderAdm();$('#dlist').scrollTop=0});
$('#dgr').addEventListener('click',e=>{const b=e.target.closest('[data-r]');if(b){dgr=b.dataset.r;renderAdm()}});
$('#dmais').addEventListener('change',e=>{dmais=e.target.checked;renderAdm()});

// edição na própria célula: Enter ou sair do campo salva, Esc desiste, Tab vai para a próxima
const dFoca=(id,k)=>{const b=$('#dlist').querySelector(`[data-id="${CSS.escape(id)}"] [data-k="${k}"]`);if(b)b.focus()};
$('#dlist').addEventListener('click',async e=>{
  const b=e.target.closest('button[data-k]');if(!b||dcel)return;const k=b.dataset.k;
  if(k==='aviso'){const av=dAviso();dEdita(b,'texto',av?av.nome:'',[],async v=>{if(v)await admSalva('adm_designacoes',av||{id:await detId('adm|aviso'),grupo:'AVISO',deleted:false},{nome:v});else if(av)await S.remove('adm_designacoes',av.id)});return}
  const id=b.closest('[data-id]').dataset.id,a=admA.find(x=>x.id===id);if(!a)return;
  if(k==='nome'){openAss(a);return}
  const tp=DCOL.find(c=>c[0]===k)[2];
  if(tp==='ok'){
    await admSalva('adm_assembleias',a,{[k]:!a[k]});await load();dFoca(id,k);
    if(k==='aprovado')finSalvo(a.nome+(a[k]?': volta a ficar a confirmar':a.data?': confirmada e já está na Impressão da Tabela':': confirmada. Falta a data para entrar na impressão'));return}
  dEdita(b,tp,k==='cert'?dCert(a):k==='grupo'?a.grupo:a[k]==null?'':String(a[k]),tp==='resp'?desGrupos().map(dPessoa):tp==='lista'?[...new Set(admA.map(x=>x[k]).filter(Boolean))].sort((p,q)=>p.localeCompare(q,'pt-BR',{numeric:true})):[],async v=>{
    if(k==='responsavel'){const n=v.trim(),y=admA.find(x=>x.id===id)||a;await dDesigna(a.nome,n);if(y.data&&y.data<today())await admSalva('adm_assembleias',y,{responsavel:n?dPessoa(dQuadro(n)):null});finSalvo(n?a.nome+' agora é de '+dPessoa(dQuadro(n)):a.nome+' ficou sem responsável');return}
    const p=dLe(k,v);if(p)await admSalva('adm_assembleias',admA.find(x=>x.id===id)||a,p)},id,k);
});
// texto digitado -> campos da linha; erro com a explicação quando não serve
function dLe(k,v){
  v=v.trim();
  if(k==='elevadores'){if(v&&!/^\d{1,2}$/.test(v))throw new Error('Elevador: use só o número.');return{elevadores:v?+v:null}}
  if(k==='data'&&v&&!/^20\d\d-/.test(v))throw new Error('Confira o ano da data.');
  if(k==='cert'){const m=v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})$/);if(!m)return{cert_venc:null,cert_nota:v||null};
    const d=(m[3].length===2?'20':'')+m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0'),x=new Date(d+'T12:00Z');if(isNaN(x)||x.toISOString().slice(0,10)!==d)throw new Error('Esta data não existe.');return{cert_venc:d,cert_nota:null}}
  if(k==='hora')return{hora:v?v.slice(0,5):null};
  return{[k]:v||null};
}
function dEdita(b,tp,valor,lista,salva,id,k){
  const sel=DOPC[tp],i=document.createElement(sel?'select':'input');i.className='dce';i.setAttribute('aria-label',b.getAttribute('aria-label')||'Aviso');
  if(sel)i.innerHTML=sel.map(o=>`<option${o===valor?' selected':''}>${o}</option>`).join('');
  else{i.type=tp==='date'||tp==='time'?tp:'text';if(tp==='num')i.inputMode='numeric';if(tp==='cert')i.placeholder='dd/mm/aaaa';i.maxLength=tp==='texto'?300:60;i.autocomplete='off';i.value=valor;
    if(lista.length){$('#dcl').innerHTML=lista.map(o=>`<option value="${esc(o)}">`).join('');i.setAttribute('list','dcl')}}
  b.replaceWith(i);dcel=i;i.focus();if(i.select&&!sel)i.select();
  let fim=false;const acaba=async(grava,passo)=>{
    if(fim)return;fim=true;let mudou=false;
    try{if(grava){if(i.validity&&i.validity.badInput)throw new Error('Confira a data ou a hora.');if(i.value!==valor){await salva(i.value);mudou=true}}}catch(err){toast(err.message||'Não foi possível salvar',3500)}
    dcel=null;if(mudou||dpende)await load();else renderAdm();
    if(id&&passo!==null){const cs=dCols().map(c=>c[0]).filter(c=>c!=='dia');dFoca(id,cs[Math.min(cs.length-1,Math.max(0,cs.indexOf(k)+(passo||0)))])}
  };
  i.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();acaba(true)}else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();acaba(false)}else if(e.key==='Tab'){e.preventDefault();acaba(true,e.shiftKey?-1:1)}});
  if(sel)i.addEventListener('change',()=>acaba(true));
  i.addEventListener('blur',()=>acaba(true,null));
}

// ano novo: copia do anterior as AGOs que ainda não estão nele (AGE é avulsa, não se repete)
function dFaltam(){
  const y=+dano,tem=new Set(admA.filter(a=>a.tipo==='AGO'&&(a.data||'').startsWith(y)).map(a=>dN(a.nome)));
  return admA.filter(a=>a.tipo==='AGO'&&(a.data||'').startsWith(y-1)&&!tem.has(dN(a.nome))).sort(dOrd);
}
$('#dcop').addEventListener('click',()=>{
  const l=dFaltam(),y=dano;if(!l.length)return;
  $('#askt').textContent='Copiar para '+y+'?';$('#askp').textContent=`${l.length===1?'1 AGO':l.length+' AGOs'} de ${y-1} ${l.length===1?'entra':'entram'} em ${y} no mesmo dia e mês, a confirmar e sem os OKs. As AGEs não são copiadas.`;
  const d=$('#ask'),ok=$('#askok');ok.textContent='Copiar';d.returnValue='';d.showModal();
  d.onclose=async()=>{ok.textContent='Excluir';if(d.returnValue!=='y')return;
    for(const a of l){const r={...a,id:await detId('adm|'+a.id+'|'+y),data:y+(a.data.slice(4)==='-02-29'?'-02-28':a.data.slice(4)),responsavel:dResp(a.nome),realizada:false,deleted:false};
      for(const k of DOK)r[k]=false;for(const k of ['_local','created_at','updated_at','updated_by'])delete r[k];await S.save('adm_assembleias',r)}
    await load();finSalvo(l.length+(l.length===1?' copiada':' copiadas')+' para '+y)};
});

const DCP=['nome','grupo','tipo','data','hora','modalidade','local','dupla','responsavel','mandato','eleicao','elevadores','link','antec_ago','antec_age','observacao'];
function openAss(a){
  ded=a;const x=$('#dfrm');x.reset();$('#derr').textContent='';$('#dt2').textContent=a?a.nome:'Nova assembleia';$('#ddel').hidden=!a;
  const lista=(id,k)=>$(id).innerHTML=[...new Set(admA.map(y=>y[k]).filter(Boolean))].sort((p,q)=>p.localeCompare(q,'pt-BR')).map(v=>`<option value="${esc(v)}">`).join('');
  lista('#dln','nome');lista('#dlm','modalidade');lista('#dll','local');lista('#dld','dupla');$('#dlr').innerHTML=desGrupos().map(g=>`<option value="${esc(dPessoa(g))}">`).join('');
  if(a){for(const n of DCP)if(a[n]!=null)x[n].value=a[n];x.cert.value=dCert(a)}else if(dgr)x.grupo.value=dgr;
  $('#ddlg').showModal();
}
$('#dnew').addEventListener('click',()=>openAss(null));
$('#dc').addEventListener('click',()=>$('#ddlg').close());
$('#dfrm').addEventListener('submit',async e=>{
  e.preventDefault();const x=e.target,err=$('#derr');let r={};for(const n of DCP)r[n]=x[n].value.trim()||null;
  if(!r.nome){err.textContent='Informe o condomínio.';return}
  if(x.data.validity.badInput||x.hora.validity.badInput){err.textContent='Confira a data e a hora.';return}
  try{for(const k of ['data','hora','elevadores','cert'])Object.assign(r,dLe(k,x[k].value))}catch(e2){err.textContent=e2.message;return}
  // o responsável vem da lista de Responsáveis; trocar aqui muda lá também
  const pes=r.responsavel,muda=ded?(pes||null)!==(ded.responsavel||null):!!pes&&pes!==dResp(r.nome);r.responsavel=pes?dPessoa(dQuadro(pes)):ded?null:dResp(r.nome);
  const novo=!ded;await admSalva('adm_assembleias',ded||{realizada:false,deleted:false,...Object.fromEntries(DOK.map(k=>[k,false]))},r);
  if(muda)await dDesigna(r.nome,pes);
  $('#ddlg').close();if(novo&&r.data)dano=r.data.slice(0,4);await load();finSalvo('Salvo');
});
$('#ddel').addEventListener('click',()=>{const a=ded;$('#ddlg').close();$('#askt').textContent='Excluir a assembleia?';$('#askp').textContent=a.nome+(a.data?' ('+dBr(a.data)+')':'')+' sai do controle.';
  const d=$('#ask');d.returnValue='';d.showModal();d.onclose=async()=>{if(d.returnValue!=='y')return;await S.remove('adm_assembleias',a.id);await load();finSalvo('Excluído')}});

// Responsáveis: um quadro por pessoa, como na aba Designação da planilha
function renderRes(q){
  const acha=(...t)=>!q||semAc(t.join(' ')).toLowerCase().includes(q),tem=new Set(admD.filter(a=>a.grupo!=='AVISO').map(a=>dN(a.nome))),sem=new Map();
  for(const a of [...admA].sort((x,y)=>x.nome.localeCompare(y.nome,'pt-BR')))if(!tem.has(dN(a.nome))&&acha(a.nome,'sem responsável'))sem.set(dN(a.nome),a.nome);
  for(const c of dCadFora())if(!sem.has(dN(c.nome))&&acha(c.nome,'sem responsável'))sem.set(dN(c.nome),c.nome);
  const gs=desGrupos().map((g,i)=>[g,desLinhas(g).filter(a=>acha(a.nome,a.sindico||'',g)),i]).filter(x=>x[1].length);
  $('#gdl').innerHTML=(sem.size?`<section class="gs"><h2>Sem responsável <small>${sem.size}</small></h2><div>${[...sem.values()].map(n=>`<button type="button" data-n="${esc(n)}">${esc(n)}</button>`).join('')}</div></section>`:'')+
  `<div class="gq">${gs.map(([g,l,i])=>`<table class="gt g${i%5}"><thead><tr><th scope="col"><button type="button" data-ren="${esc(g)}" title="Trocar o nome" aria-label="Trocar o nome de ${esc(g)}">${esc(g)} <small>${l.length}</small></button></th><th scope="col">Síndico</th></tr></thead><tbody>${l.map(a=>`<tr><td><button type="button" data-id="${esc(a.id)}">${esc(a.nome)}</button></td><td>${esc(a.sindico||'')}</td></tr>`).join('')}</tbody></table>`).join('')}</div>`;
  if(!gs.length&&!sem.size)$('#gdl').innerHTML=`<div class="empty">${q?'Nada encontrado.':'Nenhum responsável cadastrado.'}</div>`;
}
let gded=null;
function openDes(a,nome){
  gded=a;const x=$('#gdfrm');x.reset();$('#gderr').textContent='';$('#gdt').textContent=a?a.nome:nome||'Novo condomínio';$('#gddel').hidden=!a;
  $('#gdn').innerHTML=[...new Map([...dCadFora(),...admA].map(y=>[dN(y.nome),y.nome])).values()].sort((p,q)=>p.localeCompare(q,'pt-BR')).map(n=>`<option value="${esc(n)}">`).join('');
  $('#gdp').innerHTML=desGrupos().map(g=>`<option value="${esc(dPessoa(g))}">`).join('');
  x.nome.value=a?a.nome:nome||'';x.pessoa.value=a?dPessoa(a.grupo):'';x.sindico.value=a&&a.sindico||'';$('#gddlg').showModal();
}
$('#gdl').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;b.dataset.ren?openNome(b.dataset.ren,'res'):openDes(b.dataset.id?admD.find(a=>a.id===b.dataset.id):null,b.dataset.n)});
$('#gdnew').addEventListener('click',()=>openDes(null));
$('#gdc').addEventListener('click',()=>$('#gddlg').close());
$('#gdfrm').addEventListener('submit',async e=>{
  e.preventDefault();const x=e.target,nome=x.nome.value.trim(),pes=x.pessoa.value.trim(),err=$('#gderr');
  if(!dN(nome)){err.textContent='Informe o condomínio.';return}
  if(!pes){err.textContent='Informe o responsável.';return}
  const ja=dDes(nome);if(ja&&(!gded||ja.id!==gded.id)){err.textContent=ja.nome+' já está com '+dPessoa(ja.grupo)+'. Toque nele na lista para trocar.';return}
  const g=dQuadro(pes),velho=gded&&dN(gded.nome)!==dN(nome)?gded.nome:null;
  await admSalva('adm_designacoes',gded||{deleted:false},{nome,sindico:x.sindico.value.trim()||null,grupo:g,ordem:gded&&gded.grupo===g?gded.ordem:desFim(g)});
  if(velho)await dPropaga(velho,null);await dPropaga(nome,dPessoa(g));
  $('#gddlg').close();await load();finSalvo('Salvo. A tabela já está atualizada');
});
$('#gddel').addEventListener('click',()=>{const a=gded;$('#gddlg').close();$('#askt').textContent='Excluir da lista?';$('#askp').textContent=a.nome+' fica sem responsável nas assembleias de hoje em diante.';
  const d=$('#ask');d.returnValue='';d.showModal();d.onclose=async()=>{if(d.returnValue!=='y')return;await dDesigna(a.nome,null);await load();finSalvo('Excluído')}});

// Impressão da Tabela: cronograma das confirmadas, por mês e time, em ordem de data
const DIMP=['CONDOMÍNIO','DATA','DIA','*','LOCAL','HORA','TIPO','RESP.'];
const dConf=()=>dDoAno(dano).filter(a=>a.data&&a.aprovado&&(!dgr||a.grupo===dgr));
const dBlocos=l=>{const m=new Map();for(const r of [...new Set(l.map(a=>a.data.slice(0,7)))])for(const g of ['Alfa','Beta']){const x=l.filter(a=>a.data.startsWith(r)&&a.grupo===g);if(x.length)m.set('ASSEMBLEIAS '+refName(r).replace('/',' ').toUpperCase()+' - TIME '+g.toUpperCase(),x)}return[...m]};
const dLinha=a=>[a.nome,dBr(a.data),DIAC[dSem(a.data)],a.local||'**',a.modalidade||'',a.hora||'',a.tipo,a.dupla||a.responsavel||''];
const dSai=()=>dBlocos(dConf().filter(a=>!dpm||a.data.slice(0,7)===dpm));
function renderImp(acha){
  const l=dConf(),ms=[...new Set(l.map(a=>a.data.slice(0,7)))];if(dpm&&!ms.includes(dpm))dpm='';
  $('#dpm').innerHTML='<option value="">Todos os meses</option>'+ms.map(r=>`<option value="${r}"${r===dpm?' selected':''}>${refName(r)}</option>`).join('');
  $('#dexp [data-x=comp]').hidden=!podeComp;for(const b of $('#dexp').querySelectorAll('button'))b.disabled=!l.length;
  const bs=dBlocos(l.filter(a=>(!dpm||a.data.slice(0,7)===dpm)&&acha(a)));
  $('#dilist').innerHTML=bs.map(([t,x])=>`<div class="dic"><table class="di"><caption>${t}</caption><thead><tr>${DIMP.map(h=>`<th scope="col">${h==='*'?'<span aria-label="Onde">*</span>':h}</th>`).join('')}</tr></thead><tbody>${x.map(a=>`<tr>${dLinha(a).map(v=>`<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`).join('')||`<div class="empty">${l.length?'Nada encontrado.':'Nenhuma assembleia confirmada em '+dano+'. Toque em "A CONFIRMAR", na coluna Aprovação Síndico, e ela entra aqui.'}</div>`;
}
$('#dpm').addEventListener('change',e=>{dpm=e.target.value;renderAdm()});
const dArq=()=>(dpm?refName(dpm).replace('/',' '):dano)+(dgr?' - Time '+dgr:'');
async function tabelaPdf(){
  const{doc,lg}=await novoPDF(),L=[43,19,16,25,23,12,10,34],X=[];let y;L.forEach((w,i)=>X[i]=14+L.slice(0,i).reduce((s,v)=>s+v,0));
  const topo=()=>{cabec(doc,lg,'ASSEMBLEIAS');y=43};
  const cab=t=>{doc.setFillColor(32,56,100);doc.rect(14,y,182,9,'F');doc.setTextColor(255);doc.setFont('helvetica','normal');doc.setFontSize(14.5);doc.text(t,105,y+6.4,{align:'center'});y+=9;
    doc.setFillColor(68,114,196);doc.rect(14,y,182,5.8,'F');grade(y,5.8);doc.setTextColor(0);doc.setFontSize(9);DIMP.forEach((h,i)=>i?doc.text(h,X[i]+L[i]/2,y+4.2,{align:'center'}):doc.text(h,X[i]+1.5,y+4.2));y+=5.8};
  // linhas brancas entre as células e faixas azuis, como a tabela do Excel
  const grade=(y,h)=>{doc.setDrawColor(255);doc.setLineWidth(.3);doc.line(14,y,196,y);X.slice(1).forEach(x=>doc.line(x,y,x,y+h));doc.setDrawColor(0)};
  const bs=dSai();if(!bs.length)throw new Error('Nenhuma assembleia confirmada para imprimir.');
  topo();
  for(const[t,l]of bs){
    if(y+30>281){doc.addPage();topo()}
    cab(t);
    for(const[n,a]of l.entries()){
      doc.setFontSize(8.5);doc.setFont('helvetica','bold');
      const c=dLinha(a).map((s,i)=>doc.splitTextToSize(s,L[i]-1.5)),h=Math.max(...c.map(z=>z.length))*3.6+2.2;
      if(y+h>281){doc.addPage();topo();cab(t+' (cont.)');doc.setFontSize(8.5);doc.setFont('helvetica','bold')}
      doc.setFillColor(...(n%2?[217,226,243]:[180,198,231]));doc.rect(14,y,182,h,'F');grade(y,h);
      doc.setTextColor(47,85,151);c.forEach((s,i)=>s.forEach((z,k)=>i?doc.text(z,X[i]+L[i]/2,y+3.9+k*3.6,{align:'center'}):doc.text(z,X[i]+1.5,y+3.9+k*3.6)));
      doc.setTextColor(0);y+=h;
    }
    y+=8;
  }
  rodape(doc);
  return new File([doc.output('blob')],'Assembleias - '+dArq()+'.pdf',{type:'application/pdf'});
}
function assXlsx(){
  const v=DCOL.slice(1).map(()=>''),l=dDoAno(dano).filter(a=>!dgr||a.grupo===dgr),rows=[['ASSEMBLEIAS '+dano+(dAviso()?' - '+dAviso().nome:''),...v],DCOL.map(c=>c[1])],est=[1,2];
  for(const a of l){rows.push(DCOL.map(([k,,tp])=>tp==='ok'?(k==='aprovado'?(a[k]?'OK - APROVADO':'A CONFIRMAR'):a[k]?'OK':''):dVal(a,k)));est.push(a.aprovado?3:4)}
  return new File([XL.toXLSX(rows,[],{larguras:DCOL.map(c=>Math.round(c[3]/7)),estilos:est})],'Controle de Assembleias - '+dano+(dgr?' - Time '+dgr:'')+'.xlsx',{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
// Organização: folha da planilha para imprimir e preencher à mão; em branco, ou com condomínio e data de um mês
const DORG=[['CONDOMÍNIO','',23],['DATA','',20],['MINUTA ATA','45 dias antes',17],['CONFERIR ENVIO EDITAL E-MAIL','45 dias antes',21],['CONFERIR ENVIO ELEVADOR','45 dias antes',17],['CONFERIR APROV. CONSELHO FISCAL','5 dias antes',23],['ENVIO DO LINK PARA SÍNDICO','4 dias antes',16],['ENVIO LEMBRETE COM DEMONSTRATIVO','4 dias antes',23],['APROV. CONTAS','',14],['PREVISÃO ORÇ.','',13],['ATA POR E-MAIL','',12],['ATUALIZAR GESTÃO','',15]];
const DOLIN=25; // linhas da folha na planilha
let dom='';
const dOrg=()=>{const l=dom?dDoAno(dano).filter(a=>a.data&&a.data.startsWith(dom)&&(!dgr||a.grupo===dgr)).map(a=>[a.nome,dBr(a.data)]):[];while(l.length<DOLIN)l.push(['','']);return l};
function renderOrg(){
  const ms=[...new Set(dDoAno(dano).filter(a=>a.data).map(a=>a.data.slice(0,7)))];if(dom.length>4?!ms.includes(dom):dom&&dom!==dano)dom='';
  $('#dgr').hidden=!dom;$('#oexp .comp').hidden=!podeComp;
  $('#dom').innerHTML='<option value="">Em branco</option>'+(ms.length?`<option value="${dano}">Assembleias de ${dano}</option>`:'')+ms.map(r=>`<option value="${r}">${refName(r)}</option>`).join('');$('#dom').value=dom;
  $('#dolist').innerHTML=`<div class="dic"><table class="do"><colgroup>${DORG.map(c=>`<col style="width:${c[2]}%">`).join('')}</colgroup><thead><tr>${DORG.map(([,d])=>`<td class="${d.startsWith('45')?'az':'vm'}">${d}</td>`).join('')}</tr><tr>${DORG.map(([t])=>`<th scope="col">${t}</th>`).join('')}</tr></thead><tbody>${dOrg().map(r=>`<tr>${DORG.map((_,i)=>`<td>${esc(r[i]||'')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
$('#dom').addEventListener('change',e=>{dom=e.target.value;renderAdm()});
const doArq=()=>'Organizacao das assembleias'+(dom?' - '+(dom.length>4?refName(dom).replace('/',' '):dom)+(dgr?' - Time '+dgr:''):'');
async function orgPdf(){
  await novoPDF();const doc=new jspdf.jsPDF({unit:'mm',format:'a4',orientation:'landscape'}),som=DORG.reduce((s,c)=>s+c[2],0),L=DORG.map(c=>c[2]*277/som),X=L.map((_,i)=>10+L.slice(0,i).reduce((s,w)=>s+w,0)),l=dOrg(),H=6.8;let y;
  const topo=()=>{y=14;doc.setFont('helvetica','bold');doc.setFontSize(9);DORG.forEach(([,d],i)=>{if(d){doc.setTextColor(...(d.startsWith('45')?[0,0,255]:[192,0,0]));doc.text(d,X[i]+L[i]/2,y,{align:'center'})}});y+=2;
    doc.setDrawColor(0);doc.setLineWidth(.2);doc.setTextColor(255);doc.setFontSize(7.5);
    DORG.forEach(([t],i)=>{doc.setFillColor(91,155,213);doc.rect(X[i],y,L[i],12,'FD');const s=doc.splitTextToSize(t,L[i]-2);s.forEach((z,k)=>doc.text(z,X[i]+L[i]/2,y+7+(k-(s.length-1)/2)*3.1,{align:'center'}))});y+=12;doc.setTextColor(0)};
  topo();
  for(const r of l){
    if(y+H>200){doc.addPage();topo()}
    doc.setFillColor(255,230,153);DORG.forEach((_,i)=>doc.rect(X[i],y,L[i],H,'FD'));
    if(r[0]){let f=8;doc.setFontSize(f);while(doc.getTextWidth(r[0])>L[0]-2&&f>5)doc.setFontSize(f-=.5);doc.text(r[0],X[0]+1,y+4.5);doc.setFontSize(8);doc.text(r[1],X[1]+L[1]/2,y+4.5,{align:'center'})}
    y+=H;
  }
  return new File([doc.output('blob')],doArq()+'.pdf',{type:'application/pdf'});
}
function orgXlsx(){
  const l=dOrg(),v=DORG.map(()=>'');
  return new File([XL.toXLSX([DORG.map(c=>c[1]),DORG.map(c=>c[0]),...l.map(r=>v.map((_,i)=>r[i]||''))],[],{larguras:DORG.map(c=>c[2]),estilos:[DORG.map(c=>c[1].startsWith('45')?6:7),5,...l.map(()=>8)],alturas:[19,37,...l.map(()=>20)]})],doArq()+'.xlsx',{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
$('#dexp .comp').innerHTML=$('#oexp .comp').innerHTML=ICO_COMP;
const dSaida=async e=>{
  const b=e.target.closest('[data-x]');if(!b)return;const k=b.dataset.x;b.disabled=true;
  try{
    if(k==='comp')await compartilhar([await tabelaPdf()],'ass'+dano+dpm+dgr+admA.map(a=>a.updated_at||a._local||'').sort().pop(),'Assembleias');
    else if(k==='orgc')await compartilhar([await orgPdf()],'org'+dano+dom+dgr+admA.map(a=>a.updated_at||a._local||'').sort().pop(),'Organização das assembleias');
    else{baixar(k==='tab'?await tabelaPdf():k==='org'?await orgPdf():k==='orgx'?orgXlsx():assXlsx());toast(k.startsWith('xls')||k==='orgx'?'Planilha baixada':'PDF baixado')}
  }catch(err){console.warn(err);toast(err.message||'Não foi possível gerar o arquivo',4000)}
  finally{b.disabled=false}
};
$('#dexp').addEventListener('click',dSaida);$('#oexp').addEventListener('click',dSaida);$('#dxls').addEventListener('click',dSaida);

// Status de sincronização no topo
async function showSync(){
  const s=await S.status(),el=$('#sync');
  el.classList.toggle('off',!s.online||!!s.error);
  el.textContent=!s.online?(s.pending?`Sem internet · ${s.pending} para enviar`:'Sem internet'):
    s.syncing?'Sincronizando...':s.error?'Erro ao sincronizar':s.pending?`${s.pending} para enviar`:'Tudo salvo na nuvem';
  el.title=s.error||(s.lastSync?'Última sincronização: '+new Date(s.lastSync).toLocaleString('pt-BR'):'');
}
let prevSyncing=false;
S.on(()=>{
  const b=S.busy();if(prevSyncing&&!b)load();
  prevSyncing=b;showSync();
});

// Login, cadastro e aprovação
let modo='entrar',me=null,novaSenha=S.link==='senha';
const MODOS={
  entrar:['Entrar','Use seu e-mail e senha.','Entrar','Criar conta'],
  criar:['Criar conta','Depois de criar, o administrador aprova seu acesso.','Criar conta','Já tenho conta'],
  senha:['Recuperar senha','Digite seu e-mail. Enviaremos um link para você criar uma nova senha.','Enviar link','Voltar']
};
function setMode(m){
  modo=m;const f=$('#lf'),[t,x,go,sw]=MODOS[m];
  $('#lerr').textContent=$('#lok').textContent='';
  $('#lt').textContent=t;$('#lm').textContent=x;$('#lgo').textContent=go;$('#lsw').textContent=sw;
  $('#l1').hidden=f.pass.disabled=m==='senha';$('#l2').hidden=m!=='criar';$('#lfg').hidden=m!=='entrar';
  f.pass.autocomplete=m==='criar'?'new-password':'current-password';
}
$('#lsw').addEventListener('click',()=>setMode(modo==='entrar'?'criar':'entrar'));
$('#lfg').addEventListener('click',()=>{setMode('senha');$('#lf').email.focus()});
if(S.link==='vencido')$('#lerr').textContent='Este link venceu ou já foi usado. Se precisar, peça outro em "Esqueci a senha".';

// Envia o link de nova senha. Devolve a mensagem de erro, ou vazio se deu certo.
async function pedeSenha(email){
  if(!navigator.onLine)return'Para recuperar a senha é preciso internet.';
  const{error}=await S.sb.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});
  if(!error)return'';
  if(/security purposes/i.test(error.message))return'Você acabou de pedir um link. Espere um minuto e tente de novo.';
  if(/rate limit/i.test(error.message))return'Muitos pedidos em pouco tempo. Tente de novo daqui a uma hora.';
  if(/invalid/i.test(error.message)&&!/authorized/i.test(error.message))return'E-mail inválido.';
  return'Não foi possível enviar o e-mail agora. Tente mais tarde ou fale com a Múltipla: (47) 3268-1951.';
}
$('#nf').addEventListener('submit',async e=>{
  e.preventDefault();const f=e.target,err=$('#nerr'),b=$('#ngo');err.textContent='';
  if(f.p1.value!==f.p2.value){err.textContent='As senhas não conferem.';return}
  if(!navigator.onLine){err.textContent='Para trocar a senha é preciso internet.';return}
  b.disabled=true;
  const{data,error}=await S.sb.auth.updateUser({password:f.p1.value});b.disabled=false;
  if(error){err.textContent=/different/i.test(error.message)?'A nova senha precisa ser diferente da atual.':/password/i.test(error.message)?'Senha fraca. Use uma senha maior, com letras e números.':/session|expired|jwt/i.test(error.message)?'O link venceu. Feche esta tela, abra o app e peça outro em "Esqueci a senha".':'Não foi possível salvar agora. Tente de novo.';return}
  f.reset();novaSenha=false;
  // o aparelho estava com os dados de outra pessoa: começa limpo
  const ant=JSON.parse(localStorage.getItem('ms.me')||'null');
  if(ant&&ant.id!==data.user.id&&!(await S.pending())){localStorage.removeItem('ms.me');localStorage.removeItem('ms.perm');await S.clearLocal()}
  toast('Senha trocada.');
  const{data:{session}}=await S.sb.auth.getSession();showApp(session);
});
function screen(n){for(const id of ['login','nova','comp','wait','app'])$('#'+id).hidden=id!==n;const on=n==='app';for(const id of ['who','nav','menub','sec'])$('#'+id).hidden=!on;document.body.classList.toggle('comnav',on);if(!on)menu(false)}

async function checkMe(session){
  const cached=JSON.parse(localStorage.getItem('ms.me')||'null');
  if(!navigator.onLine&&cached&&cached.id===session.user.id)return cached;
  const{data,error}=await S.sb.rpc('meu_acesso');
  if(error)return cached&&cached.id===session.user.id?cached:{id:session.user.id,aprovado:false,falhou:true};
  const d=data||{},r={...d,id:session.user.id,aprovado:!!d.aprovado,admin:!!d.admin,nome:d.nome||session.user.email||'',funcao:d.funcao||'',semNome:!d.nome};
  localStorage.setItem('ms.me',JSON.stringify(r));return r;
}
async function showApp(session){
  if(!session)session=S.savedSession(); // sem internet e com o login vencido: segue com o que está no aparelho
  if(!session){novaSenha=false;screen('login');return}
  if(novaSenha){$('#ne').textContent='Conta: '+session.user.email;$('#nu').value=session.user.email;screen('nova');return}
  me=await checkMe(session);
  if(!me.aprovado){
    // conta nova: nome, função e local de trabalho antes de esperar a aprovação
    if(!me.falhou&&!me.perfil&&(me.semNome||!me.funcao||!me.local_id)){
      if(!$('#comp').hidden)return; // já está preenchendo
      const f=$('#cf');f.nome.value=me.semNome?'':me.nome;f.funcao.value=me.funcao;
      screen('comp');await carregaLocais();f.local.innerHTML=opLocais(me.local_id);return;
    }
    screen('wait');return;
  }
  screen('app');$('#teamb').hidden=!me.admin&&!me.gestor;aplicaPerm();
  // mudou a lista de condomínios liberados: baixa tudo de novo
  // (ou ganhou/perdeu o Financeiro: quem perdeu não fica com os dados no aparelho)
  const sig=JSON.stringify(me.admin?null:me.condos)+minhasAbas().filter(setor).map(t=>'+'+t).join('');
  if(localStorage.getItem('ms.perm')!==sig&&navigator.onLine){localStorage.setItem('ms.perm',sig);await load();showSync();await S.resync();await load();return}
  localStorage.setItem('ms.perm',sig);
  await load();showSync();S.sync();
}
$('#lf').addEventListener('submit',async e=>{
  e.preventDefault();const f=e.target,err=$('#lerr');err.textContent=$('#lok').textContent='';
  if(modo==='senha'){
    const b=$('#lgo');b.disabled=true;err.textContent=await pedeSenha(f.email.value.trim());b.disabled=false;
    if(!err.textContent)$('#lok').textContent='Se este e-mail tiver conta, o link chega em alguns minutos. Confira também a caixa de spam.';
    return;
  }
  if(!navigator.onLine){err.textContent='Para entrar pela primeira vez é preciso internet.';return}
  const email=f.email.value.trim(),password=f.pass.value;
  if(password.length<6){err.textContent='A senha precisa ter pelo menos 6 caracteres.';return}
  if(modo==='criar'){
    if(password!==f.pass2.value){err.textContent='As senhas não conferem.';return}
    const{data,error}=await S.sb.auth.signUp({email,password,options:{emailRedirectTo:location.origin+location.pathname}});
    if(error){err.textContent=/registered/i.test(error.message)?'Este e-mail já tem conta. Use "Já tenho conta".':/rate limit/i.test(error.message)?'Muitos cadastros em pouco tempo. Tente de novo daqui a alguns minutos.':/password/i.test(error.message)?'Senha fraca. Use pelo menos 6 caracteres.':/invalid/i.test(error.message)?'E-mail inválido.':error.message;return}
    if(!data.session){setMode('entrar');$('#lok').textContent='Conta criada. Abra o e-mail de confirmação que enviamos e depois entre aqui.'}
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
// Empresa/condomínio: a lista traz só os nomes e exige login
let locais=[];
async function carregaLocais(){const{data}=await S.sb.rpc('locais');if(data){const n=x=>/^\d/.test(x.nome);locais=data.sort((a,b)=>n(a)-n(b)||a.nome.localeCompare(b.nome,'pt-BR'))}}
const opLocais=sel=>'<option value="">Escolha</option>'+locais.map(l=>`<option value="${esc(l.id)}"${l.id===sel?' selected':''}>${esc(l.nome)}</option>`).join('');
// Devolve a mensagem de erro, ou vazio se salvou. Função e local vão nulos quando a pessoa não pode mudar.
async function salvaDados(nome,funcao,local){
  if(!nome.includes(' '))return'Digite seu nome completo.';
  if(funcao==='')return'Escolha sua função.';
  if(local==='')return'Escolha a empresa ou o condomínio onde você trabalha.';
  if(!navigator.onLine)return'Para salvar é preciso internet.';
  const{error}=await S.sb.rpc('salvar_meus_dados',{p_nome:nome,p_funcao:funcao,p_local:local});
  return error?'Não foi possível salvar agora. Tente de novo.':'';
}
const limpaNome=v=>v.trim().replace(/\s+/g,' ');
$('#cf').addEventListener('submit',async e=>{
  e.preventDefault();const f=e.target,b=$('#cgo');b.disabled=true;
  const m=await salvaDados(limpaNome(f.nome.value),f.funcao.value,f.local.value);b.disabled=false;$('#cerr').textContent=m;
  if(!m){const{data:{session}}=await S.sb.auth.getSession();showApp(session)}
});
$('#cout').addEventListener('click',logout);
// Minha conta: dados da pessoa, nova senha e exclusão da própria conta (exigência da Google Play)
const FUNCOES={sindico:'Síndico(a)',administrador:'Administrador(a)',colaborador:'Colaborador(a)'};
// Com perfil, função e local valem acesso: só quem dá permissões muda
function contaDados(){
  const f=$('#contaf'),l=$('#contal'),m=me||{},preso=!!m.perfil&&!m.admin;
  for(const o of f.querySelectorAll('[data-x]'))o.remove();
  const fixo=m.admin?'Adm Master':m.perfil;
  if(fixo){f.insertAdjacentHTML('beforeend',`<option data-x value="*">${esc(fixo)}</option>`);f.value='*'}else f.value=m.funcao||'';
  f.disabled=!!fixo;l.disabled=true;l.innerHTML=`<option value="${esc(m.local_id||'')}">${esc(m.local||'Escolha')}</option>`;
  $('#contapf').textContent=preso?'Para mudar a função, a empresa ou o condomínio, fale com quem dá as permissões.':'O e-mail é o do seu cadastro.';
  if(!preso)carregaLocais().then(()=>{if(locais.length){l.innerHTML=opLocais(m.local_id);l.disabled=false}});
}
async function abreConta(){
  const s=S.savedSession(),n=await S.pending();
  const em=s?s.user.email:'';
  $('#contae').value=em;$('#contan').value=me&&me.nome!==em?me.nome||'':'';contaDados();
  for(const id of ['contaperr','contarerr','contarok'])$('#'+id).textContent='';
  $('#contac').value='';$('#contax').disabled=true;$('#contaerr').textContent='';
  $('#contap').hidden=!n;$('#contap').textContent='Há dados neste aparelho que ainda não foram enviados. Se excluir agora, eles serão perdidos.';
  $('#conta').showModal();
}
$('#contab').addEventListener('click',abreConta);
$('#wconta').addEventListener('click',abreConta);
$('#contan').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('#contas').click()}});
$('#contas').addEventListener('click',async()=>{
  const err=$('#contaperr'),b=$('#contas'),nome=limpaNome($('#contan').value),fs=$('#contaf'),ls=$('#contal');
  b.disabled=true;err.textContent=await salvaDados(nome,fs.disabled?null:fs.value,ls.disabled?null:ls.value);b.disabled=false;
  if(err.textContent)return;
  Object.assign(me,{nome,semNome:false},fs.disabled?{}:{funcao:fs.value},ls.disabled?{}:{local_id:ls.value,local:ls.selectedOptions[0].textContent});
  localStorage.setItem('ms.me',JSON.stringify(me));$('#contan').value=nome;toast('Dados salvos.');
});
$('#contar').addEventListener('click',async()=>{
  const b=$('#contar'),em=$('#contae').value;$('#contarok').textContent='';b.disabled=true;
  const m=await pedeSenha(em);b.disabled=false;$('#contarerr').textContent=m;
  if(!m)$('#contarok').textContent='Link enviado para '+em+'. Confira também a caixa de spam.';
});
$('#contac').addEventListener('input',()=>{$('#contax').disabled=$('#contac').value.trim().toUpperCase()!=='EXCLUIR'});
$('#contac').addEventListener('keydown',e=>{if(e.key==='Enter')e.preventDefault()});
$('#contax').addEventListener('click',async()=>{
  const err=$('#contaerr'),b=$('#contax');err.textContent='';
  if(!navigator.onLine){err.textContent='Para excluir a conta é preciso internet.';return}
  b.disabled=true;
  const{error}=await S.sb.rpc('excluir_minha_conta');
  if(error){b.disabled=false;err.textContent=/ultimo_admin/.test(error.message)?'Você é o único administrador. Antes de excluir, outra pessoa precisa ser administradora.':'Não foi possível excluir agora. Tente de novo.';return}
  await S.sb.auth.signOut({scope:'local'});for(const k of ['ms.me','ms.perm'])localStorage.removeItem(k);await S.clearLocal();location.reload();
});
$('#logout').addEventListener('click',logout);
$('#wout').addEventListener('click',logout);
$('#wre').addEventListener('click',async()=>{const{data:{session}}=await S.sb.auth.getSession();showApp(session)});
S.sb.auth.onAuthStateChange((ev,session)=>{ if(ev==='SIGNED_IN'||ev==='SIGNED_OUT'||ev==='INITIAL_SESSION')setTimeout(()=>showApp(session)) });

// Equipe (só admin)
const ABN={cad:'Cadastros',man:'Manutenções',lei:'Leituras',relm:'Relatórios Manutenção',rell:'Relatórios Leituras',fin:'Financeiro: Envio Mensal Balancetes',finc:'Financeiro: Contas Pool/Acerto',fina:'Financeiro: Controle API Sicredi',finn:'Financeiro: Emissões de NF',fine:'Financeiro: Acesso Manut Elevador',adma:'Administrativo: Controle de Assembleias'};
let teamRows=[],perfis=[],pu=null,pfe=null;
const nomePerfil=u=>u.admin?'Adm Master':(perfis.find(p=>p.id===u.perfil_id)||{}).nome||'';
const nomeLocal=id=>(locais.find(l=>l.id===id)||{}).nome||'';
const quem=u=>u.nome&&u.nome!==u.email?u.nome+' · '+u.email:u.email;
const txAbas=a=>ABAS.filter(t=>expAbas(a).includes(t)).map(t=>ABN[t]).join(', ');
const txCondos=p=>p.condos_modo==='todos'?'todos':p.condos_modo==='local'?'só onde a pessoa trabalha':p.condos.length+(p.condos.length===1?' escolhido':' escolhidos');
function resumo(u){
  if(!u.aprovado)return(u.perfil_id||u.admin?'Bloqueado':'Aguardando aprovação')+(u.funcao&&!u.perfil_id?' · Função: '+FUNCOES[u.funcao]:'');
  if(u.admin)return'Adm Master: vê tudo';
  const p=perfis.find(x=>x.id===u.perfil_id);
  if(!p)return'Sem perfil (acesso antigo) · Abas: '+(u.abas&&u.abas.length?txAbas(u.abas):'todas')+' · Condomínios: '+(u.condos?u.condos.length:'todos');
  return p.nome+' · Condomínios: '+(u.condos?u.condos.length+(u.condos.length===1?' escolhido':' escolhidos')+' para a pessoa':txCondos(p))+(u.gestor?' · Pode dar permissões':'');
}
async function team(){
  const[a,b]=await Promise.all([S.sb.from('equipe').select('*').order('created_at'),S.sb.from('perfis').select('*').order('created_at').order('nome'),carregaLocais()]);
  if(a.error||b.error){$('#tl').textContent='Não foi possível carregar (precisa de internet).';return}
  teamRows=a.data;perfis=b.data;
  // quem delega não mexe em Adm Master nem em quem também delega
  const mexe=u=>u.user_id!==me.id&&(me.admin||(!u.admin&&!u.gestor));
  $('#tl').innerHTML=teamRows.map(u=>`<div class="tm" data-id="${esc(u.user_id)}"><span>${esc(quem(u))}${u.user_id===me.id?' (você)':''}<em>${esc(nomeLocal(u.local_id)||'Sem empresa/condomínio')}</em><em>${esc(resumo(u))}</em></span>${!mexe(u)?'':u.aprovado?'<button type="button" data-pm="1">Permissões</button><button type="button" data-bl="1">Bloquear</button>':'<button type="button" class="pri" data-pm="1">Aprovar</button>'}</div>`).join('');
}
$('#teamb').addEventListener('click',()=>{
  $('#tl').textContent='Carregando...';$('#perfb').hidden=!me.admin;
  $('#teamp').textContent=me.admin?'Ao aprovar, você escolhe o perfil e os condomínios da pessoa.':'Pessoas de '+(me.local||'seu local de trabalho')+'.';
  $('#team').showModal();team();
});
const ERROS=[[/acima do seu/,'Você só pode dar acesso a abas e condomínios que você também tem.'],[/escolha o local/,'Escolha a empresa ou o condomínio.'],[/escolha o perfil/,'Escolha o perfil de acesso.'],[/escolha os cond/,'Marque pelo menos um condomínio.'],[/sem permissao/,'Você não tem permissão para mudar o acesso desta pessoa.']];
const erroAcesso=e=>(ERROS.find(([r])=>r.test(e.message))||[0,'Não foi possível salvar (precisa de internet).'])[1];
$('#tl').addEventListener('click',async e=>{
  const b=e.target.closest('button');if(!b)return;
  const u=teamRows.find(x=>x.user_id===b.closest('.tm').dataset.id);
  if(b.dataset.pm){openPerm(u);return}
  b.disabled=true;
  const{error}=await S.sb.rpc('definir_acesso',{p_user:u.user_id,p_aprovado:false,p_perfil:null,p_condos:null,p_local:u.local_id,p_master:false,p_gestor:false});
  b.disabled=false;if(error)toast(erroAcesso(error),3000);else team();
});

// lista de condomínios com busca, usada no perfil e na pessoa
function escolhe(el){
  let sel=new Set();
  el.innerHTML='<input type="search" placeholder="Buscar condomínio" aria-label="Buscar condomínio" autocomplete="off"><div class="plist"></div><p class="muted"></p>';
  const[q,lista,n]=el.children;
  const draw=()=>{
    const t=semAc(q.value).trim().toLowerCase(),all=[...condos].sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));
    lista.innerHTML=all.filter(c=>!t||semAc(c.nome).toLowerCase().includes(t)).map(c=>`<label class="chk"><input type="checkbox" data-c="${esc(c.id)}" ${sel.has(c.id)?'checked':''}> ${esc(c.nome)}</label>`).join('')||'<p class="muted">Nada encontrado.</p>';
    n.textContent=sel.size+' de '+all.length+' selecionados.';
  };
  q.addEventListener('input',draw);
  q.addEventListener('keydown',e=>{if(e.key==='Enter')e.preventDefault()});
  lista.addEventListener('change',e=>{const i=e.target.closest('[data-c]');if(!i)return;i.checked?sel.add(i.dataset.c):sel.delete(i.dataset.c);n.textContent=sel.size+' de '+condos.length+' selecionados.'});
  // condomínio excluído sai da escolha
  return{set(ids){sel=new Set((ids||[]).filter(id=>condos.some(c=>c.id===id)));q.value='';draw()},get:()=>[...sel]};
}
const pickPessoa=escolhe($('#ppick')),pickPerfil=escolhe($('#pfpick'));

function openPerm(u){
  if(!u)return;pu=u;const f=$('#pfrm');$('#perr').textContent='';
  $('#pe').textContent=quem(u)+(u.funcao&&!u.perfil_id?' · Função informada: '+FUNCOES[u.funcao]:'');
  $('#pt').textContent=u.aprovado?'Permissões':'Aprovar acesso';$('#pok').textContent=u.aprovado?'Salvar':'Aprovar';
  $('#pl').innerHTML=opLocais(u.local_id);$('#pl').disabled=!me.admin;
  // quem delega só vê perfis que cabem no próprio acesso (o banco confere de novo)
  const cabe=perfis.filter(p=>me.admin||(p.abas.every(a=>me.abas.includes(a))&&(!me.condos||p.condos_modo==='local'&&me.condos.includes(u.local_id)||p.condos_modo==='lista'&&p.condos.every(c=>me.condos.includes(c)))));
  const ini=u.admin?'master':u.perfil_id||(perfis.find(p=>p.fixo&&p.fixo===u.funcao)||{}).id||'';
  $('#pp').innerHTML='<option value="">Escolha</option>'+cabe.map(p=>`<option value="${esc(p.id)}">${esc(p.nome)}</option>`).join('')+(me.admin?'<option value="master">Adm Master</option>':'');
  $('#pp').value=ini;if($('#pp').selectedIndex<0)$('#pp').value='';
  f.pc.value=u.condos?'lista':'perfil';pickPessoa.set(u.condos);$('#pg').checked=!!u.gestor;
  permUI();$('#perm').showModal();
}
function permUI(){
  const v=$('#pp').value,p=perfis.find(x=>x.id===v);
  $('#pd').textContent=v==='master'?'Vê todas as abas e todos os condomínios, cria perfis e pode escolher outros Adm Master.':p?'Abas: '+txAbas(p.abas)+'. Condomínios: '+txCondos(p)+'.':'';
  $('#pcf').hidden=v==='master';$('#pgf').hidden=v==='master'||!me.admin;$('#ppick').hidden=$('#pfrm').pc.value!=='lista';
}
$('#pp').addEventListener('change',permUI);
$('#pcf').addEventListener('change',permUI);
$('#pcancel').addEventListener('click',()=>$('#perm').close());
$('#pok').addEventListener('click',async()=>{
  if(!pu)return;const v=$('#pp').value,err=$('#perr'),master=v==='master',local=$('#pl').value||null,b=$('#pok');err.textContent='';
  if(!v){err.textContent='Escolha o perfil de acesso.';return}
  const lista=!master&&$('#pfrm').pc.value==='lista'?pickPessoa.get():null,gestor=!master&&me.admin&&$('#pg').checked,p=perfis.find(x=>x.id===v);
  if(lista&&!lista.length){err.textContent='Marque pelo menos um condomínio.';return}
  if(!local&&!master&&(gestor||(!lista&&p.condos_modo==='local'))){err.textContent='Escolha a empresa ou o condomínio onde a pessoa trabalha.';return}
  b.disabled=true;
  const{error}=await S.sb.rpc('definir_acesso',{p_user:pu.user_id,p_aprovado:true,p_perfil:master?null:v,p_condos:lista,p_local:local,p_master:master,p_gestor:gestor});
  b.disabled=false;if(error){err.textContent=erroAcesso(error);return}
  $('#perm').close();toast(pu.aprovado?'Permissões salvas. Valem quando a pessoa abrir o app de novo.':'Acesso aprovado.',3000);team();
});

// Perfis de acesso (só Adm Master)
function drawPerfis(){
  $('#pfl').innerHTML=perfis.map(p=>{const n=teamRows.filter(u=>u.perfil_id===p.id&&!u.admin).length;return`<div class="tm" data-id="${esc(p.id)}"><span>${esc(p.nome)}<em>Abas: ${esc(txAbas(p.abas))}</em><em>Condomínios: ${esc(txCondos(p))} · ${n===1?'1 pessoa':n+' pessoas'}</em></span><button type="button">Editar</button></div>`}).join('');
}
$('#perfb').addEventListener('click',()=>{drawPerfis();$('#perfs').showModal()});
$('#pfl').addEventListener('click',e=>{const b=e.target.closest('button');if(b)openPerfil(perfis.find(p=>p.id===b.closest('.tm').dataset.id))});
$('#pfn').addEventListener('click',()=>openPerfil(null));
function openPerfil(p){
  pfe=p;const f=$('#pff');$('#pferr').textContent='';$('#pft').textContent=p?'Editar perfil':'Novo perfil';
  f.nome.value=p?p.nome:'';for(const i of f.querySelectorAll('[name=aba]'))i.checked=!!p&&p.abas.includes(i.value);
  f.modo.value=p?p.condos_modo:'local';pickPerfil.set(p&&p.condos);$('#pfpick').hidden=f.modo.value!=='lista';
  $('#pfdel').hidden=!p||!!p.fixo;$('#pfed').showModal();
}
$('#pff').addEventListener('change',()=>{$('#pfpick').hidden=$('#pff').modo.value!=='lista'});
$('#pff').nome.addEventListener('keydown',e=>{if(e.key==='Enter')e.preventDefault()});
$('#pfcancel').addEventListener('click',()=>$('#pfed').close());
$('#pfok').addEventListener('click',async()=>{
  const f=$('#pff'),err=$('#pferr'),b=$('#pfok'),nome=f.nome.value.trim(),abas=[...f.querySelectorAll('[name=aba]:checked')].map(x=>x.value),modo=f.modo.value,lista=modo==='lista'?pickPerfil.get():[];err.textContent='';
  if(nome.length<2){err.textContent='Digite o nome do perfil.';return}
  if(!abas.length){err.textContent='Marque pelo menos uma aba.';return}
  if(modo==='lista'&&!lista.length){err.textContent='Marque pelo menos um condomínio.';return}
  const o={nome,abas,condos_modo:modo,condos:lista},q=S.sb.from('perfis');
  b.disabled=true;const{error}=await(pfe?q.update(o).eq('id',pfe.id):q.insert(o));b.disabled=false;
  if(error){err.textContent=error.code==='23505'?'Já existe um perfil com esse nome.':'Não foi possível salvar (precisa de internet).';return}
  $('#pfed').close();toast('Perfil salvo.');await team();drawPerfis();
});
$('#pfdel').addEventListener('click',async()=>{
  const err=$('#pferr'),p=pfe;err.textContent='';
  if(teamRows.some(u=>u.perfil_id===p.id)){err.textContent='Há pessoas com este perfil. Troque o perfil delas antes de excluir.';return}
  $('#askt').textContent='Excluir perfil?';$('#askp').textContent='O perfil '+p.nome+' será removido.';
  const d=$('#ask');d.returnValue='';d.showModal();
  d.onclose=async()=>{if(d.returnValue!=='y')return;
    const{error}=await S.sb.from('perfis').delete().eq('id',p.id);
    if(error){err.textContent=error.code==='23503'?'Há pessoas com este perfil. Troque o perfil delas antes de excluir.':'Não foi possível excluir (precisa de internet).';return}
    $('#pfed').close();toast('Excluído');await team();drawPerfis()};
});

if('serviceWorker' in navigator&&location.protocol==='https:'){
  navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(r=>{r.update();document.addEventListener('visibilitychange',()=>{if(!document.hidden)r.update()})}).catch(()=>{});
  // quando sair versão nova do app, recarrega sozinho
  let had=!!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(had)location.reload();had=true});
}
}
