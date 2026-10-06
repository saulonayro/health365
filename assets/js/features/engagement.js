(function () {
  'use strict';
  const id = 36504;
  const native = () => window.Capacitor?.isNativePlatform?.() === true;
  let epoch = 0;
  window.Health365Engagement = {
    async refresh(user) {
      const turn = ++epoch;
      if (!user) return;
      const { data: prefs, error } = await supabaseClient.from('prisma_preferences').select('inactivity_enabled').eq('user_id', user.id).maybeSingle();
      if (error) throw new Error('Não foi possível atualizar o lembrete de retorno.');
      if (turn !== epoch) return;
      if (native()) await Health365LocalNotifications.cancel({ notifications: [{ id }] });
      if (!prefs?.inactivity_enabled) return;
      const { error: touchError } = await supabaseClient.rpc('prisma_touch_activity');
      if (touchError) throw new Error('Não foi possível registrar a atividade do aplicativo.');
      if (turn !== epoch || !native()) return;
      const permission = await Health365LocalNotifications.checkPermissions();
      if (turn !== epoch || permission.display !== 'granted') return;
      await Health365LocalNotifications.schedule({ notifications: [{ id, title: 'Health365 · Seu espaço está aqui', body: 'Faz um tempo que você não registra por aqui. Se quiser, retome no seu ritmo.', schedule: { at: new Date(Date.now() + 14 * 86400000) }, isExactNotification: false }] });
      if (turn !== epoch) await Health365LocalNotifications.cancel({ notifications: [{ id }] });
    },
    async cancel() { epoch++; if (native()) await Health365LocalNotifications.cancel({ notifications: [{ id }] }); }
  };
  function refresh() { Health365Auth.currentUser().then(user => Health365Engagement.refresh(user)).catch(() => {}); }
  document.addEventListener('DOMContentLoaded', refresh);
  window.addEventListener('health365:metric-saved', refresh);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
})();
