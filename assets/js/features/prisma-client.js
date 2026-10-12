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
        if (!response.ok) {
          const message = payload.workoutPreferences && response.status === 400 && body.code === 'INVALID_REQUEST'
            ? 'O servidor da Prisma não aceitou este pedido de treino. A integração precisa ser atualizada; suas escolhas foram mantidas. Isso não é um erro no tamanho da sua pergunta.'
            : body.message || 'Não foi possível acessar a Prisma. Verifique sua sessão e tente novamente.';
          const failure = new Error(message);
          if (typeof body.code === 'string' && /^[A-Z_]{1,64}$/.test(body.code)) failure.code = body.code;
          failure.status = response.status;
          throw failure;
        }
        return body;
      } finally { clearTimeout(timer); signal?.removeEventListener('abort', abort); }
    }
  };
})();
