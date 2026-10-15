import { WORKOUT_DAYS, createWorkoutRepository } from '../features/workout-plans.js';
import { mountWorkoutSession } from './workout-session-ui.js';

async function boot() {
  const $ = id => document.getElementById(id);
  const status = $('workout-load-status');
  const helpers = window.Health365FormFields;

  let user, repo, saved = new Map(), day = new Date().getDay(), busy = false, ready = false, sequence = 0;
  const queryDay = new URLSearchParams(location.search).get('dia');
  if (queryDay !== null && /^[0-6]$/.test(queryDay)) day = Number(queryDay);
  const weekOrder = [1, 2, 3, 4, 5, 6, 0];
  const dayCards = new Map();
  function part(tag, className, text = '') {
    const node = document.createElement(tag); node.className = className; node.textContent = text; return node;
  }
  function icon(symbol) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.classList.add('ui-icon'); svg.setAttribute('aria-hidden','true');
    const use = document.createElementNS(svg.namespaceURI,'use'); use.setAttribute('href',`../assets/icons/ui-icons.svg#${symbol}`); svg.append(use); return svg;
  }
  function updateControls() {
    $('workout-reload').disabled = busy;
    $('workout-logout').disabled = !user || busy;
    for (const button of $('workout-week').querySelectorAll('button')) button.disabled = busy;
    $('workout-week').setAttribute('aria-busy', String(busy));
    const link = $('workout-edit-link');
    link.hidden = !ready;
    link.href = `treino-editar.html?dia=${day}`;
    link.textContent = saved.has(day) ? 'Editar treino' : 'Configurar este dia';
  }
  function renderWeek() {
    for (const [index,value] of weekOrder.entries()) {
      let card = dayCards.get(value);
      if (!card) {
        const button = part('button','workout-day workout-day--enter'); button.type = 'button';
        button.style.setProperty('--day-delay',`${index * 40}ms`);
        button.setAttribute('aria-controls','workout-editor'); button.setAttribute('aria-describedby','workout-week-help');
        const heading = part('span','workout-day-heading');
        const name = part('strong','workout-day-name',WORKOUT_DAYS[value].replace('-feira',''));
        const today = part('span','workout-today','Hoje'); today.hidden = value !== new Date().getDay();
        heading.append(name,today);
        const mark = part('span','workout-day-mark'), description = part('span','workout-day-title');
        const meta = part('span','workout-day-meta'), action = part('span','workout-day-action');
        button.append(heading,mark,description,meta,action);
        button.addEventListener('animationend',()=>button.classList.remove('workout-day--enter'),{once:true});
        button.addEventListener('click', () => {
          if (busy || day === value) return;
          day = value; render();
        });
        card = {button,mark,description,meta,action}; dayCards.set(value,card); $('workout-week').append(button);
      }
      const row = saved.get(value), selected = value === day;
      card.button.dataset.state = row ? row.descanso ? 'rest' : 'planned' : ready ? 'empty' : 'unavailable';
      card.button.setAttribute('aria-pressed',String(selected));
      card.mark.replaceChildren(icon(row ? row.descanso ? 'moon' : row.tipo === 'academia' ? 'dumbbell' : 'activity' : 'calendar'));
      card.description.textContent = row ? row.descanso ? 'Descanso' : row.titulo : ready ? 'Seu próximo treino' : 'Aguardando dados';
      card.meta.textContent = row ? row.descanso ? 'Pausa planejada' : `${row.exercicios.length} ${row.exercicios.length === 1 ? 'exercício' : 'exercícios'}` : ready ? 'Sem treino definido' : 'Dados indisponíveis';
      card.action.textContent = selected ? 'Dia selecionado' : row ? 'Ver treino' : 'Ver dia';
      card.action.append(icon('calendar'));
      card.button.setAttribute('aria-label',`${WORKOUT_DAYS[value]}: ${card.description.textContent}. ${card.meta.textContent}. ${selected ? 'Dia selecionado.' : 'Selecionar dia.'}`);
    }
    const rows = [...saved.values()], planned = rows.filter(row=>!row.descanso).length, rest = rows.filter(row=>row.descanso).length;
    $('workout-week-summary').textContent = ready ? `${planned} ${planned === 1 ? 'dia de treino' : 'dias de treino'} · ${rest} de descanso` : 'Cronograma ainda não carregado';
  }
  function renderRead() {
    const row = saved.get(day);
    $('workout-date-label').textContent = WORKOUT_DAYS[day];
    $('workout-day-title').textContent = row ? row.descanso ? 'Dia de descanso' : row.titulo : ready ? 'Monte seu treino' : 'Consultar treino do dia';
    const output = $('workout-read');
    if (!row || row.descanso) {
      const p = document.createElement('p'); p.textContent = row ? 'Descanso planejado. Seu lembrete diário continua disponível para as outras metas.' : ready ? 'Ainda não há um treino salvo para este dia. Use Configurar este dia para montar o treino ou planejar seu descanso.' : 'Consulte o cronograma para ver os dados deste dia. Se houver uma falha, use Atualizar cronograma; seus treinos salvos não foram alterados.';
      output.replaceChildren(p); return;
    }
    const list = document.createElement('ol');
    for (const item of row.exercicios) {
      const li = document.createElement('li'), title = document.createElement('strong'), details = document.createElement('span');
      title.textContent = item.nome;
      details.textContent = [item.series === null ? '' : `${item.series} séries`, item.repeticoes === null ? '' : `${item.repeticoes} repetições`, item.carga_kg == null ? '' : `${Number(item.carga_kg).toLocaleString('pt-BR')} kg`].filter(Boolean).join(' · ') || 'Atividade planejada';
      li.append(title, details); list.append(li);
    }
    output.replaceChildren(list);
  }

  function render() {
    renderRead(); renderWeek(); updateControls();
    const url = new URL(location.href); url.searchParams.set('dia', String(day)); history.replaceState(null,'',url);
  }
  async function load() {
    if (busy) return;
    const current = ++sequence;
    busy = true; updateControls(); status.textContent = 'Carregando seu cronograma…';
    try {
      if (!user) {
        user = await helpers.request(() => window.Health365Auth.requireUser({ requireCompleteProfile: true }));
        if (!user) return;
        repo = createWorkoutRepository({ client: window.supabaseClient, owner: user.id,
          currentUser: () => window.Health365Auth.currentUser(), request: work => helpers.request(work) });
      }
      const rows = await repo.list();
      if (current !== sequence) return;
      saved = new Map(rows.map(row => [row.dia_semana,row])); ready = true;
      status.textContent = new URLSearchParams(location.search).get('salvo') === '1'
        ? 'Treino salvo. Planejar não soma minutos; use o cronômetro ao realizar a atividade.'
        : 'Cronograma atualizado.';
      const url = new URL(location.href); url.searchParams.delete('salvo'); history.replaceState(null,'',url);
    } catch (error) {
      if (current !== sequence) return;
      ready = false; saved.clear();
      status.textContent = error.code === 'SESSION' ? error.message : 'Não foi possível consultar seu cronograma. Confira a conexão e tente Atualizar cronograma.';
      if($('workout-options'))$('workout-options').open=true;
    } finally { if (current === sequence) { busy = false; render(); } }
  }
  $('workout-reload').addEventListener('click', load);
  $('workout-logout').addEventListener('click', async () => {
    if (busy) return;
    try { await window.Health365Auth.signOut(); }
    catch { status.textContent = 'Não foi possível sair. Tente novamente.'; }
  });
  if (new URLSearchParams(location.search).get('importar') === 'prisma') {
    window.location.replace(`treino-editar.html?dia=${day}&importar=prisma`); return;
  }
  render(); await load();
  if (user) await mountWorkoutSession();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',boot); else boot();
