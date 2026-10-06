(function () {
  'use strict';
  const endpoint = () => `${HEALTH365_CONFIG.supabaseUrl}/functions/v1/prisma-test`;
  window.Health365Prisma = {
    async request(action, payload = {}, signal) {
      const { data, error } = await supabaseClient.auth.getSession();
      if (error || !data?.session?.access_token) throw new Error('Entre na sua conta Health365.');
      const controller = new AbortController();
      const abort = () => controller.abort();
      signal?.addEventListener('abort', abort, { once: true });
      if (signal?.aborted) controller.abort();
      const timer = setTimeout(abort, action === 'chat' ? 38000 : 12000);
      try {
        const response = await fetch(`${endpoint()}/${action}`, {
          method: action === 'status' ? 'GET' : 'POST',
          headers: { apikey: HEALTH365_CONFIG.supabasepublishablekey, Authorization: `Bearer ${data.session.access_token}`, 'Content-Type': 'application/json' },
          ...(action === 'status' ? {} : { body: JSON.stringify(payload) }), signal: controller.signal, cache: 'no-store'
        });
        const body = await response.json();
        if (!response.ok) throw new Error(body.message || 'Não foi possível acessar a Prisma. Verifique sua sessão e tente novamente.');
        return body;
      } finally { clearTimeout(timer); signal?.removeEventListener('abort', abort); }
    }
  };
})();
