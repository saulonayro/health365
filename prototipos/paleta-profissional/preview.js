(function () {
  const pages = {
    dashboard: '../../pages/dashboard.html',
    login: '../../pages/entrar.html',
    perfil: '../../pages/perfil.html',
    relatorios: '../../pages/relatorios.html'
  };

  const page = new URLSearchParams(window.location.search).get('pagina') || 'dashboard';
  const variant = new URLSearchParams(window.location.search).get('variante');
  const frame = document.getElementById('previewFrame');
  frame.src = pages[page] || pages.dashboard;

  const setText = (doc, id, value) => {
    const element = doc.getElementById(id);
    if (element) element.textContent = value;
  };

  const setWidth = (doc, id, value) => {
    const element = doc.getElementById(id);
    if (element) element.style.width = value;
  };

  function populateDashboard(doc) {
    setText(doc, 'userName', 'João Vitor');
    setText(doc, 'welcomeMessage', 'Bom dia, João!');
    setText(doc, 'dailyTip', 'Você está perto de completar suas metas de hoje.');
    setText(doc, 'currentDate', 'terça-feira, 15 de setembro de 2026');
    setText(doc, 'currentTime', '11:48:32');
    setText(doc, 'sleepMetric', '7h 45min');
    setText(doc, 'sleepText', '97% da meta de 8 horas');
    setWidth(doc, 'sleepProgress', '97%');
    setText(doc, 'foodMetric', '75%');
    setText(doc, 'foodText', '3 de 4 refeições equilibradas');
    setWidth(doc, 'foodProgress', '75%');
    setText(doc, 'exerciseMetric', '42min');
    setText(doc, 'exerciseText', '70% da meta diária');
    setWidth(doc, 'exerciseProgress', '70%');
    setText(doc, 'waterMetric', '1.850 mL');
    setText(doc, 'waterText', '76% da meta de 2.450 mL');
    setWidth(doc, 'waterProgress', '76%');
    setText(doc, 'weeklySleep', '7h 38min');
    setText(doc, 'weeklyFood', '81%');
    setText(doc, 'weeklyExercise', '34min');
    setText(doc, 'weeklyWater', '2.180 mL');
  }

  function populateProfile(doc) {
    setText(doc, 'nomeUsuario', 'João Vitor dos Santos');
    setText(doc, 'emailUsuario', 'joao.vitor@exemplo.com');
    setText(doc, 'bioUsuario', 'Construindo hábitos melhores, um dia de cada vez.');
    setText(doc, 'idadeStat', '24');
    setText(doc, 'alturaStat', '1,76 m');
    setText(doc, 'pesoStat', '74 kg');
    setText(doc, 'metaSono', '8 horas');
    setText(doc, 'metaAlimentacao', '4 refeições');
    setText(doc, 'imcValor', '23,9');
    setText(doc, 'tipoSanguineo', 'O+');
    setText(doc, 'infoNome', 'João Vitor dos Santos');
    setText(doc, 'infoNascimento', '18/04/2002');
    setText(doc, 'infoGenero', 'Masculino');
    setText(doc, 'infoCidade', 'São Paulo — SP');
    setText(doc, 'infoSono', '8 horas');
    setText(doc, 'infoAlimentacao', '4 refeições por dia');
    setText(doc, 'infoWater', '2.450 mL por dia');
    setText(doc, 'infoCompleto', '100% completo');
    setText(doc, 'sonoHoje', '7h 45min');
    setText(doc, 'alimentacaoHoje', '75%');
    setText(doc, 'exercicioHoje', '42min');
    setText(doc, 'waterHoje', '1.850 mL');
  }

  function populateReports(doc) {
    setText(doc, 'periodoAnalisado', 'Últimos 30 dias');
    setText(doc, 'totalRegistros', '96 registros');
    setText(doc, 'melhoresDias', 'Terça e sábado');
    setText(doc, 'tendenciaGeral', 'Evolução positiva');
    setText(doc, 'mediaSono', '7h 38min');
    setText(doc, 'melhorSono', '8h 22min');
    setText(doc, 'mediaAlimentacao', '81%');
    setText(doc, 'melhorAlimentacao', '100%');
    setText(doc, 'mediaExercicio', '34min');
    setText(doc, 'melhorExercicio', '61min');
    setText(doc, 'mediaAgua', '2.180 mL');
    setText(doc, 'melhorAgua', '2.700 mL');
  }

  frame.addEventListener('load', () => {
    const doc = frame.contentDocument;
    if (!doc) return;

    const stylesheet = doc.createElement('link');
    stylesheet.rel = 'stylesheet';
    stylesheet.href = new URL('paleta-profissional.css', window.location.href).href;
    doc.head.appendChild(stylesheet);
    doc.documentElement.classList.add('professional-palette-preview');
    if (variant === 'azul') {
      doc.documentElement.classList.add('blue-welcome-variant');
    }

    if (page === 'dashboard') populateDashboard(doc);
    if (page === 'perfil') populateProfile(doc);
    if (page === 'relatorios') populateReports(doc);
  });
})();
