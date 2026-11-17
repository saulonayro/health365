const CACHE_NAME = 'health365-v45';
const STATIC_ASSETS = [
  './assets/js/features/friends.js',
  './assets/js/features/friends-ui.js',
  './assets/mascot/heart-runner-body.png',
  './assets/css/streak-thaw.css',
  './assets/mascot/heart-runner-ready.png',
  './assets/mascot/heart-runner-active.png',
  './assets/mascot/heart-runner-frozen.png',
    './pages/comunidade.html','./assets/css/community.css','./assets/js/pages/community.js','./assets/js/features/community.js','./assets/js/features/achievement-story.js',
    './assets/js/mobile/story-share.js',
    './assets/css/settings-shell.css','./assets/js/core/settings-navigation.js',
    './pages/conta.html','./assets/css/conta.css','./assets/js/pages/conta.js','./assets/js/features/account-services.js','./assets/js/features/weekly-comparison.js',
    './assets/css/brand.css', './assets/icons/health365-brand.svg', './assets/icons/health365-heart.svg',
    './assets/icons/health365-brand-ink.svg', './assets/icons/prisma-mark.svg',
    './assets/css/home.css', './assets/css/site-footer.css', './assets/js/core/site-footer.js', './assets/css/streak-presentation.css', './assets/css/streak-widget.css', './assets/js/features/streak.js', './assets/js/features/streak-widget.js',
    './pages/relogio.html', './assets/css/relogio.css', './assets/js/pages/relogio.js', './assets/js/mobile/watch-bridge.js',
    './pages/treinos-arquivos.html', './assets/css/workout-files.css', './assets/js/pages/workout-files.js', './assets/js/features/workout-file-draft.js',
    './index.html', './pages/landing.html', './pages/entrar.html', './pages/registro.html', './pages/onboarding.html',
    './pages/recuperar-senha.html', './pages/nova-senha.html', './pages/dashboard.html', './pages/perfil.html',
    './pages/historico.html', './pages/relatorios.html', './pages/sono.html', './pages/atividade.html', './pages/treinos.html', './pages/treino-editar.html', './pages/alimentacao.html', './pages/contato.html',
    './pages/mobile-diagnostico.html', './manifest.json', './assets/icons/avatar.svg', './assets/icons/icon.svg',
    './assets/icons/pwa-192.png', './assets/icons/pwa-512.png', './assets/icons/pwa-maskable-512.png',
    './assets/images/health365-logo.png', './assets/images/health365-logo-night.png',
    './assets/css/paleta-profissional.css', './assets/css/landing.css', './assets/css/session-transition.css',
    './assets/css/preferences.css', './assets/js/core/preferences.js', './assets/js/core/page-transition.js',
    './assets/css/metric-page.css', './assets/css/sono.css', './assets/js/pages/sono.js', './assets/js/features/sleep-mode.js',
    './assets/js/features/sleep-engine.js', './assets/js/features/sleep-sync.js',
    './assets/css/responsive.css', './assets/js/auth/landing.js', './assets/js/features/pwa-install.js',
    './assets/js/core/config.js', './assets/js/core/supabase-client.js', './assets/js/core/data-utils.js',
    './assets/js/core/auth-fields.js', './assets/css/atividade.css', './assets/js/features/activity-core.js',
    './assets/js/mobile/geolocation.js', './assets/js/pages/atividade.js', './assets/js/features/exercise-sync.js',
    './assets/js/core/app.js', './assets/js/core/notifications.js', './assets/css/notifications.css',
    './assets/vendor/supabase-js.js', './assets/vendor/chart-js.js', './assets/js/mobile/native-diagnostic.js'
];
self.addEventListener('install', event => {
    event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(STATIC_ASSETS)));
    self.skipWaiting();
});
self.addEventListener('activate', event => {
    event.waitUntil(caches.keys()
        .then(keys => Promise.all(keys.filter(key => key.startsWith('health365-') && key !== CACHE_NAME).map(key => caches.delete(key))))
        .then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
    const url = new URL(event.request.url);
    const scope = new URL(self.registration.scope);
    if (event.request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname) ||
        url.search || !/\\.(html|css|js|svg|png|jpg|jpeg|webp|json)$/i.test(url.pathname)) return;
    event.respondWith((async () => {
        const cache = await caches.open(CACHE_NAME);
        try {
            const response = await fetch(event.request);
            if (response.ok && response.type === 'basic') {
                event.waitUntil(cache.put(event.request, response.clone()).catch(() => undefined));
            }
            return response;
        } catch {
            const cached = await cache.match(event.request);
            if (cached) return cached;
            if (event.request.mode === 'navigate') return new Response('Health365 offline. Reconecte e recarregue esta página.', {
                status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' }
            });
            return Response.error();
        }
    })());
});
self.addEventListener('push', event => {
    let payload = {};
    try { payload = event.data?.json() || {}; } catch { payload = { body: event.data?.text() }; }
    event.waitUntil(self.registration.showNotification(String(payload.title || 'Health365'), {
        body: String(payload.body || 'Um pequeno passo hoje ajuda a manter sua sequência saudável.'),
        icon: './assets/icons/icon.svg', badge: './assets/icons/icon.svg',
        tag: String(payload.tag || 'health365-reminder'), renotify: false,
        data: { url: './pages/dashboard.html' }, actions: [{ action: 'open', title: 'Abrir Health365' }]
    }));
});
self.addEventListener('notificationclick', event => {
    event.notification.close();
    // Destino fixo no escopo do app, nunca uma URL externa recebida em push.
    const target = new URL('pages/dashboard.html', self.registration.scope).href;
    event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windows => {
        const existing = windows.find(client => client.url.startsWith(self.registration.scope));
        return existing ? existing.focus().then(() => existing.navigate(target)) : clients.openWindow(target);
    }));
});
