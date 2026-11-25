(function () {
  'use strict';
  const key = 'health365:display:v1';
  const visualRefreshKey = 'health365:visual-refresh:v1';
  const defaults = { theme: 'system', textScale: 1, reduceMotion: false };
  let preferences = { ...defaults }, sleeping = false;
  let visualRefreshEnabled = true;
  try { visualRefreshEnabled = localStorage.getItem(visualRefreshKey) !== 'off'; } catch {}
  function normalize(value) {
    return { theme: ['light', 'dark', 'system'].includes(value?.theme) ? value.theme : 'system',
      textScale: [1, 1.25, 1.5, 2].includes(value?.textScale) ? value.textScale : 1,
      reduceMotion: value?.reduceMotion === true };
  }
  try { preferences = normalize(JSON.parse(localStorage.getItem(key))); } catch {}
  const media = window.matchMedia?.('(prefers-color-scheme: dark)');
  function apply() {
    const dark = sleeping || preferences.theme === 'dark' || (preferences.theme === 'system' && media?.matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.dataset.textScale = String(preferences.textScale);
    document.documentElement.dataset.reduceMotion = String(preferences.reduceMotion);
    document.documentElement.style.setProperty('--text-scale', preferences.textScale);
    window.dispatchEvent(new CustomEvent('health365:appearance', { detail: { ...preferences, sleeping, dark } }));
  }
  function applyVisualRefresh() {
    document.documentElement.dataset.visualRefresh = visualRefreshEnabled ? 'enabled' : 'disabled';
    if (typeof document.querySelector !== 'function') return;
    let stylesheet = document.querySelector('link[data-health365-visual-refresh]');
    if (!stylesheet) {
      const source = [...document.scripts].find(script => script.src && /\/assets\/js\/core\/preferences\.js(?:[?#]|$)/.test(script.src));
      if (!source || !document.head) return;
      stylesheet = document.createElement('link');
      stylesheet.rel = 'stylesheet';
      stylesheet.href = new URL('../../css/visual-refresh.css', source.src).href;
      stylesheet.dataset.health365VisualRefresh = '';
      document.head.append(stylesheet);
    }
    stylesheet.disabled = !visualRefreshEnabled;
  }
  applyVisualRefresh();
  window.Health365Preferences = {
    get: () => ({ ...preferences }), normalize,
    getVisualRefresh: () => visualRefreshEnabled,
    setVisualRefresh(value) {
      const next = value === true;
      try { localStorage.setItem(visualRefreshKey, next ? 'on' : 'off'); }
      catch { throw new Error('Não foi possível salvar esta opção neste dispositivo.'); }
      visualRefreshEnabled = next;
      applyVisualRefresh();
    },
    set(value) {
      const next = normalize(value);
      try { localStorage.setItem(key, JSON.stringify(next)); } catch { throw new Error('Não foi possível salvar as preferências neste dispositivo.'); }
      preferences = next; apply();
    },
    setSleeping(value) { const next = value === true; if (sleeping === next) return; sleeping = next; apply(); }
  };
  media?.addEventListener?.('change', apply);
  window.addEventListener('storage', event => {
    if (event.key === key) { try { preferences = normalize(JSON.parse(event.newValue)); } catch { preferences = { ...defaults }; } apply(); }
    if (event.key === visualRefreshKey) { visualRefreshEnabled = event.newValue !== 'off'; applyVisualRefresh(); }
  });
  apply();
  let registeredChart = null;
  function chartTokens() {
    const tokens = getComputedStyle(document.documentElement);
    return { text: tokens.getPropertyValue('--ui-muted').trim(), grid: tokens.getPropertyValue('--ui-border').trim() };
  }
  function chartsAppearance() {
    const Chart = window.Chart;
    if (!Chart?.register || !Chart.defaults) return;
    Chart.defaults.color = chartTokens().text;
    Chart.defaults.font.size = 12 * preferences.textScale;
    if (registeredChart !== Chart) { Chart.register({
      id: 'health365-appearance',
      beforeUpdate(chart) {
        const tokens = chartTokens();
        const color = tokens.text;
        const options = chart.options;
        options.color = color;
        for (const plugin of ['title','subtitle','legend']) {
          if (!options.plugins?.[plugin]) continue;
          if (plugin === 'legend') options.plugins.legend.labels.color = color;
          else options.plugins[plugin].color = color;
        }
        for (const scale of Object.values(options.scales || {})) {
          if (scale.ticks) scale.ticks.color = color;
          if (scale.title) scale.title.color = color;
          if (scale.grid) scale.grid.color = tokens.grid;
        }
      }
    }); registeredChart = Chart; }
    document.querySelectorAll('canvas').forEach(canvas => Chart.getChart(canvas)?.update('none'));
  }
  window.addEventListener('health365:appearance', chartsAppearance);
  document.addEventListener('DOMContentLoaded', () => {
    import('./site-footer.js').catch(() => {}); // O rodapé HTML original permanece como fallback.
    import('./app-navigation.js').catch(() => {});
    import('./mobile-navigation.js').catch(() => {}); // Em falha, permanece a navegação original.
    if (window.supabaseClient?.auth) import('../features/sleep-mode.js').catch(() => {});
    if (window.supabaseClient?.auth) import('../features/exercise-sync.js').catch(() => {});
    chartsAppearance();
      const visualRefreshToggle = document.querySelector('[data-visual-refresh-toggle]');
      if (visualRefreshToggle) {
        visualRefreshToggle.checked = visualRefreshEnabled;
        visualRefreshToggle.addEventListener('change', () => {
          const status = document.querySelector('[data-visual-refresh-status]');
          try {
            window.Health365Preferences.setVisualRefresh(visualRefreshToggle.checked);
            if (status) status.textContent = visualRefreshToggle.checked
              ? 'A aparência renovada está ativa neste dispositivo.'
              : 'A aparência anterior foi restaurada. As mudanças técnicas continuam ativas.';
          } catch (error) {
            visualRefreshToggle.checked = visualRefreshEnabled;
            if (status) status.textContent = error.message;
          }
        });
      }
      // Seletores em lista seguem ordem do DOM, não prioridade: `header` ganhava
      // dos descendentes e criava uma quarta célula/linha solta no cabeçalho.
      const host = document.querySelector('header .nav-menu') || document.querySelector('header nav') || document.querySelector('header');
      // Páginas secundárias já têm retorno próprio; não injetar a quarta ação
      // com a classe branca da HUD num cabeçalho de leitura claro.
      const isPublicLanding = document.body?.classList.contains('landing-page') || host?.closest('.landing-header');
      // Login e cadastro são fluxos públicos: configurações da conta só fazem
      // sentido depois da autenticação e não devem aparecer como atalho solto.
      const isAuthScreen = document.body?.classList.contains('auth-page');
      if (host && !isPublicLanding && !isAuthScreen && !host.closest('.metric-page-header') && !host.querySelector('a[href="preferencias.html"]')) {
        const link = document.createElement('a'); link.href = 'preferencias.html';
        link.className = 'nav-link preferences-link';
        const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        icon.setAttribute('class', 'ui-icon'); icon.setAttribute('aria-hidden', 'true'); icon.setAttribute('viewBox', '0 0 24 24');
        // Desenho estático inline: funciona também no pacote Android e em file://.
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', 'm9 3-.5 2.2-1.8 1L4.6 5.5 2.6 9l1.6 1.5v3L2.6 15l2 3.5 2.1-.7 1.8 1L9 21h4l.5-2.2 1.8-1 2.1.7 2-3.5-1.6-1.5v-3L19.4 9l-2-3.5-2.1.7-1.8-1L13 3Z');
        const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); circle.setAttribute('cx','11'); circle.setAttribute('cy','12'); circle.setAttribute('r','3');
        icon.append(path, circle); link.append(icon, document.createTextNode('Configurações')); host.append(link);
      }
  });
})();
