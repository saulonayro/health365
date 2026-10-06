(async function () {
  'use strict';
  const $ = id => document.getElementById(id);
  let appearanceDirty = false;
  function renderAppearance() {
    const appearance = Health365Preferences.get();
    $('theme').value = appearance.theme; $('text-scale').value = String(appearance.textScale); $('reduce-motion').checked = appearance.reduceMotion;
  }
  renderAppearance();
  $('appearance-form').addEventListener('change', () => { appearanceDirty = true; });
  window.addEventListener('health365:appearance', () => { if (!appearanceDirty) renderAppearance(); });
  $('appearance-form').addEventListener('submit', event => {
    event.preventDefault();
    try { Health365Preferences.set({ theme: $('theme').value, textScale: Number($('text-scale').value), reduceMotion: $('reduce-motion').checked }); appearanceDirty = false; $('appearance-status').textContent = 'Aparência salva neste dispositivo.'; }
    catch (error) { $('appearance-status').textContent = error.message; }
  });
  let busy = false, user;
  const status = text => { $('prisma-status').textContent = text; };
  function render(p) {
    $('nickname').value = p.assistant_nickname; $('interests').value = p.interests; $('retention').value = String(p.retention_days);
    $('memory').checked = p.memory_enabled; $('progress-sharing').checked = p.share_progress; $('inactivity').checked = p.inactivity_enabled;
  }
  async function action(run) {
    if (busy) return;
    busy = true; $('prisma-fields').disabled = true;
    try { await run(); } catch (error) { status(error.message); }
    finally { busy = false; $('prisma-fields').disabled = false; }
  }
  $('prisma-form').addEventListener('submit', event => {
    event.preventDefault();
    const payload = { assistant_nickname: $('nickname').value.trim(), interests: $('interests').value.trim(), retention_days: Number($('retention').value), memory_enabled: $('memory').checked, share_progress: $('progress-sharing').checked, inactivity_enabled: $('inactivity').checked };
    action(async () => {
      status('Salvando…');
      if (payload.inactivity_enabled && window.Capacitor?.isNativePlatform?.()) {
        const p = await Health365LocalNotifications.requestPermissions();
        if (p.display !== 'granted') throw new Error('Ative a permissão de notificações no aparelho antes de habilitar este lembrete.');
      }
      const data = await Health365Prisma.request('settings', payload); render(data.preferences);
      status('Preferências salvas na sua conta.');
      if (window.Health365Engagement) await Health365Engagement.refresh(user);
    });
  });
  $('clear-memory').addEventListener('click', () => $('clear-dialog').showModal());
  $('clear-dialog').addEventListener('close', () => {
    if ($('clear-dialog').returnValue === 'delete') action(async () => { await Health365Prisma.request('clear'); status('Conversas salvas apagadas.'); });
  });
  try {
    user = await Health365Auth.currentUser();
    if (!user) { status('Entre na sua conta para configurar a Prisma. A aparência continua disponível.'); return; }
    const data = await Health365Prisma.request('preferences'); render(data.preferences);
    $('prisma-fields').disabled = false; status('Preferências carregadas. Memória e resumo são opcionais.');
  } catch (error) { status(error.message + ' A aparência continua disponível.'); }
})();
