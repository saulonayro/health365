import { useEffect, useRef, useState } from 'react';
import { MAX_QUESTION, historyConversation, messageError, newConversation, validateReply } from './model.js';

export function usePrisma(api, auth) {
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
  const sequence = useRef(0), account = useRef(null), request = useRef(null), verification = useRef(null), busyRef = useRef(false);
  const active = chats.find(chat => chat.id === activeId) || chats[0];
  function invalidate() {
    sequence.current++; request.current?.abort(); busyRef.current = false; setBusy(false);
    setConsent(false); setUseMemory(false); setUseProgress(false); setError('');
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
        const fresh = newConversation(); setChats([fresh]); setActiveId(fresh.id); setPreferences(null); setNotice(''); setReady(false);
        account.current = identity;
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
    setChats(previous => previous.map(chat => chat.id === active.id ? { ...chat, draft: text } : chat));
    setConsent(false); setError('');
  }
  function select(id) { invalidate(); setActiveId(id); }
  function start() {
    invalidate(); const chat = newConversation();
    setChats(previous => [chat, ...previous].slice(0, 20)); setActiveId(chat.id); setNotice('Novo chat aberto. A memória do banco não foi apagada.');
  }
  function rename(id, title) { setChats(previous => previous.map(chat => chat.id === id ? { ...chat, title: title.trim().slice(0, 80) } : chat)); }
  function context(kind, value) {
    setConsent(false); kind === 'memory' ? setUseMemory(value) : setUseProgress(value);
  }
  const canSend = Boolean(ready && session?.access_token && consent && active?.draft.trim() && !busy);
  async function send() {
    if (!canSend || busyRef.current) return;
    const text = active.draft.trim();
    if (text.length > MAX_QUESTION) { setError('Escreva uma mensagem de até 800 caracteres.'); return; }
    const current = ++sequence.current, id = active.id;
    const controller = new AbortController(); request.current = controller;
    busyRef.current = true; setBusy(true); setError(''); setNotice('');
    const payload = { question: text, consent: true };
    if (useMemory && preferences?.memory_enabled) { payload.useMemory = true; payload.requestId = crypto.randomUUID(); }
    if (useProgress && preferences?.share_progress) payload.personalize = true;
    try {
      const reply = validateReply(await api.request('chat', payload, controller.signal));
      if (current !== sequence.current) return;
      setChats(previous => previous.map(chat => chat.id === id ? { ...chat, draft: '', title: chat.messages.length ? chat.title : text.slice(0, 55),
        messages: [...chat.messages, { id: crypto.randomUUID(), role: 'user', text },
          { id: crypto.randomUUID(), role: 'assistant', text: reply.answer, sources: reply.sources, origin: reply.origin }].slice(-20) } : chat));
      if (payload.useMemory) setNotice(reply.memorySaved ? 'Pergunta e resposta salvas na memória autorizada.' : reply.memoryWarning || 'Esta resposta não foi salva na memória.');
      if (reply.origin === 'groq') setConnection('Prisma respondeu nesta sessão');
    } catch (failure) { if (current === sequence.current) setError(messageError(failure)); }
    finally {
      if (current === sequence.current) { busyRef.current = false; setBusy(false); setConsent(false); setUseMemory(false); setUseProgress(false); }
    }
  }
  return { chats, active, session, preferences, ready, checking, busy, consent, setConsent, useMemory, useProgress, context,
    error, notice, connection, canSend, edit, select, start, rename, send, verify, cancel: () => request.current?.abort() };
}
