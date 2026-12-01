import { CalendarDays, ChevronRight, MessageCircle, Moon, Utensils } from 'lucide-react';
import { PrismaMark } from './PrismaMark.jsx';

const suggestions = [
  [CalendarDays, 'Resumo da minha semana', 'Resumo da minha semana'],
  [Moon, 'Usar o modo sono', 'Como usar o modo sono?'],
  [Utensils, 'Estimar meu prato', 'Estimar as calorias do meu prato'],
  [MessageCircle, 'Conversar um pouco', 'Oi, Prisma! Quero conversar um pouco sobre meu dia.']
];
export function EmptyState({ onChoose }) {
  return <section className="prisma-empty mx-auto w-full max-w-3xl text-center" aria-label="Iniciar conversa">
    <PrismaMark className="prisma-mark mx-auto mb-5" />
    <h2>Como posso ajudar?</h2><p className="text-muted mt-3">Posso conversar sobre assuntos do dia a dia e explicar recursos do Health365. Também ajudo a organizar ideias e registros que você decidir revisar. Em saúde, ofereço informação educativa: não diagnostico, não prescrevo nem substituo profissionais.</p>
    <div className="prisma-suggestions grid grid-cols-1 sm:grid-cols-2 gap-3 mt-8">{suggestions.map(([Icon, label, question]) =>
      <button key={label} type="button" onClick={() => onChoose(question)} className="flex items-center gap-3 text-left"><Icon size={22} aria-hidden="true" /><span className="flex-1">{label}</span><ChevronRight size={18} aria-hidden="true" /></button>
    )}</div>
  </section>;
}
