(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const question = $('question'), consent = $('consent'), send = $('send'), check = $('check');
  const apiBase = `${location.protocol}//${location.hostname}:5510`;
  // IDs e destinos controlados: links não são gerados pelo modelo.
  const references = new Map([
    ['who-activity', ['Atividade física — OMS', 'https://www.who.int/news-room/fact-sheets/detail/physical-activity']],
    ['medline-sleep', ['Sono saudável — MedlinePlus', 'https://medlineplus.gov/healthysleep.html']],
    ['medline-water', ['Desidratação — MedlinePlus', 'https://medlineplus.gov/dehydration.html']],
    ['ms-food', ['Guias Alimentares — Ministério da Saúde', 'https://www.gov.br/saude/pt-br/composicao/saps/promocao-da-saude/guias-alimentares']],
    ['health365-guide', ['Como funciona o Health365', '/pages/landing.html#como-funciona']]
  ]);
  let configured = false, session = null, busy = false, verified = false, sequence = 0, controller, statusController;
  function updateControls() {
    send.disabled = !configured || !session?.access_token || busy || !consent.checked || !question.value.trim();
    question.disabled = consent.disabled = busy;
    $('cancel').hidden = !busy;
    send.textContent = busy ? 'Aguardando resposta…' : 'Enviar mensagem';
    $('question-form').setAttribute('aria-busy', String(busy));
    $('session-hint').replaceChildren();
    if (!session?.access_token) {
      const link = document.createElement('a');
      link.href = location.port === '5510' ? 'http://localhost:5500/pages/index.html' : '../../pages/index.html';
      link.textContent = 'Entre na conta Health365';
      $('session-hint').append(link, ' no site e volte a este painel para enviar perguntas.');
    }
  }
  function setSession(next) {
    if (session?.user?.id !== next?.user?.id) reset();
    session = next;
    updateControls();
  }
  function reset() {
    sequence++;
    controller?.abort();
    busy = false;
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
      const response = await fetch(`${apiBase}/api/assistant/status`, { signal: AbortSignal.any([current.signal, AbortSignal.timeout(5000)]), cache: 'no-store' });
      if (!response.ok) throw new Error('status');
      const data = await response.json();
      if (statusController !== current) return;
      configured = data.ready === true;
      $('connection-status').textContent = configured ? (verified ? 'Conexão real testada nesta conversa.' : 'Configuração disponível. Falta testar uma resposta real.') : 'Aguardando configuração da GroqCloud.';
      $('connection-detail').textContent = verified ? 'Uma pergunta foi respondida pela GroqCloud nesta sessão.' : 'Nenhuma resposta da IA foi recebida.';
    } catch {
      if (statusController !== current) return;
      configured = false;
      $('connection-status').textContent = 'Servidor de teste indisponível.';
      $('connection-detail').textContent = 'Inicie o servidor com pnpm test:assistant e verifique novamente.';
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
    controller = new AbortController();
    busy = true;
    $('form-error').textContent = '';
    updateControls();
    try {
      const response = await fetch(`${apiBase}/api/assistant/chat`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ question: text, consent: true }),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(38000)])
      });
      const data = await response.json();
      if (turn !== sequence) return;
      if (!response.ok) throw new Error(data.message || 'Não foi possível enviar a pergunta. Tente novamente.');
      if (typeof data.answer !== 'string' || !Array.isArray(data.sources) || !['groq', 'safety'].includes(data.origin)) throw new Error('Resposta inesperada. Tente novamente.');
      appendMessage('Você', text);
      appendMessage('Prisma', data.answer, data.sources, data.origin);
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
      if (turn === sequence) { busy = false; consent.checked = false; updateControls(); question.focus(); }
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
  if (location.port === '5510') {
    document.querySelector('.back-link').href = 'http://localhost:5500/pages/relatorios.html';
    document.querySelector('.brand').href = 'http://localhost:5500/pages/landing.html';
  }
  updateControls();
  verifyConfiguration();
})();
