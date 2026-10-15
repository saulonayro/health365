import { useState } from 'react';
import { BookOpen, CalendarDays, SlidersHorizontal } from 'lucide-react';
import { Modal } from './Primitives.jsx';
import { guidePrompts, guides, styles } from '../tools.js';
import { WorkoutRequest } from './WorkoutTools.jsx';
import { NutritionRequest } from './NutritionTools.jsx';

export function Tools({chat}) {
  const [open,setOpen]=useState(false);
  function choose(text) {chat.edit(text);setOpen(false);document.getElementById('question')?.focus();}
  return <>
    <button type="button" className="prisma-tools-trigger flex items-center gap-2" disabled={chat.busy || Boolean(chat.pending)} onClick={()=>setOpen(true)}><SlidersHorizontal size={18} aria-hidden="true"/>Ferramentas</button>
    <Modal open={open} title="Ajuda e ferramentas da Prisma" onClose={()=>setOpen(false)}>
      <p>Guias, resumo e registro de água são recursos do Health365, sem envio à Groq. Você confirma antes de ler os registros ou salvar água.</p>
      <fieldset className="prisma-style-options"><legend>Como prefere as explicações?</legend><div className="flex flex-wrap gap-2">{Object.entries(styles).map(([value,label])=><button key={value} type="button" className="prisma-tool-option" aria-pressed={chat.style===value} onClick={()=>chat.chooseStyle(value)}>{label}</button>)}</div></fieldset>
      <p className="text-muted">Vale para as próximas respostas nesta sessão. Não muda suas metas, o tema ou os consentimentos.</p>
      <h3 className="mt-4">Sua rotina</h3><div className="prisma-tool-grid"><button type="button" onClick={()=>choose('Resumo da minha semana')}><CalendarDays size={20} aria-hidden="true"/>Resumo dos últimos 7 dias</button><button type="button" onClick={()=>choose('Bebi 250 mL de água')}>Registrar água pela conversa</button><button type="button" onClick={()=>choose('Estimar as calorias do meu prato')}>Estimar meu prato</button><button type="button" onClick={()=>choose('Quero um modelo de treino')}>Pedir modelo de treino à Prisma</button></div>
      <p className="text-muted">Para alimentação, você pode contar no chat o que comeu e as quantidades, corrigir por mensagem e confirmar o registro sem abrir formulário.</p>
      <button type="button" className="prisma-tool-option" onClick={()=>choose('Abrir formulário de alimentação')}>Prefiro o formulário de alimentos</button>
      <h3 className="mt-4">Aprender a usar o Health365</h3><div className="prisma-tool-grid">{Object.entries(guides).map(([key,g])=><button key={key} type="button" onClick={()=>choose(guidePrompts[key])}><BookOpen size={18} aria-hidden="true"/>{g.title}</button>)}</div>
      <button type="button" className="prisma-tool-option mt-4" onClick={()=>choose('Posso confiar na IA?')}>Limites da Prisma e referência da OMS</button>
    </Modal>
  </>;
}

export function ActionPreview({chat}) {
  const p=chat.pending, water=p?.kind==='water';
  if (p?.kind==='nutrition-request') return <NutritionRequest key={`${p.owner}:${p.chatId}`} chat={chat}/>;
  if (p?.kind==='workout-request') return <WorkoutRequest key={`${p.owner}:${p.chatId}`} chat={chat}/>;
  return <Modal open={Boolean(p)} title={water?'Conferir registro de água':'Autorizar resumo semanal'} busy={chat.busy && water} onClose={chat.cancelPending}>
    {p ? <div aria-busy={chat.busy}>
      {water ? <><p>Somar <strong>{p.amount} mL de água</strong> ao total de <strong>{p.date.split('-').reverse().join('/')}</strong>, na conta conectada.</p><p>O total atual será consultado ao confirmar. Só a água será alterada; não substituirei sono, alimentação ou exercício.</p></> : <p>Consultar seus registros dos últimos 7 dias, incluindo hoje, para calcular médias. Os dados ficam no Health365: não serão enviados à Groq nem salvos na memória do chat.</p>}
      <p className="text-muted">Isso não é orientação clínica. {p.error ? 'Confira a orientação abaixo antes de repetir.' : chat.busy ? 'Aguardando a confirmação da operação.' : water?'Até você confirmar, nada será salvo.':'Você pode cancelar sem consultar os registros.'}</p>
      {p.error ? <p className="prisma-form-error" role="alert">{p.error}</p> : null}
      {chat.busy ? <p role="status">{water?'Confirmando o registro no banco…':'Consultando os registros…'}</p> : null}
      <div className="prisma-preview-actions flex flex-wrap gap-2"><button type="button" className="prisma-tool-option" disabled={chat.busy && water} onClick={chat.cancelPending}>{p.error?'Fechar prévia':'Cancelar'}</button><button type="button" className="prisma-primary" disabled={chat.busy || Boolean(p.error)} onClick={()=>void chat.confirmPending()}>{water?'Confirmar registro':'Ler meus registros e resumir'}</button></div>
      {p.error ? <a className="prisma-guide-action" href="dashboard.html">Conferir meus registros no Início</a> : null}
    </div> : null}
  </Modal>;
}
