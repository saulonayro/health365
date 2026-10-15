(function restoreLandingSession() {
  'use strict';
  const root = document.documentElement;
  const panel = document.getElementById('session-transition');
  const content = document.getElementById('landing-content');
  const title = document.getElementById('session-transition-title');
  const message = document.getElementById('session-transition-message');
  const actions = document.getElementById('session-transition-actions');
  const retry = document.getElementById('session-transition-retry');
  const back = document.getElementById('session-transition-back');
  const originalTitle = document.title;
  let generation = 0, active = false, controller, deadline, observedOwner;
  clearTimeout(window.Health365BootFallback);
  const invalidSession = error => error?.name === 'AuthSessionMissingError'
    || [401,403].includes(error?.status)
    || ['refresh_token_not_found','refresh_token_already_used','session_not_found'].includes(error?.code);
  function cancel() {
    generation++; active = false; clearTimeout(deadline); controller?.abort();
  }
  function presentation() {
    cancel(); delete root.dataset.sessionBoot;
    if (panel) { panel.hidden = true; panel.setAttribute('aria-busy', 'false'); }
    if (content) { content.inert = false; content.removeAttribute('aria-hidden'); }
    document.title = originalTitle;
  }
  function pending() {
    root.dataset.sessionBoot = 'checking';
    if (panel) { panel.hidden = false; panel.setAttribute('aria-busy', 'true'); }
    if (content) { content.inert = true; content.setAttribute('aria-hidden', 'true'); }
    if (actions) actions.hidden = true;
    if (title) title.textContent = 'Preparando seu Health365…';
    if (message) message.textContent = 'Estamos conferindo seu acesso.';
    if (retry) retry.disabled = true;
    document.title = 'Preparando seu acesso — Health365';
  }
  function failed(timedOut) {
    active = false; clearTimeout(deadline); root.dataset.sessionBoot = 'error';
    if (panel) panel.setAttribute('aria-busy', 'false');
    if (title) title.textContent = 'Não conseguimos preparar seu acesso';
    if (message) message.textContent = timedOut
      ? 'A verificação demorou mais que o esperado. Confira sua conexão e tente novamente.'
      : 'Não foi possível conferir sua conta agora. Confira sua conexão e tente novamente.';
    if (actions) actions.hidden = false;
    if (retry) { retry.disabled = false; retry.focus(); }
    document.title = 'Verificação de acesso indisponível — Health365';
  }
  // O SDK pode terminar depois do timeout. Só a tentativa atual pode navegar.
  function bounded(operation, signal) {
    return new Promise((resolve, reject) => {
      const stop = () => reject(new DOMException('Verificação interrompida', 'AbortError'));
      if (signal.aborted) { stop(); return; }
      signal.addEventListener('abort', stop, { once: true });
      Promise.resolve(operation).then(resolve, reject).finally(() => signal.removeEventListener('abort', stop));
    });
  }
  async function check() {
    if (active) return;
    cancel(); active = true; observedOwner = undefined;
    const attempt = generation, signal = (controller = new AbortController()).signal;
    let timedOut = false;
    const current = () => generation === attempt && !signal.aborted;
    pending();
    deadline = setTimeout(() => { timedOut = true; controller.abort(); }, 15000);
    try {
      if (window.Health365Recovery) {
        clearTimeout(deadline); window.location.replace('nova-senha.html'); return;
      }
      const { data, error } = await bounded(window.supabaseClient.auth.getSession(), signal);
      if (!current()) return;
      if (error) { if (invalidSession(error)) { presentation(); return; } throw error; }
      if (!data?.session) { presentation(); return; }
      const owner = data.session.user?.id;
      if (!owner || (observedOwner !== undefined && observedOwner !== owner)) { presentation(); return; }
      observedOwner = owner;
      let user;
      try { user = await bounded(window.Health365Auth.currentUser(), signal); }
      catch (failure) {
        if (current() && invalidSession(failure)) { presentation(); return; }
        throw failure;
      }
      if (!current()) return;
      if (!user || user.id !== owner) { presentation(); return; }
      const profile = await bounded(window.Health365Auth.profile(user.id), signal);
      if (!current()) return;
      clearTimeout(deadline);
      window.location.replace(profile?.perfil_completo ? 'dashboard.html' : 'onboarding.html');
    } catch {
      if (generation === attempt) failed(timedOut);
    }
  }
  const subscription = window.supabaseClient?.auth?.onAuthStateChange((event, session) => {
    const owner = session?.user?.id || null;
    if (event === 'PASSWORD_RECOVERY') { cancel(); window.location.replace('nova-senha.html'); return; }
    if (event === 'SIGNED_OUT' || (observedOwner !== undefined && observedOwner !== owner)) presentation();
    observedOwner = owner;
  })?.data?.subscription;
  retry?.addEventListener('click', check);
  back?.addEventListener('click', () => { presentation(); document.querySelector('.landing-login')?.focus(); });
  window.addEventListener('pagehide', () => { cancel(); subscription?.unsubscribe(); });
  // Uma página restaurada do cache de navegação não deve reutilizar uma verificação cancelada.
  window.addEventListener('pageshow', event => { if (event.persisted) window.location.reload(); });
  void check();
})();
