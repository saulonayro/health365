// Somente servidor isolado de UI: instalar os dublês ANTES de inicializar os formulários.
// Nenhuma permissão, chamada à Groq ou gravação real é executada.
(() => {
  const scenario = new URLSearchParams(location.search).get('scenario');
  let preferences = {assistant_nickname:'Prisma', interests:'', memory_enabled:false,
    share_progress:false, inactivity_enabled:false, retention_days:90};
  if (window.Health365Prisma) window.Health365Prisma.request = async (action,payload) => {
    if (scenario === 'offline') throw Error('Falha de rede simulada. Recarregue para tentar novamente.');
    if (action === 'preferences') return {preferences:{...preferences}};
    if (action === 'settings') {
      if (scenario === 'settings-save-error') throw Error('Não foi possível salvar. Suas escolhas foram mantidas.');
      preferences={...preferences,...payload}; return {preferences:{...preferences}};
    }
    if (action === 'clear') throw Error('Exclusão não executada neste painel de demonstração.');
    throw Error('Operação não disponível neste cenário isolado.');
  };
  if (window.Health365Push) window.Health365Push = {supported:false,
    status:async()=>({supported:false,enabled:false}),disable:async()=>{}};
})();
