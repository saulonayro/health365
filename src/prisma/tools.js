import { MAX_QUESTION } from './model.js';

// Ações locais são regras do produto, nunca ferramentas escolhidas pelo modelo.
export const guides = Object.freeze({
  workoutFiles: {title:'Importar ou baixar treino',href:'treinos-arquivos.html',steps:['Abra Importar ou baixar treino. Aceita Excel, CSV, tabela colada, DOCX, PDF e fotos JPG/PNG de fichas de treino. A leitura é local, sem enviar o arquivo à Groq.','Em documentos e fotos, confira o texto e corrija a tabela reconhecida. OCR pode errar nomes, números e colunas; layouts sem tabela podem precisar de organização manual. Arquivos protegidos, HEIC e manuscritos não são garantidos.','Confira a tabela e o grupo; escolha o dia e o tipo. Campos extras e cargas precisam de confirmação. Abra o editor para revisar e salvar um dia por vez. Importar planejamento não registra exercício realizado. Fotos de pratos continuam fora deste recurso.']},
  nutrition: {title:'Calorias e refeições',href:'alimentacao.html',steps:['Conte no chat o que comeu, com alimentos, preparo e quantidades: por exemplo, almocei 100 g de arroz branco cozido e 120 g de frango grelhado. Não precisa copiar uma mensagem pronta ou abrir formulário.','Vou esclarecer as porções e preparos que faltarem. Não deduzo peso de colheres, folhas ou filés; receitas e marcas não são substituídas por alimentos genéricos. Se algo não tiver referência, use registro manual.','O Health365 usa um snapshot USDA conferido em 15/10/2026, sem enviar o prato à Groq. Ovo frito já inclui gordura de fritura; não conte o mesmo óleo novamente.','Calcular não salva. Escreva registrar refeição e confira a prévia com data e kcal. Só depois de confirmar registro o banco é alterado. Corrija por mensagem e use salvar alteração para atualizar a mesma refeição, sem duplicar. Para outra, escreva nova refeição. O formulário continua disponível em Ferramentas. Informações adicionais são educativas, não metas ou prescrição; procure nutricionista ou médico para necessidades individuais. Fotos de pratos ainda não são aceitas.']},
  workouts: {title:'Treinos',href:'treinos.html',steps:['Você escolhe o tipo e monta o cronograma por dia em Treinos.','Peça um modelo no chat ou em Ferramentas. Escolha suas preferências e autorize antes de gerar.','Importar abre um rascunho: revise e salve. Planejar não soma minutos; concluir uma sessão registra o tempo.']},
  sleep: {title:'Modo sono',href:'sono.html',steps:['No Início, toque no cartão de Sono para abrir sua página de descanso.','Toque em Começar descanso: o tema fica noturno e as horas vão para os registros automaticamente. Para informar horas sem o contador, use Registrar horas manualmente na mesma página.','Encerre quando acordar. A meta não interrompe o contador. Ele mede o tempo do modo ligado, não detecta sono.']},
  water: {title:'Registro de água',href:'dashboard.html#waterCard',steps:['No Início, use os atalhos de água ou Registrar água.','Atalhos somam ao total; o formulário manual substitui o total do dia.','Aqui no chat, escreva “Bebi 250 mL de água” e confira a prévia antes de confirmar.']},
  history: {title:'Histórico',href:'historico.html',steps:['Abra Histórico e escolha o período.','Veja as estatísticas e os registros diários.','Ausência de registro não prova ausência do hábito. A qualidade agregada não é avaliação clínica.']},
  reports: {title:'Relatórios',href:'relatorios.html',steps:['Abra Relatórios e selecione o período.','Compare a evolução das métricas registradas.','Use os números para acompanhar a rotina, não para um diagnóstico.']},
  profile: {title:'Perfil e metas',href:'perfil.html',steps:['Abra Perfil e toque em Editar perfil.','Confira seus dados e metas antes de salvar.','Metas do aplicativo não substituem orientação individual de um profissional.']},
  activity: {title:'Atividade',href:'atividade.html',steps:['Abra Atividade e escolha caminhada ou corrida.','Permita a localização se quiser usar o acompanhamento disponível.','Encerre a atividade para registrar os minutos; não é integração com smartwatch.']},
  accessibility: {title:'Acessibilidade e tema',href:'preferencias.html',steps:['Abra Configurações e a área de acessibilidade.','Escolha tema Claro, Noturno ou Seguir dispositivo, tamanho do texto e redução de animações.','Salve a aparência. Eu não altero as preferências sem você usar os controles.']},
  notifications: {title:'Notificações',href:'preferencias.html',steps:['Abra Configurações e encontre Notificações.','Autorize os avisos no dispositivo e confira o horário do lembrete.','Android usa notificações locais; economia de bateria pode atrasar avisos. A disponibilidade web depende do navegador e da configuração.']},
  prisma: {title:'Configurações da Prisma',href:'configuracoes-prisma.html',steps:['Abra a seção separada de configurações da Prisma.','Escolha apelido e interesses. Memória e compartilhamento de metas são opcionais.','O envio à Groq é autorizado por pergunta; as ajudas locais deste painel não são enviadas ao modelo.']}
});
const normalize = value => value.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().trim();
export const styles = Object.freeze({simple:'Simples',steps:'Passo a passo',short:'Resposta curta'});
export const guidePrompts=Object.freeze({workoutFiles:'Como importar meu treino?',nutrition:'Como registrar calorias?',workouts:'Como usar os treinos?',sleep:'Como usar o modo sono?',water:'Como registrar água?',history:'Como consultar meu histórico?',reports:'Como usar os relatórios?',profile:'Como editar meu perfil e minhas metas?',activity:'Como registrar atividade?',accessibility:'Onde ajusto a acessibilidade e o tema?',notifications:'Como configurar notificações?',prisma:'Como configurar a Prisma?'});
export function styledQuestion(text, style) {
  const prefix=style==='steps' ? 'Responda em português simples, passo a passo.\n\n' : style==='short' ? 'Dê uma resposta curta em português simples.\n\n' : '';
  if(prefix.length+text.length>MAX_QUESTION) throw new Error('Com esse estilo, a mensagem completa ultrapassa 800 caracteres. Encurte o texto ou escolha Simples.');
  return prefix+text;
}
export function localIntent(raw) {
  const text=normalize(raw);
  // Ajuda de interface não pode desviar um pedido clínico ou de emergência da triagem existente.
  if (/suicid|me matar|autoagress|\bdor\b|falta de ar|nao consigo respirar|overdose|remedio|medicamento|diagnostic|tratamento|sintoma|lesao|lesoes|gestan|gravid|cirurg|doenca|diabetes|hipertens/.test(text)) return null;
  if (!/^(?:o aplicativo|o app|o health365|a prisma)\b/.test(text) && !/dieta|emagrec|deficit|suplement|anorex|bulimi|restri|alergen|alergia|jejum|compensar|vomit|calorias (?:por|ao) dia|devo (?:comer|consumir|ingerir)/.test(text) && /\b(?:estima|estime|estimar|calcula|calcule|calcular)\b.*?(?:calorias|nutrientes|prato|refeicao|cafe da manha|almoco|jantar|lanche)|informacoes nutricionais.*(?:prato|refeicao)/.test(text)) return {kind:'nutrition-request'};
  if (/^(?:como|onde).*registrar.*calorias/.test(text)) return {kind:'guide',guide:'nutrition'};
  if (/(?:importar|exportar|baixar|planilha|arquivo)/.test(text)&&/treinos?|cronograma/.test(text)) return {kind:'guide',guide:'workoutFiles'};
  if (/(?:modelo|montar|monta|sugira|sugerir|recomend).*treino|treino.*(?:modelo|recomend)/.test(text)) return {kind:'workout-request'};
  if (/^(?:como|onde|me ajude a|ajuda).*treinos?/.test(text)) return {kind:'guide',guide:'workouts'};
  if (/^(?:me mostre |mostre |quero |ver )?(?:o |um )?resumo (?:da |de |da minha |de minha )?(?:semana|ultimos 7 dias)[.!?]?$/.test(text)) return {kind:'week'};
  if (/^(?:eu )?bebi\b/.test(text) || (/^(?:registrar|registre|adicionar|adicione)\b/.test(text) && /agua|\bml\b|litros?/.test(text))) {
    const match=text.match(/^(?:eu )?(?:bebi|registrar|registre|adicionar|adicione)\s+(\d+(?:[.,]\d+)?)\s*(ml|mililitros?|l|litros?)(?: de agua)?(?: hoje)?[.!]?$/);
    const amount=match ? Number(match[1].replace(',','.'))*(match[2].startsWith('l')?1000:1) : NaN;
    return Number.isInteger(amount)&&amount>=10&&amount<=2000 ? {kind:'water',amount} : {kind:'clarify'};
  }
  if (/^(?:posso confiar na ia|a prisma pode errar|quais (?:sao )?os limites (?:da prisma|da ia)|limites da prisma)[.!?]?$/.test(text)) return {kind:'limits'};
  if (!/^(?:como|onde|me ajude a|ajuda (?:com|para))\b/.test(text)) return null;
  const terms=[['accessibility',/acessibilidade|letras|textos|tema|noturno|animacoes/],['sleep',/modo sono/],['notifications',/notificacoes|lembretes/],['prisma',/memoria|apelido|configurar a prisma/],['water',/registrar agua|registro de agua/],['reports',/relatorios/],['history',/historico/],['profile',/perfil|editar metas|definir metas/],['activity',/registrar atividade|iniciar caminhada|iniciar corrida/]];
  const guide=terms.find(([,pattern])=>pattern.test(text))?.[0];
  return guide ? {kind:'guide',guide} : null;
}
const local = (answer,actions=[],sources=[]) => ({answer,actions,sources,origin:'local'});
export function guideReply(key, style='simple') {
  const guide=guides[key];
  if(!guide) throw new Error('Guia indisponível.');
  const text=style==='short' ? guide.steps[0]+' '+guide.steps.at(-1) : guide.steps.map((s,i)=>style==='steps' ? `${i+1}. ${s}` : s).join('\n\n');
  return local(`**${guide.title}**\n\n${text}`,[key],[{id:'health365-guide'}]);
}
export function limitsReply() {
  return local('A Prisma pode produzir informações incorretas, incompletas ou enviesadas. A OMS também alerta para o risco de confiar demais na automação.\n\nUse o chat para apoio educativo e para aprender a usar o Health365. Confira as fontes e procure um profissional para decisões individuais de saúde. Não diagnostico nem prescrevo. Os guias e cálculos locais não são avaliações clínicas.',[],[{id:'who-ai-safety'}]);
}
export function clarificationReply() {
  return local('Qual quantidade de **água** você bebeu hoje, em mL ou litros? Por exemplo: “Bebi 250 mL de água”. Nesta primeira versão, posso somar entre 10 e 2000 mL por confirmação. Não deduzo o tamanho de copos ou garrafas, nem interpreto datas passadas. Para corrigir o total ou registrar outro dia, use o formulário no Início. **Nada foi salvo.**',['water']);
}
export async function readWeek(client, owner, dates, signal, data) {
  if(!client || !dates || !owner) throw new Error('Entre na conta Health365 para consultar os registros.');
  if(signal.aborted) throw new DOMException('Cancelado','AbortError');
  const {data:auth,error:authError}=await new Promise((resolve,reject)=>{
    const stop=()=>reject(new DOMException('Cancelado','AbortError'));
    signal.addEventListener('abort',stop,{once:true});
    Promise.resolve().then(()=>client.auth.getUser()).then(resolve,reject).finally(()=>signal.removeEventListener('abort',stop));
  });
  if(authError || auth?.user?.id!==owner) throw new Error('A conta mudou. Entre novamente.');
  if(signal.aborted) throw new DOMException('Cancelado','AbortError');
  const {data:profile,error:profileError}=await client.from('profiles').select('timezone').eq('id',owner).maybeSingle().abortSignal(signal);
  if(profileError || !profile || Array.isArray(profile) || typeof profile.timezone!=='string')throw new Error('Não foi possível confirmar o fuso do perfil. Tente novamente.');
  const range=dates.range(7,dates.profileDate(profile));
  const {data:rows,error}=await client.from('metricas_diarias').select('user_id,data,horas_sono,atividade_fisica_minutos,agua_ml').eq('user_id',owner).gte('data',range.from).lte('data',range.to).order('data',{ascending:true}).limit(7).abortSignal(signal);
  if(error) throw new Error('Não foi possível consultar os registros. Nenhum resumo foi criado. Tente novamente.');
  if(signal.aborted) throw new DOMException('Cancelado','AbortError');
  if(!Array.isArray(rows) || rows.length>7 || new Set(rows.map(r=>r.data)).size!==rows.length || rows.some(r=>r.user_id!==owner || !/^\d{4}-\d{2}-\d{2}$/.test(r.data) || r.data<range.from || r.data>range.to)) throw new Error('Não foi possível verificar os registros recebidos.');
  if(!data?.nutrition || !data?.mergeNutrition)throw new Error('O resumo precisa da versão atualizada do Health365.');
  const food=await data.nutrition(client,owner,range.from,range.to,{signal});
  if(signal.aborted)throw new DOMException('Cancelado','AbortError');
  return {rows:data.mergeNutrition(rows,food),range};
}
export function weeklyReply(rows, range, style, data) {
  const period=`${range.from.split('-').reverse().join('/')} a ${range.to.split('-').reverse().join('/')}`;
  if(!rows.length) return local(`**Sua semana · ${period}**\n\nNenhum registro encontrado nos últimos 7 dias. Isso não prova que você deixou de cuidar dos hábitos. Registre o que fizer sentido no Início; não vou inventar um resumo.`,['water','history']);
  const stats=data.summary(rows), fmt=n=>new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1}).format(n);
  const food=stats.food===null?'Sem registro calórico confirmado':`${data.kcalFormat(stats.food)} por dia com registro; dias com registro: ${stats.foodDays}; origem manual: ${stats.manualMeals}; estimativa Prisma: ${stats.estimatedMeals}`;
  const figures=[`Sono: ${fmt(stats.sleep)} h por dia registrado (tempo informado ou do modo sono, não detecção automática).`,`Alimentação: ${food}. Sem meta calórica ou avaliação da qualidade da dieta.`,`Exercício: ${fmt(stats.exercise)} min por dia registrado.`,`Água: ${fmt(stats.water)} mL por dia registrado; ${fmt(stats.waterTotal)} mL somados no período.`];
  const body=style==='short' ? `Médias nos dias registrados: sono ${fmt(stats.sleep)} h; alimentação: ${food} (sem meta); exercício ${fmt(stats.exercise)} min; água ${fmt(stats.water)} mL.` : figures.map((s,i)=>style==='steps' ? `${i+1}. ${s}` : `- ${s}`).join('\n');
  return local(`**Sua semana · ${period}**\n\nHá registros em **${rows.length} de 7 dias**.\n\n${body}\n\n${7-rows.length} dias sem registro. Os dias ausentes não entram na média; zeros salvos entram. Ausência de registro não prova ausência do hábito. Calculado pelo Health365, sem envio destes dados à Groq. Não é uma avaliação clínica.`,['history','reports']);
}
