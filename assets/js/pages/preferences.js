(async function () {
  'use strict';
  const $ = id => document.getElementById(id);
  let appearanceDirty = false, prismaDirty = false;
  window.addEventListener('beforeunload', event => {
    // Estas rotas são MPA: sair recarrega a página inteira, não troca um painel.
    if (appearanceDirty || prismaDirty) { event.preventDefault(); event.returnValue = ''; }
  });
  function renderAppearance() {
    const appearance = Health365Preferences.get();
    $('theme').value = appearance.theme; $('text-scale').value = String(appearance.textScale); $('reduce-motion').checked = appearance.reduceMotion;
  }
  if ($('appearance-form')) {
  renderAppearance();
  $('appearance-form').addEventListener('change', () => { appearanceDirty = true; });
  window.addEventListener('health365:appearance', () => { if (!appearanceDirty) renderAppearance(); });
  $('appearance-form').addEventListener('submit', event => {
    event.preventDefault();
    try { Health365Preferences.set({ theme: $('theme').value, textScale: Number($('text-scale').value), reduceMotion: $('reduce-motion').checked }); appearanceDirty = false; $('appearance-status').textContent = 'Aparência salva neste dispositivo.'; }
    catch (error) { $('appearance-status').textContent = error.message; }
  });
  }
  // Ajustes gerais e Prisma têm rotas separadas, com o mesmo dono das preferências.
  if (!$('prisma-form')) return;
  let busy = false, user;
  $('prisma-form').addEventListener('change', () => { prismaDirty = true; });
  const status = text => { $('prisma-status').textContent = text; };
  function render(p) {
    $('nickname').value = p.assistant_nickname; $('interests').value = p.interests; $('retention').value = String(p.retention_days);
    $('memory').checked = p.memory_enabled; $('progress-sharing').checked = p.share_progress; $('inactivity').checked = p.inactivity_enabled;
    $('memory-summary').value = p.memory_summary || '';
  }
  async function action(run) {
    if (busy) return;
    busy = true; $('prisma-fields').disabled = true; $('prisma-form').setAttribute('aria-busy', 'true');
    try { await run(); } catch (error) { status(error.message); }
    finally { busy = false; $('prisma-fields').disabled = !user; $('prisma-form').setAttribute('aria-busy', 'false'); }
  }
  $('prisma-form').addEventListener('submit', event => {
    event.preventDefault();
    const payload = { assistant_nickname: $('nickname').value.trim(), interests: $('interests').value.trim(), retention_days: Number($('retention').value), memory_enabled: $('memory').checked, share_progress: $('progress-sharing').checked, inactivity_enabled: $('inactivity').checked, memory_summary: $('memory-summary').value.trim() };
    if(payload.memory_summary.length>1200) { status('Reduza o resumo para até 1.200 caracteres.'); $('memory-summary').focus(); return; }
    action(async () => {
      status('Salvando…');
      if (payload.inactivity_enabled && window.Capacitor?.isNativePlatform?.()) {
        const p = await Health365LocalNotifications.requestPermissions();
        if (p.display !== 'granted') throw new Error('Ative a permissão de notificações no aparelho antes de habilitar este lembrete.');
      }
      const data = await Health365Prisma.request('settings', payload); render(data.preferences); prismaDirty = false;
      status('Preferências salvas na sua conta.');
      if (window.Health365Engagement) await Health365Engagement.refresh(user);
    });
  });
  const dialog = $('clear-dialog');
  $('clear-memory').addEventListener('click', () => { $('clear-status').textContent = ''; dialog.showModal(); });
  dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
  dialog.querySelector('form').addEventListener('submit', event => {
    if (event.submitter?.value !== 'delete') return;
    event.preventDefault();
    action(async () => {
      const buttons = [...dialog.querySelectorAll('button')]; buttons.forEach(button => { button.disabled = true; });
      $('clear-status').textContent = 'Apagando conversas…';
      try {
        await Health365Prisma.request('clear'); $('memory-summary').value=''; status('Conversas e resumo apagados.'); dialog.close(); $('clear-memory').focus();
      } catch (error) { $('clear-status').textContent = 'Não foi possível apagar as conversas. ' + error.message; throw error; }
      finally { buttons.forEach(button => { button.disabled = false; }); }
    });
  });
  try {
    user = await Health365Auth.currentUser();
    if (!user) { status('Entre na sua conta para configurar a Prisma. A aparência continua disponível.'); return; }
    const data = await Health365Prisma.request('preferences'); render(data.preferences);
    $('prisma-fields').disabled = false; status('Preferências carregadas. Memória e resumo são opcionais.');
  } catch (error) { status(error.message + ' A aparência continua disponível.'); }
})();
