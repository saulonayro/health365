import { createRoot } from 'react-dom/client';
import { Component } from 'react';
import { App } from './App.jsx';

class ChatBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (this.state.failed) return <section className="prisma-recovery"><h1>Não foi possível abrir a Prisma</h1><p>Recarregue esta página. As outras funções do Health365 continuam disponíveis.</p><a href="prisma.html">Recarregar Prisma</a><a href="dashboard.html">Voltar ao Health365</a></section>;
    return this.props.children;
  }
}
createRoot(document.getElementById('prisma-root')).render(<ChatBoundary><App /></ChatBoundary>);
