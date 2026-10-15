import { useRef, useState } from 'react';
import { Utensils, Plus, Trash2 } from 'lucide-react';
import { Modal, IconButton } from './Primitives.jsx';
import { NUTRITION_CATALOG, NUTRITION_GROUPS, estimateNutrition } from '../../../assets/js/features/nutrition-catalog.js';
import { stageNutritionDraft } from '../../../assets/js/features/nutrition-chat.js';

const fmt = n => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(n);
export function NutritionRequest({ chat }) {
  const [items, setItems] = useState([{ id: 1, foodId: '', grams: '' }]);
  const addButton = useRef(null);
  const [checked, setChecked] = useState(false), [error, setError] = useState('');
  function change(id, key, value) {
    setItems(current => current.map(item => item.id === id ? { ...item, [key]: value } : item));
    setChecked(false); setError('');
  }
  return <Modal open title="Estimar meu prato" onClose={chat.cancelPending}>
    <p>Vamos conferir seu prato juntos. Escolha o preparo e informe o peso comestível, pesado ou aproximado por você. Não deduzo gramas de colheres, fotos ou “um filé”.</p>
    <form className="prisma-workout-form prisma-nutrition-form" noValidate onSubmit={event => {
      event.preventDefault();
      if (!window.Health365FormFields) { setError('A validação não carregou. Recarregue a página.'); return; }
      if (!window.Health365FormFields.validate(event.currentTarget)) return;
      try { estimateNutrition(items); chat.completeNutrition(items); } catch (e) { setError(e.message); }
    }}>
      {items.map((item, index) => <fieldset className="prisma-nutrition-item" key={item.id}>
        <legend>Alimento {index + 1}</legend>
        <div><label htmlFor={`nutrition-food-${item.id}`}>Alimento e preparo</label><select id={`nutrition-food-${item.id}`} required value={item.foodId} onChange={e => { window.Health365FormFields?.fieldError(e.target, ''); change(item.id, 'foodId', e.target.value); }}>
          <option value="">Escolha uma preparação</option>{NUTRITION_GROUPS.map(group => <optgroup key={group} label={group}>{NUTRITION_CATALOG.filter(food=>food.category===group).map(food => <option key={food.id} value={food.id}>{food.nome}</option>)}</optgroup>)}
        </select></div>
        <div><label htmlFor={`nutrition-grams-${item.id}`}>Porção em gramas</label><input id={`nutrition-grams-${item.id}`} type="number" min="0.1" max="10000" step="0.1" inputMode="decimal" required value={item.grams} onChange={e => { window.Health365FormFields?.fieldError(e.target, ''); change(item.id, 'grams', e.target.value); }}/></div>
        {item.foodId ? <p className="text-muted">{NUTRITION_CATALOG.find(food => food.id === item.foodId)?.note}</p> : null}
        {items.length > 1 ? <IconButton label={`Remover alimento ${index + 1}`} onClick={() => { setItems(current => current.filter(row => row.id !== item.id)); setChecked(false); setError(''); addButton.current?.focus(); }}><Trash2 size={18}/></IconButton> : null}
      </fieldset>)}
      <button ref={addButton} type="button" className="prisma-tool-option" disabled={items.length >= 30} onClick={() => { setItems(current => [...current, { id: Math.max(...current.map(item => item.id)) + 1, foodId: '', grams: '' }]); setChecked(false); }}><Plus size={18} aria-hidden="true"/>Adicionar alimento</button>
      <details><summary>O que consigo calcular e quais são os limites?</summary><p>{NUTRITION_CATALOG.length} alimentos e preparações em {NUTRITION_GROUPS.length} grupos, do snapshot USDA SR Legacy publicado em 2018 e conferido em 15/10/2026. Combine ingredientes para café da manhã, almoço, lanche ou jantar. Para receitas, informe os ingredientes da porção consumida — não os de toda a panela.</p><p>Confira molhos, óleo, açúcar e acompanhamentos. Se algum ingrediente, marca ou preparo não corresponder, o total ficará incompleto: use o registro manual com fonte apropriada. Não uso um valor genérico como se fosse sua pizza, feijoada ou lasanha. Fotos ainda não são aceitas.</p><p>Valores por 100 g × porção ÷ 100. Cálculo local, sem envio à Groq. Não é análise exata, dieta ou garantia sobre alergênicos. Procure nutricionista ou médico para necessidades individuais.</p></details>
      <label className="prisma-workout-consent" htmlFor="nutrition-checked"><input id="nutrition-checked" type="checkbox" required checked={checked} onChange={e => { setChecked(e.target.checked); window.Health365FormFields?.fieldError(e.target, ''); }}/><span>Conferi os preparos e ingredientes; entendo que o resultado é uma estimativa.</span></label>
      <p className="prisma-form-error" role="alert">{error}</p>
      <button type="submit" className="prisma-primary">Calcular estimativa</button><p className="text-muted">Calcular não salva uma refeição.</p>
    </form>
  </Modal>;
}

export function NutritionEstimate({ items, owner, conversational=false }) {
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const estimate = estimateNutrition(items);
  async function review() {
    if (busy) return; setBusy(true); setError('');
    try {
      const user = await window.Health365FormFields.request(() => window.Health365Auth.currentUser());
      if (!owner || user?.id !== owner) throw new Error('Sua conta mudou. Entre novamente para registrar.');
      window.location.assign(stageNutritionDraft(window.sessionStorage, owner, items));
    } catch (e) { setError(e.message); setBusy(false); }
  }
  return <section className="prisma-workout-model" aria-label="Estimativa revisável do prato">
    <h3><Utensils size={20} aria-hidden="true"/>Seu prato · estimativa</h3>
    <ul className="prisma-nutrition-results">{estimate.rows.map((row, i) => <li key={i}><strong>{row.entry.nome}</strong><span>{fmt(row.grams)} g · {fmt(row.kcal)} kcal</span><a href={row.entry.sourceUrl} target="_blank" rel="noopener noreferrer">Fonte USDA · {row.entry.id}</a></li>)}</ul>
    <details><summary>Outras informações estimadas</summary><p>Proteínas: {fmt(estimate.totals.protein)} g · carboidratos: {fmt(estimate.totals.carbs)} g · gorduras: {fmt(estimate.totals.fat)} g. Educativas; não são metas.</p></details>
    <p>{conversational?'Prévia desta etapa da conversa. Alterações ainda precisam de confirmação.':'Nada foi salvo. Só calorias entram no registro, depois que você revisar e confirmar.'}</p>
    {!conversational?<button type="button" className="prisma-primary" disabled={busy} onClick={review}>{busy ? 'Abrindo rascunho…' : 'Revisar e registrar calorias'}</button>:null}
    <p role="alert" className="prisma-form-error">{error}</p>
  </section>;
}
