import { useId, useState } from 'react';
import { Ellipsis, SquarePen, PanelLeftClose, Settings, UserRound, MessageSquare } from 'lucide-react';
import { IconButton, Modal } from './Primitives.jsx';

export function Sidebar({ chat, onClose, onNavigate }) {
  const inputId = useId();
  const [renaming, setRenaming] = useState(null), [title, setTitle] = useState('');
  const history = chat.chats.filter(item => item.messages.length);
  function select(id) { chat.select(id); onNavigate?.(); }
  return <div className="prisma-sidebar flex flex-col h-full min-h-0">
    <div className="prisma-sidebar-heading flex items-center justify-between gap-2"><a className="prisma-brand" href="dashboard.html"><img className="health-brand-image" src="../assets/icons/health365-brand.svg" alt="Health365" width="224" height="48" /></a><IconButton label="Recolher barra lateral" onClick={onClose}><PanelLeftClose /></IconButton></div>
    <button type="button" className="prisma-new flex items-center gap-3 mt-5" onClick={() => { chat.start(); onNavigate?.(); }}><SquarePen size={20} />Novo chat</button>
    <nav className="prisma-history flex-1 min-h-0 overflow-y-auto mt-6" aria-label="Histórico de conversas">
      <h2 className="text-sm text-muted mb-3">Nesta sessão</h2>
      {!history.length ? <p className="text-sm text-muted">Nenhuma conversa ainda.</p> : <ul className="m-0 p-0 list-none">{history.map(item => <li key={item.id} className="prisma-history-row group flex items-center" data-active={item.id === chat.active.id}>
        <button type="button" className="prisma-history-title flex items-center gap-2 flex-1 min-w-0" aria-current={item.id === chat.active.id ? 'page' : undefined} onClick={() => select(item.id)}><MessageSquare size={16} /><span>{item.title}</span></button>
        <details className="prisma-history-options"><summary aria-label={`Opções de ${item.title}`} title={`Opções de ${item.title}`}><Ellipsis size={18} /></summary>
          <div className="prisma-history-menu"><button type="button" onClick={event => { event.currentTarget.closest('details').open = false; setTitle(item.title); setRenaming(item.id); }}>Renomear</button></div>
        </details>
      </li>)}</ul>}
      <p className="prisma-history-note">Chats de tela duram até fechar esta página. Com memória autorizada, as últimas seis interações podem ser recuperadas.</p>
    </nav>
    <div className="prisma-sidebar-footer mt-4 pt-3 border-t border-line">
      <a href="perfil.html" className="flex items-center gap-3"><UserRound size={22} /><span>Seu perfil</span></a>
      <a href="preferencias.html" className="flex items-center gap-3"><Settings size={22} /><span>Configurações</span></a>
      <a href="configuracoes-prisma.html" className="text-sm text-muted">Configurar a Prisma</a>
    </div>
    <Modal open={Boolean(renaming)} title="Renomear conversa nesta sessão" onClose={() => setRenaming(null)}>
      <form noValidate onSubmit={event => { event.preventDefault(); if (!title.trim()) return; chat.rename(renaming, title); setRenaming(null); }}>
        <label htmlFor={inputId}>Nome da conversa</label><input id={inputId} autoFocus maxLength={80} value={title} onChange={event => setTitle(event.target.value)} />
        <p className="text-sm text-muted">O nome é alterado apenas nesta página, não na memória do banco.</p><button className="prisma-primary mt-3" disabled={!title.trim()}>Salvar nome</button>
      </form>
    </Modal>
  </div>;
}
