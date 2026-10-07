import { BookOpen, CalendarDays, ChevronRight, MessageCircle, Moon, Sparkles } from 'lucide-react';

const suggestions = [
  [CalendarDays, 'Organizar minha rotina', 'Como posso organizar minha rotina de estudos e hábitos?'],
  [Moon, 'Entender meu sono', 'O modo sono do Health365 detecta se estou dormindo?'],
  [BookOpen, 'Usar o Health365', 'Como uso as metas e as configurações de acessibilidade do Health365?'],
  [MessageCircle, 'Conversar um pouco', 'Oi, Prisma! Quero conversar um pouco sobre meu dia.']
];
export function EmptyState({ onChoose }) {
  return <section className="prisma-empty mx-auto w-full max-w-3xl text-center" aria-label="Iniciar conversa">
    <Sparkles className="prisma-mark mx-auto mb-5" size={48} aria-hidden="true" />
    <h2>Como posso ajudar?</h2><p className="text-muted mt-3">A clareza que faltava pra sua rotina.</p>
    <div className="prisma-suggestions grid grid-cols-1 sm:grid-cols-2 gap-3 mt-8">{suggestions.map(([Icon, label, question]) =>
      <button key={label} type="button" onClick={() => onChoose(question)} className="flex items-center gap-3 text-left"><Icon size={22} aria-hidden="true" /><span className="flex-1">{label}</span><ChevronRight size={18} aria-hidden="true" /></button>
    )}</div>
  </section>;
}
