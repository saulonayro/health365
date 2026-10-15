import { useEffect, useRef, useState } from 'react';
import { MAX_QUESTION, historyConversation, messageError, newConversation, validateReply } from './model.js';
import { clarificationReply, guideReply, limitsReply, localIntent, readWeek, styledQuestion, weeklyReply } from './tools.js';
import { WORKOUT_MODEL_QUESTION, validateWorkoutPreferences, validateWorkoutModel } from '../../assets/js/features/workout-models.js';
import { readWorkoutChatPrompt } from '../../assets/js/features/workout-chat.js';
import { readNutritionChatPrompt } from '../../assets/js/features/nutrition-chat.js';
import { estimateNutrition } from '../../assets/js/features/nutrition-catalog.js';
import { foodConversation, foodDirective, nutritionEligible } from './food-conversation.js';
import { createFoodRecords } from './food-records.js';

export function usePrisma(api, auth, client = window.supabaseClient) {
  const [chats, setChats] = useState(() => [newConversation()]);
  const [activeId, setActiveId] = useState(null);
  const [session, setSession] = useState(null);
  const [preferences, setPreferences] = useState(null);
  const [ready, setReady] = useState(false);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [consent, setConsent] = useState(false);
  const [useMemory, setUseMemory] = useState(false);
  const [useProgress, setUseProgress] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [connection, setConnection] = useState('Verificando conexão…');
  const [style, setStyle] = useState('simple'), [pending, setPending] = useState(null);
  const waterLock = useRef(false), waterRecovery = useRef(false);
  const mealLock=useRef(false), foodRecords=useRef(null);
  const entryConsumed = useRef(false);
  const sequence = useRef(0), account = useRef(null), request = useRef(null), verification = useRef(null), busyRef = useRef(false);
  const active = chats.find(chat => chat.id === activeId) || chats[0];
  function invalidate() {
    sequence.current++; request.current?.abort(); busyRef.current = false; setBusy(false);
    setConsent(false); setUseMemory(false); setUseProgress(false); setError(''); setPending(null);
  }
  async function verify() {
    verification.current?.abort();
    const controller = new AbortController(); verification.current = controller;
    setChecking(true);
    try {
      const data = await api.request('status', {}, controller.signal);
      if (verification.current !== controller) return;
      setReady(data.ready === true);
      setConnection(data.ready === true ? 'Prisma disponível' : 'Prisma indisponível. Verifique a configuração.');
    } catch {
      if (verification.current !== controller) return;
      setReady(false); setConnection('Não foi possível conectar. Entre na sua conta e tente novamente.');
    } finally { if (verification.current === controller) setChecking(false); }
  }
  useEffect(() => {
    let alive = true, authSequence = 0, authObserved = false;
    async function update(next) {
      if (!alive) return;
      const version = ++authSequence;
      const identity = next?.user?.id || null;
      if (identity !== account.current) {
        invalidate(); verification.current?.abort(); verification.current = null;
        const fresh = newConversation();
        let entryNotice = '';
        if (identity && !entryConsumed.current) {
          entryConsumed.current = true;
          const nutritionDraft = readNutritionChatPrompt(window.location.search);
          const draft = nutritionDraft || readWorkoutChatPrompt(window.location.search);
          if (draft) {
            fresh.draft = draft;
            entryNotice = nutritionDraft ? 'Pedido de estimativa preenchido. Envie para conferir porções com a Prisma. Nada foi enviado ou salvo como refeição.' : 'Pedido de cronograma preenchido. Você pode editar e enviar quando quiser. Nada foi enviado ou salvo como treino.';
            const url = new URL(window.location.href); url.searchParams.delete('pedido');
            // Limpar a intenção é auxiliar: uma restrição do histórico não bloqueia o login.
            try { window.history.replaceState(null, '', url); } catch { /* O rascunho já foi consumido nesta página. */ }
          }
        }
        setChats([fresh]); setActiveId(fresh.id); setPreferences(null); setNotice(entryNotice); setReady(false);
        account.current = identity; setStyle('simple'); waterRecovery.current=false;
        foodRecords.current=null;
      }
      setSession(next);
      if (!next?.access_token) { setChecking(false); setConnection('Entre na sua conta para conversar.'); return; }
      verify();
      try {
        const data = await api.request('preferences');
        if (!alive || version !== authSequence) return;
        setPreferences(data.preferences);
        if (data.preferences?.memory_enabled) {
          const history = await api.request('history');
          if (!alive || version !== authSequence) return;
          if (history.turns?.length) {
            const saved = historyConversation(history.turns);
            setChats(previous => [saved, ...previous.filter(chat => !chat.savedMemory)]);
          }
        }
      } catch (failure) { if (alive && version === authSequence) setNotice(`Preferências não carregadas: ${messageError(failure)}`); }
    }
    const subscription = auth?.onAuthStateChange((_event, next) => { authObserved = true; void update(next); })?.data?.subscription;
    // A callback de auth não aguarda chamadas que usam o mesmo cliente (evita lock).
    // Um snapshot inicial tardio não pode sobrescrever um evento de login/logout novo.
    auth?.getSession().then(({ data }) => { if (!authObserved) return update(data?.session || null); })
      .catch(() => { if (!authObserved) return update(null); });
    const leave = () => { sequence.current++; request.current?.abort(); verification.current?.abort(); };
    window.addEventListener('pagehide', leave);
    return () => { alive = false; leave(); subscription?.unsubscribe(); window.removeEventListener('pagehide', leave); };
  }, [api, auth]);
  function edit(text) {
    if (waterLock.current || mealLock.current) return;
    setPending(null);
    setChats(previous => previous.map(chat => chat.id === active.id ? { ...chat, draft: text } : chat));
    setConsent(false); setError('');
  }
  function select(id) { if(mealLock.current)return; invalidate(); setActiveId(id); }
  function start() {
    if(mealLock.current)return;
    invalidate(); const chat = newConversation();
    setChats(previous => [chat, ...previous].slice(0, 20)); setActiveId(chat.id); setNotice('Novo chat aberto. A memória do banco não foi apagada.');
  }
  function rename(id, title) { setChats(previous => previous.map(chat => chat.id === id ? { ...chat, title: title.trim().slice(0, 80) } : chat)); }
  function context(kind, value) {
    setConsent(false); kind === 'memory' ? setUseMemory(value) : setUseProgress(value);
  }
  const directive=foodDirective(active?.draft||'');
  const conversationResult=foodConversation(active?.draft||'',active.food||null);
  const intent=directive||conversationResult ? {kind:'nutrition-text'} : localIntent(active?.draft || '');
  const canSend = Boolean(session?.access_token && (intent || (ready && consent)) && active?.draft.trim() && !busy && !pending && !waterLock.current);
  function append(id,text,reply,foodDraft=undefined) {
    setChats(previous => previous.map(chat => chat.id === id ? { ...chat, draft: '', title: chat.messages.length ? chat.title : text.slice(0, 55),
      ...(foodDraft!==undefined?{food:foodDraft}:{}),
      messages: [...chat.messages, { id: crypto.randomUUID(), role: 'user', text },
        { id: crypto.randomUUID(), role: 'assistant', text: reply.answer, sources: reply.sources, origin: reply.origin, ...(reply.workout?{workout:reply.workout}:{}), ...(reply.origin==='local' && reply.nutrition ? {nutrition:reply.nutrition,foodConversation:reply.foodConversation===true} : {}), actions:reply.origin==='local' ? reply.actions || [] : [] }].slice(-20) } : chat));
  }
  async function handleFood(text) {
    const owner=account.current, id=active.id, draft=active.food;
    const respond=(answer,next=draft,extras={})=>append(id,text,{origin:'local',sources:[],actions:[],answer,...extras},next);
    if(directive==='form') {setPending({kind:'nutrition-request',owner,chatId:id,text});return;}
    if(directive==='cancel'||directive==='new') {
      if(foodRecords.current?.uncertain) {respond('Há uma gravação sem confirmação. Confira Alimentação antes de começar outra refeição. Não vou abandonar os identificadores nem duplicar o registro.');return;}
      respond(directive==='new'?'Vamos conferir outra refeição. Conte os alimentos, o preparo e as porções. Os registros anteriores não foram alterados.':'Rascunho da conversa descartado. Nenhum registro salvo foi removido.',null);return;
    }
    if(directive==='prepare'||directive==='confirm'||directive==='retry') {
      if(!draft?.items?.length||draft.items.some(row=>!row.foodId||row.grams===null)) {respond('Primeiro precisamos conferir todos os alimentos, preparos e gramas. Nenhuma refeição foi salva.');return;}
      const version=++sequence.current, current=()=>version===sequence.current&&owner===account.current;
      busyRef.current=true;mealLock.current=true;setBusy(true);
      setNotice(directive==='prepare'||!draft.proposal?'Conferindo conta e data para preparar a confirmação…':'Aguardando confirmação da refeição no banco…');
      try {
        if(!client||!window.Health365Auth?.requireProfile||!window.Health365FormFields?.request) throw new Error('Os recursos de registro não carregaram. Recarregue a página; o rascunho foi mantido.');
        if(!foodRecords.current) foodRecords.current=createFoodRecords({client,owner,context:()=>window.Health365Auth.requireProfile(),request:fn=>window.Health365FormFields.request(fn),store:window.sessionStorage});
        const records=foodRecords.current;
        if(directive==='prepare'||!draft.proposal) {
          const proposal=await records.prepare(draft);
          if(!current())return;
          const date=proposal.data.split('-').reverse().join('/');
          respond(`${draft.saved?'Atualizar a mesma refeição':'Registrar uma refeição'} de **${new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1}).format(proposal.calorias)} kcal** em **${date}**, na conta conectada?\n\nConfira os itens da estimativa acima. ${draft.saved?'O valor anterior será substituído, sem somar outra refeição.':'Isso acrescentará uma refeição ao total desse dia.'} Para autorizar, escreva **“${draft.saved?'confirmar alteração':'confirmar registro'}”**. Pode corrigir por mensagem ou escrever “cancelar refeição”. **Ainda não gravei.**`,{...draft,proposal});
          setNotice('Prévia pronta. A confirmação deve ser enviada aqui no chat; nada foi gravado.');
          return;
        }
        if(records.uncertain&&directive!=='retry') throw new Error('Escreva “repetir confirmação” para reenviar a mesma operação ou confira Alimentação.');
        if(directive==='retry'&&!records.uncertain) throw new Error('Não há uma confirmação incerta para repetir. Confira a prévia antes de confirmar.');
        const saved=await records.save(draft.proposal);
        if(!current())return;
        const updated={...draft,saved,proposal:null};
        respond(`**Refeição ${draft.saved?'atualizada':'registrada'}:** ${new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1}).format(Number(saved.calorias))} kcal em ${saved.data.split('-').reverse().join('/')}. Confirmação recebida do banco.\n\nVocê pode corrigir esta refeição por mensagem e depois confirmar a alteração. Para começar outra, escreva “nova refeição”.`,updated);
        window.dispatchEvent(new CustomEvent('health365:calories-saved',{detail:{owner,date:saved.data}}));
        window.dispatchEvent(new CustomEvent('health365:metric-saved'));
        setNotice('Registro confirmado. A descrição do prato não foi enviada à Groq nem salva na memória da Prisma.');
      } catch(failure) {if(current()){setError(messageError(failure));setNotice('');}}
      finally {mealLock.current=false;if(current()){busyRef.current=false;setBusy(false);}}
      return;
    }
    if(foodRecords.current?.uncertain) {respond('Há uma confirmação pendente. Escreva “repetir confirmação” para reenviar a mesma operação, ou confira o resultado em Alimentação antes de corrigir. O rascunho foi preservado.');return;}
    if(conversationResult) {
      respond(conversationResult.answer,{...conversationResult.draft,proposal:null},conversationResult.nutrition?{nutrition:conversationResult.nutrition,foodConversation:true}:{});
      setNotice('Conferência local do Health365. O prato não foi enviado à Groq nem salvo na memória da Prisma.');
    }
  }
  function cancelPending() {
    if(waterLock.current) return;
    const uncertain=pending?.kind==='water' && pending?.error && waterRecovery.current;
    invalidate(); setNotice(uncertain ? 'Prévia fechada. Não foi possível confirmar o resultado da tentativa; confira o total no Início antes de repetir. O texto foi preservado.' : 'Ação cancelada, sem alterar métricas. O texto foi preservado.');
  }
  async function confirmPending() {
    if(!pending || busyRef.current || waterLock.current || pending.error) return;
    const proposal=pending, owner=account.current, version=++sequence.current;
    const current=()=>version===sequence.current && owner===account.current;
    if(proposal.owner!==owner || !owner) { cancelPending(); return; }
    const controller=new AbortController(); request.current=controller;
    const timer=setTimeout(()=>controller.abort(),15000);
    busyRef.current=true; setBusy(true); setError('');
    try {
      let reply;
      if(proposal.kind==='week') {
        const {rows,range}=await readWeek(client,owner,window.Health365Date,controller.signal,window.Health365Data);
        reply=weeklyReply(rows,range,style,window.Health365Data);
      } else {
        if(waterRecovery.current) throw new Error('Confira o total no Início antes de iniciar outro registro.');
        if(proposal.date!==window.Health365Date.localDate()) throw new Error('O dia mudou. Cancele esta prévia e confira a data de um novo registro.');
        waterLock.current=true;
        const saved=await window.Health365QuickWater.change(client,owner,proposal.date,{add:proposal.amount,source:'prisma'},()=>current() && proposal.date===window.Health365Date.localDate());
        reply={origin:'local',sources:[],actions:['water','history'],answer:`**Água registrada:** +${proposal.amount} mL em ${proposal.date.split('-').reverse().join('/')}. Total confirmado do dia: **${saved.row.agua_ml} mL**. As outras métricas não foram alteradas.`};
        if(current()) {
          window.dispatchEvent(new CustomEvent('health365:water-saved',{detail:{user_id:owner,date:proposal.date,agua_ml:saved.row.agua_ml}}));
          window.dispatchEvent(new CustomEvent('health365:metric-saved'));
        }
      }
      if(!current()) return;
      append(proposal.chatId,proposal.text,reply); setPending(null);
      setNotice('Ação do Health365 concluída. Esta mensagem não foi enviada à Groq nem salva na memória da Prisma.');
    } catch(failure) {
      // Uma confirmação perdida pode ter chegado ao banco. Nunca repetir a soma automaticamente.
      if(proposal.kind==='water' && waterLock.current && owner===account.current) waterRecovery.current=true;
      if(current()) setPending(p=>p ? {...p,error:proposal.kind==='water' ? `${messageError(failure)} O resultado pode ser incerto: confira o total no Início antes de repetir. Não farei outra soma nesta tela.` : messageError(failure)} : null);
    } finally {
      clearTimeout(timer); waterLock.current=false;
      if(current()) {busyRef.current=false;setBusy(false);setConsent(false);setUseMemory(false);setUseProgress(false);}
    }
  }
  async function send() {
    if (!canSend || busyRef.current) return;
    const text = active.draft.trim();
    if (text.length > MAX_QUESTION) { setError('Escreva uma mensagem de até 800 caracteres.'); return; }
    if(intent?.kind==='nutrition-text'&&nutritionEligible(text)) {
      setError('');setNotice('');setConsent(false);setUseMemory(false);setUseProgress(false);
      await handleFood(text);return;
    }
    if(intent) {
      setError(''); setNotice(''); setConsent(false); setUseMemory(false); setUseProgress(false);
      if(intent.kind==='workout-request' || intent.kind==='nutrition-request') {setPending({...intent,owner:account.current,chatId:active.id,text});return;}
      if(intent.kind==='water' || intent.kind==='week') {
        if(intent.kind==='water' && waterRecovery.current) {setError('Confira o total no Início. A tentativa anterior pode ter sido salva; não repita a soma nesta tela.');return;}
        if(!window.Health365Date || !window.Health365Data || !client || (intent.kind==='water' && !window.Health365QuickWater)) {setError('Os recursos locais não carregaram. Atualize a página.');return;}
        setPending({...intent,owner:account.current,date:window.Health365Date.localDate(),chatId:active.id,text}); return;
      }
      append(active.id,text,intent.kind==='guide' ? guideReply(intent.guide,style) : intent.kind==='limits' ? limitsReply() : clarificationReply());
      setNotice('Ajuda do Health365, sem envio à Groq e sem salvar memória.'); return;
    }
    let question;
    try {question=styledQuestion(text,style);} catch(failure) {setError(messageError(failure));return;}
    const current = ++sequence.current, id = active.id;
    const controller = new AbortController(); request.current = controller;
    busyRef.current = true; setBusy(true); setError(''); setNotice('');
    const payload = { question, consent: true };
    if (useMemory && preferences?.memory_enabled) { payload.useMemory = true; payload.requestId = crypto.randomUUID(); }
    if (useProgress && preferences?.share_progress) payload.personalize = true;
    try {
      const reply = validateReply(await api.request('chat', payload, controller.signal));
      if (current !== sequence.current) return;
      delete reply.workout; delete reply.nutrition; // Estruturas importáveis só em ferramentas explícitas do produto.
      append(id,text,reply);
      if (payload.useMemory) setNotice(reply.memorySaved ? 'Pergunta e resposta salvas na memória autorizada.' : reply.memoryWarning || 'Esta resposta não foi salva na memória.');
      if (reply.origin === 'groq') setConnection('Prisma respondeu nesta sessão');
    } catch (failure) { if (current === sequence.current) setError(messageError(failure)); }
    finally {
      if (current === sequence.current) { busyRef.current = false; setBusy(false); setConsent(false); setUseMemory(false); setUseProgress(false); }
    }
  }
  async function requestWorkout(choices, authorized) {
    if(busyRef.current || !pending || pending.kind!=='workout-request') return;
    if(!ready || !authorized || pending.owner!==account.current) {setError('Conecte a Prisma e autorize as escolhas antes de gerar o modelo.');return;}
    let prefs;
    try {prefs=validateWorkoutPreferences(choices);} catch(failure) {setError(messageError(failure));return;}
    const proposal=pending, version=++sequence.current, owner=account.current;
    const controller=new AbortController();request.current=controller;busyRef.current=true;setBusy(true);setError('');
    try {
      const reply=validateReply(await api.request('chat',{question:WORKOUT_MODEL_QUESTION,consent:true,workoutPreferences:prefs},controller.signal));
      if(version!==sequence.current || owner!==account.current) return;
      if(reply.origin!=='groq' || !reply.workout) throw new Error('O servidor ainda não ofereceu um modelo validado. Confira a atualização da Prisma e tente novamente.');
      reply.workout=validateWorkoutModel(reply.workout,prefs.tipo);
      append(proposal.chatId,proposal.text,reply);setPending(null);setNotice('Modelo gerado com suas escolhas. Revise antes de importar; nada foi salvo no cronograma.');
    } catch(failure) {if(version===sequence.current && owner===account.current) setError(messageError(failure));}
    finally {if(version===sequence.current && owner===account.current) {busyRef.current=false;setBusy(false);setConsent(false);}}
  }
  function completeNutrition(items) {
    if (busyRef.current || pending?.kind !== 'nutrition-request' || pending.owner !== account.current) return;
    const estimate = estimateNutrition(items);
    const nutrition = estimate.rows.map(row => ({ foodId: row.entry.id, grams: row.grams }));
    const kcal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(estimate.totals.kcal);
    append(pending.chatId, pending.text, { origin:'local', sources:[], nutrition,
      answer:`Seu prato tem **aproximadamente ${kcal} kcal**, considerando somente os alimentos e porções que você conferiu. O cálculo usa a tabela USDA revisada, não números inventados pela IA.\n\nEsta estimativa pode diferir do prato real. Sou uma IA, não substituo nutricionista ou médico para dietas e necessidades individuais. **Nenhuma refeição foi salva.**` });
    setPending(null); setConsent(false); setUseMemory(false); setUseProgress(false);
    setNotice('Estimativa calculada no Health365, sem envio do prato à Groq nem gravação de calorias. Revise antes de registrar.');
  }
  return { chats, active, session, preferences, ready, checking, busy, consent, setConsent, useMemory, useProgress, context,
    error, notice, connection, canSend, edit, select, start, rename, send, verify, intent, style, clearError:()=>setError(''),
    chooseStyle:value=>{ if(!busy && ['simple','steps','short'].includes(value)) {setStyle(value);setConsent(false);} },
    pending, confirmPending, cancelPending, requestWorkout, completeNutrition, mealSaving:mealLock.current, mealRecovery:foodRecords.current?.uncertain===true,
    cancel: () => {if(!waterLock.current&&!mealLock.current) request.current?.abort();} };
}
