import { useState } from 'react';
import { Dumbbell } from 'lucide-react';
import { Modal } from './Primitives.jsx';
import { stageWorkoutImport } from '../../../assets/js/features/workout-models.js';
import { WORKOUT_DAYS } from '../../../assets/js/features/workout-plans.js';

export function WorkoutRequest({ chat }) {
  const [choices, setChoices] = useState({ tipo: '', nivel: '', objetivo: '' });
  const [authorized, setAuthorized] = useState(false), [error, setError] = useState('');
  function change(key, value) { setChoices(current => ({ ...current, [key]: value })); setAuthorized(false); setError(''); chat.clearError(); }
  return <Modal open title="Escolha seu modelo de treino" onClose={chat.cancelPending}>
    <p>Modelo educativo para adultos. Não é prescrição individual, nem adaptação para lesões, doenças ou gestação. Revise com um profissional de educação física.</p>
    <form className="prisma-workout-form" aria-busy={chat.busy} noValidate onSubmit={async event => {
      event.preventDefault(); const helpers = window.Health365FormFields;
      if (!helpers) { setError('A validação não carregou. Recarregue a página.'); return; }
      if (!helpers.validate(event.currentTarget)) return;
      setError(''); await chat.requestWorkout(choices, authorized); setAuthorized(false);
    }}>
      {[
        ['tipo', 'Tipo escolhido por você', [['academia', 'Academia / musculação'], ['outro', 'Outra atividade']]],
        ['nivel', 'Experiência', [['iniciante', 'Iniciante'], ['experiente', 'Já pratico exercícios']]],
        ['objetivo', 'Preferência', [['fortalecer', 'Fortalecimento'], ['movimento', 'Movimentar o corpo'], ['rotina', 'Organizar a rotina']]]
      ].map(([key, label, options]) => <div key={key}><label htmlFor={`prisma-workout-${key}`}>{label}</label><select id={`prisma-workout-${key}`} required disabled={chat.busy} value={choices[key]} onChange={event => { window.Health365FormFields?.fieldError(event.target, ''); change(key, event.target.value); }}><option value="">Escolha uma opção</option>{options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></div>)}
      <label className="prisma-workout-consent" htmlFor="prisma-workout-consent"><input id="prisma-workout-consent" type="checkbox" required disabled={chat.busy} checked={authorized} onChange={event => { setAuthorized(event.target.checked); setError(''); chat.clearError(); window.Health365FormFields?.fieldError(event.target, ''); }}/><span>Tenho 18 anos ou mais e autorizo enviar somente estas preferências à Groq. Não incluir meu perfil nem a memória das conversas.</span></label>
      <p role="alert" className="prisma-form-error">{error || chat.error}</p>
      <p className="text-muted">Nada será importado, salvo no cronograma ou contado como exercício automaticamente.</p>
      <button type="submit" disabled={chat.busy} className="prisma-primary">{chat.busy ? 'Preparando modelo…' : 'Gerar modelo educativo'}</button>
      {chat.busy ? <button type="button" className="prisma-tool-option" onClick={chat.cancelPending}>Cancelar geração</button> : null}
    </form>
  </Modal>;
}

export function WorkoutModel({ model, owner }) {
  const [open, setOpen] = useState(false), [day, setDay] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  async function importDraft(event) {
    event.preventDefault();
    if (busy) return;
    if (!window.Health365FormFields?.validate(event.currentTarget)) return;
    setBusy(true); setError('');
    try {
      const user = await window.Health365FormFields.request(() => window.Health365Auth.currentUser());
      if (!owner || user?.id !== owner) throw new Error('Sua sessão mudou. Entre novamente antes de importar.');
      const target = stageWorkoutImport(window.sessionStorage, owner, model, Number(day));
      window.location.assign(target);
    } catch (e) { setError(e.message || 'Não foi possível preparar o rascunho.'); setBusy(false); }
  }
  return <section className="prisma-workout-model" aria-label="Modelo educativo de treino">
    <h3><Dumbbell size={20} aria-hidden="true"/> {model.titulo}</h3>
    <p>{model.tipo === 'academia' ? 'Academia / musculação' : 'Outra atividade'} · modelo editável</p>
    <ol>{model.exercicios.map((exercise, index) => <li key={index}><strong>{exercise.nome}</strong><span>{[exercise.series && `${exercise.series} ${exercise.series===1 ? 'série' : 'séries'}`, exercise.repeticoes && `${exercise.repeticoes} ${exercise.repeticoes===1 ? 'repetição' : 'repetições'}`].filter(Boolean).join(' · ') || 'Sem séries ou repetições definidas'}</span></li>)}</ol>
    <p>Exemplo geral, não uma prescrição. Confirme se é adequado para você com um profissional. Interrompa a atividade se sentir dor ou mal-estar.</p>
    <button type="button" className="prisma-tool-option" onClick={() => { setError(''); setOpen(true); }}>Importar para o formulário de Treinos</button>
    <Modal open={open} title="Preparar rascunho do treino" busy={busy} onClose={() => setOpen(false)}>
      <form className="prisma-workout-form" noValidate onSubmit={importDraft}>
        <label htmlFor="prisma-workout-day">Em qual dia deseja usar o modelo?</label><select id="prisma-workout-day" value={day} required disabled={busy} onChange={event => { setDay(event.target.value); window.Health365FormFields?.fieldError(event.target, ''); }}><option value="">Escolha o dia</option>{[1,2,3,4,5,6,0].map(value => <option key={value} value={value}>{WORKOUT_DAYS[value]}</option>)}</select>
        <p>Abriremos o formulário preenchido. Confira e edite antes de clicar em Salvar treino. Se já existir um treino nesse dia, ele só será substituído depois de você salvar.</p>
        <p role="alert" className="prisma-form-error">{error}</p><button type="submit" disabled={busy} className="prisma-primary">{busy ? 'Abrindo formulário…' : 'Abrir rascunho editável'}</button>
      </form>
    </Modal>
  </section>;
}
