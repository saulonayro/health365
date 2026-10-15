(function () {
  'use strict';
  // Chamado pelo dispatcher Android; os donos dos formulários e dialogs
  // continuam decidindo se é seguro cancelar/navegar.
  window.Health365Navigation = Object.freeze({
    back(canGoBack) {
      const dialogs = [...document.querySelectorAll('dialog[open]')];
      const dialog = dialogs.at(-1);
      if (dialog) {
        dialog.returnValue = 'cancel';
        if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
        return 'overlay';
      }
      const more = document.querySelector('.mobile-navigation-more[open],.app-nav-more[open]');
      if (more) { more.open = false; more.querySelector('summary')?.focus(); return 'overlay'; }
      const page = location.pathname.split('/').pop();
      const route = page ? page.replace(/\.html$/, '') + '.html' : '';
      const publicPages = ['entrar.html','registro.html','recuperar-senha.html','nova-senha.html','politica-privacidade.html'];
      const editorDay = new URLSearchParams(location.search).get('dia');
      const destination = route === 'treino-editar.html'
        ? `treinos.html${/^[0-6]$/.test(editorDay || '') ? `?dia=${editorDay}` : ''}`
        : route === 'treinos-arquivos.html' ? 'treinos.html' : publicPages.includes(route) ? 'landing.html' : 'dashboard.html';
      if (canGoBack !== true && (route === 'dashboard.html' || route === 'landing.html' || route === 'index.html' || !route)) return 'root';
      const proceed = () => { if (canGoBack === true) history.back(); else location.assign(destination); };
      const event = new CustomEvent('health365:before-back', { cancelable: true, detail: { proceed } });
      if (!window.dispatchEvent(event)) return 'guarded';
      proceed();
      return canGoBack === true ? 'history' : 'home';
    }
  });
})();
