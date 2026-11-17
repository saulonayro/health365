import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ChevronLeft, PanelLeftOpen, X } from 'lucide-react';
import { usePrisma } from './usePrisma.js';
import { Sidebar } from './components/Sidebar.jsx';
import { Composer } from './components/Composer.jsx';
import { EmptyState } from './components/EmptyState.jsx';
import { MessageFeed } from './components/MessageFeed.jsx';
import { IconButton, Modal } from './components/Primitives.jsx';
import { Tools, ActionPreview } from './components/Tools.jsx';
import { PrismaMark } from './components/PrismaMark.jsx';

export function App({ api = window.Health365Prisma, auth = window.supabaseClient?.auth }) {
  const chat = usePrisma(api, auth);
  const [collapsed, setCollapsed] = useState(false), [drawerOpen, setDrawerOpen] = useState(false);
  const [backTarget, setBackTarget] = useState(null);
  const [narrow, setNarrow] = useState(() => !window.matchMedia('(min-width: 768px)').matches);
  const drawer = useRef(null), trigger = useRef(null);
  useEffect(() => {
    const dialog = drawer.current;
    if (drawerOpen && !dialog.open) dialog.showModal();
    if (!drawerOpen && dialog.open) { dialog.close(); trigger.current?.focus(); }
  }, [drawerOpen]);
  useEffect(() => {
    const media = window.matchMedia('(min-width: 768px)');
    const close = () => { setNarrow(!media.matches); if (media.matches) setDrawerOpen(false); };
    if (media.addEventListener) media.addEventListener('change', close); else media.addListener(close);
    return () => { if (media.removeEventListener) media.removeEventListener('change', close); else media.removeListener(close); };
  }, []);
  useEffect(() => {
    const viewport = window.visualViewport;
    const fit = () => document.getElementById('prisma-root').style.setProperty('--prisma-viewport', `${viewport?.height || window.innerHeight}px`);
    fit(); viewport?.addEventListener('resize', fit);
    return () => viewport?.removeEventListener('resize', fit);
  }, []);
  useEffect(() => {
    const dirty = event => { if (chat.active.draft || chat.busy) { event.preventDefault(); event.returnValue = ''; } };
    window.addEventListener('beforeunload', dirty); return () => window.removeEventListener('beforeunload', dirty);
  }, [chat.active.draft, chat.busy]);
  useEffect(() => {
    const back = event => {
      if (event.defaultPrevented || (!chat.active.draft && !chat.busy)) return;
      event.preventDefault(); setBackTarget(() => event.detail.proceed);
    };
    window.addEventListener('health365:before-back', back);
    return () => window.removeEventListener('health365:before-back', back);
  }, [chat.active.draft, chat.busy]);
  return <div className="prisma-shell flex bg-canvas text-ink" data-collapsed={collapsed}>
    <aside className="prisma-desktop-sidebar hidden md:block shrink-0" aria-label="Barra lateral">{!collapsed ? <Sidebar chat={chat} onClose={() => setCollapsed(true)} /> : null}</aside>
    <main className="prisma-main flex flex-col flex-1 min-w-0 min-h-0">
      <div className="prisma-toolbar flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0"><button ref={trigger} type="button" className="prisma-icon-button prisma-sidebar-trigger" aria-label="Abrir barra lateral" aria-expanded={narrow ? drawerOpen : !collapsed}
          onClick={() => { if (window.matchMedia('(min-width: 768px)').matches) setCollapsed(!collapsed); else setDrawerOpen(true); }}><PanelLeftOpen /></button><h1><PrismaMark />Prisma</h1></div>
        <div className="prisma-toolbar-actions flex items-center gap-2"><a href="#question" className="prisma-compose-link"><ArrowDown size={18} aria-hidden="true" />Escrever</a><Tools chat={chat}/><a href="dashboard.html" aria-label="Voltar ao Health365" className="prisma-return flex items-center gap-1"><ChevronLeft size={18} /><span>Voltar ao Health365</span></a></div>
      </div>
      {chat.active.messages.length || chat.busy ? <MessageFeed key={chat.active.id} messages={chat.active.messages} owner={chat.session?.user?.id} busy={chat.busy && !chat.pending} question={chat.active.draft} /> : <div className="prisma-empty-scroll flex-1 min-h-0 flex"><EmptyState onChoose={text => { chat.edit(text); document.getElementById('question').focus(); }} /></div>}
      <Composer chat={chat} />
      <ActionPreview chat={chat}/>
      <Modal open={Boolean(backTarget)} title="Voltar à página anterior?" onClose={() => setBackTarget(null)}>
        <p>{chat.mealSaving ? 'Aguarde a confirmação da refeição antes de sair. Não interromperei uma gravação que pode ter chegado ao banco.' : chat.busy ? 'Aguarde a resposta ou cancele a geração antes de sair.' : 'O texto ainda não enviado será descartado se você sair desta página.'}</p>
        <button type="button" className="prisma-tool-option" onClick={() => setBackTarget(null)}>Continuar aqui</button>
        {chat.busy ? !chat.mealSaving?<button type="button" className="prisma-tool-option" onClick={chat.cancel}>Cancelar geração</button>:null : <button type="button" className="prisma-primary" onClick={() => { const go = backTarget; setBackTarget(null); go?.(); }}>Sair desta página</button>}
      </Modal>
    </main>
    <dialog ref={drawer} className="prisma-mobile-drawer" aria-label="Conversas e navegação" onCancel={event => { event.preventDefault(); setDrawerOpen(false); }} onClick={event => { if (event.target === drawer.current) setDrawerOpen(false); }}>
      <Sidebar chat={chat} onClose={() => setDrawerOpen(false)} onNavigate={() => setDrawerOpen(false)} />
    </dialog>
  </div>;
}
