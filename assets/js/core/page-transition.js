(function () {
  'use strict';
  // Um único indicador visual. Não altera destinos, histórico, sessão ou guards.
  const root = new URL('../../../', document.currentScript.src);
  let phase = document.readyState === 'loading' ? 'loading' : null;
  let panel, title, message, actions, deadline, clickTimer, observer, expired = false;
  function localPage(value) {
    try {
      const url = new URL(value, location.href);
      return ['http:', 'https:', 'file:'].includes(url.protocol) && url.origin === root.origin &&
        (url.pathname === root.pathname || url.pathname === root.pathname + 'index.html' ||
        url.pathname.startsWith(root.pathname + 'pages/') && /^[-a-z0-9]+(?:\.html)?$/i.test(url.pathname.slice((root.pathname + 'pages/').length))) &&
        !(url.pathname === location.pathname && url.search === location.search);
    } catch { return false; }
  }
  function element(tag, className, text, parent) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    parent?.append(node); return node;
  }
  function mount() {
    if (panel || !document.body) return;
    observer?.disconnect();
    panel = element('dialog', 'session-transition page-transition'); panel.id = 'page-transition';
    panel.setAttribute('aria-labelledby', 'page-transition-title');
    panel.setAttribute('aria-describedby', 'page-transition-message');
    const content = element('div', 'session-transition-content', '', panel);
    const logo = element('div', 'session-logo', '', content); logo.setAttribute('aria-hidden', 'true');
    const image = element('img', 'session-heart', '', logo);
    image.alt = ''; image.width = 112; image.height = 112;
    image.src = new URL('assets/icons/health365-heart.svg', root).href;
    title = element('h2', '', 'Carregando seu Health365…', content); title.id = 'page-transition-title';
    message = element('p', '', '', content); message.id = 'page-transition-message';
    message.setAttribute('role', 'status'); message.setAttribute('aria-live', 'polite');
    actions = element('div', 'session-transition-actions', '', content);
    const close = element('button', '', 'Fechar carregamento', actions); close.type = 'button';
    close.addEventListener('click', hide);
    panel.addEventListener('cancel', event => { event.preventDefault(); hide(); });
    document.body.append(panel);
    render();
  }
  function render() {
    if (!panel || !phase) return;
    actions.hidden = !expired;
    panel.dataset.state = expired ? 'slow' : 'loading';
    panel.setAttribute('aria-busy', String(!expired));
    title.textContent = expired ? 'Está demorando mais que o esperado' : 'Carregando seu Health365…';
    message.textContent = expired ? 'Você pode fechar este aviso. A navegação ainda pode continuar; nenhum registro foi confirmado por esta tela.' :
      phase === 'leaving' ? 'Abrindo a próxima página.' : 'Preparando esta página para você.';
    if (!panel.open && typeof panel.showModal === 'function') panel.showModal();
    if (expired) actions.querySelector('button').focus({preventScroll: true});
  }
  function show(next) {
    if (phase === 'leaving') return;
    // A landing já tem um dono de verificação com recuperação própria.
    if (next === 'loading' && document.documentElement.hasAttribute('data-session-boot')) { phase = null; return; }
    phase = next; expired = false; clearTimeout(deadline); mount(); render();
    deadline = setTimeout(() => { if (phase) { expired = true; mount(); render(); } }, 15000);
  }
  function hide() {
    phase = null; expired = false; clearTimeout(deadline); clearTimeout(clickTimer);
    observer?.disconnect(); if (panel?.open) panel.close();
  }
  // No head, o body ainda não existe. Monta antes do restante da página carregar.
  if (!document.body) {
    observer = new MutationObserver(mount);
    observer.observe(document.documentElement, {childList: true});
  }
  if (phase) show('loading');
  document.addEventListener('DOMContentLoaded', () => { if (phase === 'loading') hide(); });
  // Window/bubble roda depois dos guards de formulário e handlers React/document.
  // Não previne o clique nem inventa um tempo mínimo para a animação.
  window.addEventListener('click', event => {
    const link = event.target.closest?.('a[href]');
    if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
      link.hasAttribute('download') || !['', '_self'].includes(link.target) || !localPage(link.href)) return;
    clearTimeout(clickTimer); clickTimer = setTimeout(() => { if (!event.defaultPrevented) show('leaving'); }, 0);
  });
  window.addEventListener('submit', event => {
    const form = event.target, button = event.submitter;
    if (event.defaultPrevented || form.method !== 'get' || !['', '_self'].includes(button?.formTarget || form.target) ||
      !localPage(button?.getAttribute('formaction') || form.action)) return;
    clearTimeout(clickTimer); clickTimer = setTimeout(() => { if (!event.defaultPrevented) show('leaving'); }, 0);
  });
  window.addEventListener('beforeunload', event => {
    setTimeout(() => { if (event.defaultPrevented) hide(); }, 0);
  });
  window.addEventListener('pagehide', hide);
  window.addEventListener('pageshow', event => { if (event.persisted) hide(); });
  window.addEventListener('beforeprint', hide);
})();
