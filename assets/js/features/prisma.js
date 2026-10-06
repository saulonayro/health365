(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const question = $('question'), consent = $('consent'), send = $('send'), check = $('check');
  const api = window.Health365Prisma;
  let preferences = null, preferenceVersion = 0;
  async function loadPreferences() {
    const version = ++preferenceVersion;
    $('use-memory').disabled = $('use-progress').disabled = true;
    $('use-memory').checked = $('use-progress').checked = false;
    if (!session?.access_token) return;
    try {
      const data = await api.request('preferences');
      if (version !== preferenceVersion) return;
      preferences = data.preferences;
      $('use-memory').disabled = !preferences.memory_enabled;
      $('use-progress').disabled = !preferences.share_progress;
      $('memory-status').textContent = `Apelido: ${preferences.assistant_nickname}. Memória ${preferences.memory_enabled ? 'disponível ('+preferences.retention_days+' dias)' : 'desligada'}; resumo ${preferences.share_progress ? 'disponível' : 'desligado'}. Autorize cada pergunta abaixo.`;
      if (preferences.memory_enabled) {
        const history = await api.request('history');
        if (version !== preferenceVersion || conversationStarted) return;
        for (const turn of history.turns) { appendMessage('Você', turn.question); appendMessage('Prisma', turn.answer, turn.source_ids.map(id=>({id})), 'groq'); }
      }
    } catch (error) { if (version === preferenceVersion) $('memory-status').textContent = error.message; }
  }
  // IDs e destinos controlados: links não são gerados pelo modelo.
  const references = new Map([
    ['who-activity', ['Atividade física — OMS', 'https://www.who.int/news-room/fact-sheets/detail/physical-activity']],
    ['medline-sleep', ['Sono saudável — MedlinePlus', 'https://medlineplus.gov/healthysleep.html']],
    ['medline-water', ['Desidratação — MedlinePlus', 'https://medlineplus.gov/dehydration.html']],
    ['ms-food', ['Guias Alimentares — Ministério da Saúde', 'https://www.gov.br/saude/pt-br/composicao/saps/promocao-da-saude/guias-alimentares']],
    ['health365-guide', ['Como funciona o Health365', '/pages/landing.html#como-funciona']]
  ]);
  let configured = false, session = null, busy = false, verified = false, sequence = 0, conversationStarted = false, controller, statusController;
  function updateControls() {
    send.disabled = !configured || !session?.access_token || busy || !consent.checked || !question.value.trim();
    question.disabled = consent.disabled = busy;
    $('use-memory').disabled = busy || !preferences?.memory_enabled;
    $('use-progress').disabled = busy || !preferences?.share_progress;
    $('cancel').hidden = !busy;
    send.textContent = busy ? 'Aguardando resposta…' : 'Enviar mensagem';
    $('question-form').setAttribute('aria-busy', String(busy));
    $('session-hint').replaceChildren();
    if (!session?.access_token) {
      const link = document.createElement('a');
      link.href = 'entrar.html';
      link.textContent = 'Entre na conta Health365';
      $('session-hint').append(link, ' no site e volte a este painel para enviar perguntas.');
    }
  }
  function setSession(next) {
    const changed = session?.user?.id !== next?.user?.id;
    if (changed) { reset(); conversationStarted = false; verified = false; preferences = null; }
    session = next;
    updateControls();
    if (changed) { loadPreferences(); verifyConfiguration(); }
  }
  function reset() {
    conversationStarted = true;
    sequence++;
    controller?.abort();
    busy = false;
    $('use-memory').checked = $('use-progress').checked = false;
    $('messages').replaceChildren();
    $('messages').hidden = true;
    $('welcome').hidden = false;
    question.value = '';
    question.style.height = '';
    question.setAttribute('aria-invalid', 'false');
    consent.checked = false;
    $('form-error').textContent = '';
    updateControls();
  }
  async function verifyConfiguration() {
    statusController?.abort();
    const current = new AbortController();
    statusController = current;
    check.disabled = true;
    $('connection-status').textContent = 'Verificando configuração…';
    try {
      const data = await api.request('status', {}, current.signal);
      if (statusController !== current) return;
      configured = data.ready === true;
      $('connection-status').textContent = configured ? (verified ? 'Conexão real testada nesta conversa.' : 'Configuração disponível. Falta testar uma resposta real.') : 'Aguardando configuração da GroqCloud.';
      $('connection-detail').textContent = verified ? 'Uma pergunta foi respondida pela GroqCloud nesta sessão.' : 'Nenhuma resposta da IA foi recebida.';
    } catch {
      if (statusController !== current) return;
      configured = false;
      $('connection-status').textContent = 'Prisma indisponível ou conta desconectada.';
      $('connection-detail').textContent = 'Entre na sua conta, verifique a conexão e tente novamente. As demais funções do Health365 continuam disponíveis.';
    } finally {
      if (statusController === current) {
        check.disabled = false;
        $('connection-status').classList.toggle('ready', configured);
        updateControls();
      }
    }
  }
  function appendMessage(label, text, sources = [], origin = '') {
    $('welcome').hidden = true;
    $('messages').hidden = false;
    const block = document.createElement('article');
    block.className = `message${label === 'Prisma' ? ' answer' : ''}`;
    const author = document.createElement('strong');
    author.textContent = label;
    const paragraph = document.createElement('p');
    paragraph.textContent = text;
    block.append(author, paragraph);
    if (sources.length) {
      const list = document.createElement('ul');
      sources.forEach(source => {
        const entry = references.get(source.id);
        if (!entry) return;
        const item = document.createElement('li'), link = document.createElement('a');
        [link.textContent, link.href] = entry;
        if (link.protocol === 'https:') { link.target = '_blank'; link.rel = 'noopener noreferrer'; }
        item.append(link); list.append(item);
      });
      block.append(list);
    }
    if (origin) {
      const note = document.createElement('small');
      note.textContent = origin === 'groq' ? (sources.length ? 'Resposta educativa da Prisma. Confirme as informações nas fontes.' : 'Conversa gerada por IA; não é orientação clínica.') : 'Orientação de segurança do Health365; nenhuma chamada à IA para esta resposta.';
      block.append(note);
    }
    $('messages').append(block);
    while ($('messages').children.length > 20) $('messages').firstElementChild.remove();
  }
  async function submit(event) {
    event.preventDefault();
    if (send.disabled || busy) return;
    const text = question.value.trim();
    if (!text || text.length > 800) {
      question.setAttribute('aria-invalid', 'true');
      $('form-error').textContent = 'Escreva uma mensagem de até 800 caracteres.';
      question.focus(); return;
    }
    const turn = ++sequence;
    conversationStarted = true;
    const useMemory = $('use-memory').checked && !$('use-memory').disabled;
    const personalize = $('use-progress').checked && !$('use-progress').disabled;
    controller = new AbortController();
    busy = true;
    $('form-error').textContent = '';
    updateControls();
    try {
      const payload = { question: text, consent: true };
      if (useMemory) { payload.useMemory = true; payload.requestId = crypto.randomUUID(); }
      if (personalize) payload.personalize = true;
      const data = await api.request('chat', payload, controller.signal);
      if (turn !== sequence) return;
      if (typeof data.answer !== 'string' || !Array.isArray(data.sources) || !['groq', 'safety'].includes(data.origin)) throw new Error('Resposta inesperada. Tente novamente.');
      appendMessage('Você', text);
      appendMessage('Prisma', data.answer, data.sources, data.origin);
      if (payload.useMemory) $('memory-status').textContent = data.memorySaved ? 'Esta pergunta e resposta foram salvas na memória.' : data.memoryWarning || 'Esta resposta não foi salva na memória.';
      question.value = ''; question.style.height = '';
      if (data.origin === 'groq') {
        verified = true;
        $('connection-status').textContent = 'Conexão real testada nesta conversa.';
        $('connection-detail').textContent = 'Uma pergunta foi respondida pela GroqCloud nesta sessão.';
      }
    } catch (error) {
      if (turn !== sequence) return;
      $('form-error').textContent = error.name === 'AbortError' ? 'Envio cancelado. Sua pergunta foi preservada.' : error.name === 'TimeoutError' ? 'A resposta demorou demais. Sua pergunta foi preservada; tente novamente.' : error.message === 'Failed to fetch' ? 'Não foi possível alcançar o servidor. Verifique a conexão e tente novamente.' : error.message;
    } finally {
      if (turn === sequence) { busy = false; consent.checked = false; $('use-memory').checked = $('use-progress').checked = false; updateControls(); question.focus(); }
    }
  }
  question.addEventListener('input', () => {
    consent.checked = false;
    question.setAttribute('aria-invalid', 'false');
    $('form-error').textContent = '';
    question.style.height = 'auto'; question.style.height = `${Math.min(question.scrollHeight, 240)}px`;
    updateControls();
  });
  question.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); $('question-form').requestSubmit(); }
  });
  consent.addEventListener('change', updateControls);
  document.querySelectorAll('[data-question]').forEach(button => button.addEventListener('click', () => {
    if (busy) return;
    question.value = button.dataset.question;
    question.dispatchEvent(new Event('input'));
    question.focus();
  }));
  $('question-form').addEventListener('submit', submit);
  $('reset').addEventListener('click', () => { reset(); question.focus(); });
  $('cancel').addEventListener('click', () => controller?.abort());
  check.addEventListener('click', verifyConfiguration);
  window.addEventListener('pagehide', () => { sequence++; controller?.abort(); statusController?.abort(); });
  // Somente sessão: não chamar profile(), requireProfile() ou consultar tabelas.
  const auth = window.supabaseClient?.auth;
  auth?.onAuthStateChange((_event, next) => setSession(next));
  auth?.getSession().then(({ data }) => setSession(data?.session || null)).catch(() => setSession(null));
  ['use-memory','use-progress'].forEach(id => $(id).addEventListener('change',()=>{consent.checked=false;updateControls();}));
  updateControls();
  verifyConfiguration();
})();
