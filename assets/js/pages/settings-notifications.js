(async function () {
  'use strict';
  const form = document.getElementById('notification-form');
  const fields = document.getElementById('notification-fields');
  const toggle = document.getElementById('daily-reminder');
  const time = document.getElementById('reminder-time');
  const status = document.getElementById('notification-status');
  let busy = true;
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || fields.disabled) return;
    time.removeAttribute('aria-invalid');
    if (toggle.checked && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time.value)) {
      time.setAttribute('aria-invalid', 'true'); time.focus();
      status.textContent = 'Escolha um horário para ativar o lembrete, ou desligue a opção.';
      return;
    }
    busy = true; fields.disabled = true; form.setAttribute('aria-busy','true');
    status.textContent = 'Salvando notificações…';
    try {
      if (toggle.checked) await Health365Push.enable(time.value);
      else await Health365Push.disable();
      status.textContent = toggle.checked ? 'Lembrete diário salvo.' : 'Lembrete diário desativado.';
    } catch (error) {
      status.textContent = error.message + ' As alterações não foram confirmadas. Tente salvar novamente.';
    } finally { busy = false; fields.disabled = false; form.setAttribute('aria-busy','false'); }
  });
  try {
    const user = await Health365Auth.currentUser();
    if (!user) { status.textContent = 'Entre na sua conta para configurar notificações.'; return; }
    const current = await Health365Push.status();
    if (!current.supported) { status.textContent = 'Este ambiente não oferece notificações. Use o aplicativo Android ou um navegador compatível com HTTPS.'; return; }
    toggle.checked = current.enabled; time.value = current.reminderTime || '20:00';
    fields.disabled = false; busy = false;
    status.textContent = current.permission === 'denied' ? 'As notificações estão bloqueadas. Libere a permissão nas configurações do aparelho ou navegador.' : (current.enabled ? 'Lembrete diário ativo.' : 'Lembrete diário desativado.');
  } catch (error) {
    status.textContent = 'Não foi possível consultar notificações. Recarregue a página para tentar novamente. ' + error.message;
  }
})();
