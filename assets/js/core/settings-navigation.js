/* Progressive enhancement: existing forms retain their owners and IDs. */
(function(){
function boot(){
 const main=document.querySelector('main.settings-page');if(!main||main.closest('.settings-workspace'))return;
 const groups=[['Sua conta',[['perfil.html','Seu perfil'],['conta.html#seguranca','Conta e segurança'],['conta.html#dispositivos','Aparelhos conectados']]],['Sua experiência',[['preferencias.html#acessibilidade','Aparência e leitura'],['preferencias.html#notifications','Notificações'],['configuracoes-prisma.html','Prisma'],['relogio.html','Relógio']]],['Privacidade e ajuda',[['conta.html#privacidade','Seus dados'],['comunidade.html','Comunidade'],['contato.html','Fale com a equipe']]]];
 const workspace=document.createElement('div');workspace.className='settings-workspace';
 const rail=document.createElement('aside');rail.className='settings-rail';
 const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='Configurações';
 const content=document.createElement('div'),label=document.createElement('label'),search=document.createElement('input');
 content.className='settings-rail-content';label.htmlFor='settings-search';label.textContent='Pesquisar configurações';search.id='settings-search';search.type='search';search.placeholder='O que você procura?';
 const nav=document.createElement('nav');nav.setAttribute('aria-label','Áreas de configurações');
 const clear=document.createElement('button');clear.type='button';clear.className='settings-search-clear';clear.textContent='Limpar pesquisa';clear.hidden=true;
 clear.addEventListener('click',()=>{search.value='';search.dispatchEvent(new Event('input'));search.focus();});
 const status=document.createElement('p');status.className='settings-search-status';status.setAttribute('role','status');
 const sections=[];
 for(const [title,items]of groups){const section=document.createElement('section'),h=document.createElement('h2');h.textContent=title;section.append(h);
 const rows=items.map(([href,text])=>{const a=document.createElement('a');a.href=href;a.textContent=text;a.dataset.label=text.toLocaleLowerCase('pt-BR');section.append(a);return a;});sections.push({section,rows});nav.append(section);}
 search.addEventListener('input',()=>{const q=search.value.trim().toLocaleLowerCase('pt-BR');clear.hidden=!search.value;let count=0;for(const {section,rows}of sections){for(const row of rows){row.hidden=!row.dataset.label.includes(q);if(!row.hidden)count++;}section.hidden=rows.every(row=>row.hidden);}status.textContent=q?(count?`${count} opções encontradas.`:'Nenhuma opção encontrada. Tente outra palavra.'):'';});
 function current(){const page=location.pathname.split('/').pop().replace(/\.html$/,'')+'.html';for(const {rows}of sections)for(const row of rows){const url=new URL(row.href),route=url.pathname.split('/').pop().replace(/\.html$/,'')+'.html';if(route===page&&((url.hash||'')===(location.hash||'')||(!location.hash&&['','#acessibilidade','#seguranca'].includes(url.hash))))row.setAttribute('aria-current','page');else row.removeAttribute('aria-current');}}
 current();window.addEventListener('hashchange',current);content.append(label,search,clear,nav,status);details.append(summary,content);rail.append(details);main.before(workspace);workspace.append(rail,main);document.body.classList.add('settings-enhanced');
 const narrow=matchMedia('(max-width: 960px)');details.open=!narrow.matches;narrow.addEventListener('change',()=>{details.open=!narrow.matches;});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
