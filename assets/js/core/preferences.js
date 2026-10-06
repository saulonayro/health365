(function () {
  'use strict';
  const key = 'health365:display:v1';
  const defaults = { theme: 'system', textScale: 1, reduceMotion: false };
  let preferences = { ...defaults }, sleeping = false;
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
  window.Health365Preferences = {
    get: () => ({ ...preferences }), normalize,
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
  });
  apply();
  let registeredChart = null;
  function chartsAppearance() {
    const Chart = window.Chart;
    if (!Chart?.register || !Chart.defaults) return;
    const dark = document.documentElement.dataset.theme === 'dark';
    Chart.defaults.color = dark ? '#e4f1f4' : '#53665f';
    Chart.defaults.font.size = 12 * preferences.textScale;
    if (registeredChart !== Chart) { Chart.register({
      id: 'health365-appearance',
      beforeUpdate(chart) {
        const dark = document.documentElement.dataset.theme === 'dark';
        const color = dark ? '#e4f1f4' : '#53665f';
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
          if (scale.grid) scale.grid.color = dark ? '#3b5967' : '#d5e2dd';
        }
      }
    }); registeredChart = Chart; }
    document.querySelectorAll('canvas').forEach(canvas => Chart.getChart(canvas)?.update('none'));
  }
  window.addEventListener('health365:appearance', chartsAppearance);
  document.addEventListener('DOMContentLoaded', () => {
    chartsAppearance();
      const host = document.querySelector('header .nav-menu, header nav, .user-info, .user-section, header');
      if (host && !host.querySelector('a[href="preferencias.html"]')) {
        const link = document.createElement('a'); link.href = 'preferencias.html';
        link.className = 'nav-link preferences-link'; link.textContent = 'Preferências'; host.append(link);
      }
  });
})();
