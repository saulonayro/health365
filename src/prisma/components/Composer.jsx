import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Paperclip, ShieldCheck, Square } from 'lucide-react';
import { MAX_QUESTION } from '../model.js';
import { IconButton, Modal } from './Primitives.jsx';

function sizeInput(el) {
  if (!el) return;
  el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
}
export function Composer({ chat }) {
  const input = useRef(null), [privacy, setPrivacy] = useState(false), [attachment, setAttachment] = useState(false);
  const draft = chat.active.draft;
  useEffect(() => {
    sizeInput(input.current);
  }, [draft]);
  useEffect(() => {
    const resize = () => sizeInput(input.current);
    window.addEventListener('resize', resize); window.addEventListener('health365:appearance', resize);
    return () => { window.removeEventListener('resize', resize); window.removeEventListener('health365:appearance', resize); };
  }, []);
  useEffect(() => {
    // Não abrir o teclado nem esconder a navegação só por entrar no chat mobile.
    if (!chat.busy && window.matchMedia?.('(min-width: 721px)').matches) input.current?.focus({ preventScroll:true });
  }, [chat.busy, chat.active.id]);
  return <div id="prisma-composer" className="prisma-composer-area">
    <form noValidate aria-busy={chat.busy} className="prisma-compose mx-auto max-w-3xl" onSubmit={event => { event.preventDefault(); void chat.send(); }}>
      <div className="prisma-consent-row flex items-center justify-between gap-3 flex-wrap mb-2">
        {chat.intent ? <span className="prisma-local-label">{chat.intent.kind==='workout-request' ? 'Escolha preferências antes de autorizar a geração do modelo' : 'Ação local do Health365 · não enviada à Groq'}</span> : <label className="flex items-start gap-2"><input type="checkbox" checked={chat.consent} disabled={chat.busy} onChange={event => chat.setConsent(event.target.checked)} /><span>Autorizo o envio desta mensagem à Groq.</span></label>}
        <button className="prisma-privacy-button flex items-center gap-2" type="button" onClick={() => setPrivacy(true)}><ShieldCheck size={16} />Privacidade e contexto</button>
      </div>
      <div className="prisma-input-box"><label htmlFor="question" className="prisma-sr-only">Mensagem para a Prisma</label>
        <textarea id="question" ref={input} className="resize-none w-full" rows={1} maxLength={MAX_QUESTION} value={draft} disabled={chat.busy || Boolean(chat.pending)} placeholder="Converse com a Prisma"
          aria-invalid={Boolean(chat.error)} aria-describedby="prisma-form-error prisma-legal" onChange={event => chat.edit(event.target.value)}
          onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form.requestSubmit(); } }} />
        <div className="flex items-center justify-between gap-3 mt-2"><IconButton label="Sobre anexos" onClick={() => setAttachment(true)}><Paperclip /></IconButton>
          {chat.busy ? <IconButton className="prisma-send" label="Parar resposta" disabled={chat.pending?.kind==='water'||chat.mealSaving} onClick={chat.cancel}><Square /></IconButton> : <button type="submit" className="prisma-icon-button prisma-send" aria-label="Enviar mensagem" title="Enviar mensagem" disabled={!chat.canSend}><ArrowUp /></button>}
        </div>
      </div>
      <p id="prisma-form-error" className="prisma-form-error" role="alert">{chat.error}</p>
      {chat.mealRecovery?<a className="prisma-guide-action" href="alimentacao.html">Conferir a confirmação em Alimentação</a>:null}
      {chat.notice ? <p className="prisma-inline-notice" role="status">{chat.notice}</p> : null}
      {!chat.session?.access_token ? <p className="prisma-inline-notice"><a href="entrar.html">Entre na conta Health365</a> para enviar perguntas.</p> : null}
      <div className="prisma-connection flex items-center justify-center gap-2 flex-wrap"><span>{chat.connection}</span>{!chat.ready ? <button type="button" disabled={chat.checking} onClick={chat.verify}>{chat.checking ? 'Verificando…' : 'Tentar conectar'}</button> : null}</div>
      <p id="prisma-legal" className="prisma-legal text-center">A IA pode cometer erros. Considere verificar informações importantes.</p>
    </form>
    <Modal open={privacy} title="Privacidade e contexto" onClose={() => setPrivacy(false)}>
      <p>Somente a mensagem autorizada é enviada à Groq. Evite incluir nomes, documentos ou detalhes clínicos. Não há migração automática para um provedor pago.</p>
      <div className="prisma-context-controls"><label><input type="checkbox" disabled={chat.busy || !chat.preferences?.memory_enabled} checked={chat.useMemory} onChange={event => chat.context('memory', event.target.checked)} />Usar e salvar memória nesta pergunta</label>
        <label><input type="checkbox" disabled={chat.busy || !chat.preferences?.share_progress} checked={chat.useProgress} onChange={event => chat.context('progress', event.target.checked)} />Incluir resumo autorizado das minhas metas</label></div>
      <p>Estas opções só ficam disponíveis se ativadas nas configurações e são desmarcadas depois de cada envio. Memória: resumo revisável e últimas seis interações. Histórico {chat.preferences?.retention_days === 0 ? 'sem prazo, até você apagar' : `com retenção de ${chat.preferences?.retention_days || 90} dias`}.</p>
      <a href="configuracoes-prisma.html">Configurar a Prisma e apagar memória</a>
      <h3 className="mt-4">Limites da Prisma</h3><p>Posso conversar, explicar funções do Health365 e oferecer informações educativas com fontes selecionadas. Não reviso artigos em tempo real, não diagnostico, não prescrevo tratamentos e não substituo profissionais de saúde.</p>
      <p>A OMS alerta para informações incorretas, incompletas ou enviesadas e para confiança excessiva na automação. <a href="https://www.who.int/news/item/18-01-2024-who-releases-ai-ethics-and-governance-guidance-for-large-multi-modal-models" target="_blank" rel="noopener noreferrer">Consultar orientação da OMS sobre IA na saúde</a>.</p>
      <p>Emergência médica: SAMU 192. Apoio emocional: CVV 188. Não use o chat como atendimento de emergência.</p>
    </Modal>
    <Modal open={attachment} title="Anexos ainda não disponíveis" onClose={() => setAttachment(false)}><p>A Prisma recebe apenas mensagens de texto nesta versão. Nenhum arquivo ou foto será enviado. Você pode descrever sua dúvida no campo de mensagem, sem dados pessoais.</p></Modal>
  </div>;
}
