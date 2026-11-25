import { useEffect, useRef, useState } from 'react';
import { Copy, Check, ThumbsUp, ThumbsDown, Volume2, Square } from 'lucide-react';
import { PrismaMark } from './PrismaMark.jsx';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import { sourceList, safeLink } from '../model.js';
import { IconButton } from './Primitives.jsx';
import { guides } from '../tools.js';
import { WorkoutModel } from './WorkoutTools.jsx';
import { NutritionEstimate } from './NutritionTools.jsx';
import { usePageScroll } from '../usePageScroll.js';

const plugins = [remarkGfm], highlighting = [rehypeHighlight];
export function MessageContent({ text }) {
  return <Markdown remarkPlugins={plugins} rehypePlugins={highlighting} skipHtml urlTransform={safeLink}
    components={{ a: ({ children, href }) => href ? <a href={href} target={href.startsWith('https:') ? '_blank' : undefined} rel="noopener noreferrer">{children}</a> : <span>{children}</span>,
      img: ({ alt }) => <span>{alt}</span>, pre: ({ children }) => <pre tabIndex={0} aria-label="Bloco de código rolável">{children}</pre>,
      table: ({ children }) => <div className="prisma-markdown-table" tabIndex={0} role="region" aria-label="Tabela na resposta"><table>{children}</table></div> }}>
    {text}
  </Markdown>;
}
function revealChunks(text) {
  const words = text.match(/\S+\s*/g) || [];
  const chunks = [];
  for (let index = 0; index < words.length; index += 5) chunks.push(words.slice(index, index + 5).join(''));
  return chunks;
}
function ProgressiveMessageContent({ text }) {
  const chunks = revealChunks(text);
  const [visibleChunks, setVisibleChunks] = useState(0);
  useEffect(() => {
    const reducedMotion = document.documentElement.dataset.reduceMotion === 'true' ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) { setVisibleChunks(chunks.length); return; }
    setVisibleChunks(0);
    if (!chunks.length) return;
    const timer = window.setInterval(() => {
      setVisibleChunks(current => {
        const next = Math.min(current + 1, chunks.length);
        if (next === chunks.length) window.clearInterval(timer);
        return next;
      });
    }, 105);
    return () => window.clearInterval(timer);
  }, [text, chunks.length]);
  const complete = visibleChunks >= chunks.length;
  return <>
    {!complete ? <span className="prisma-sr-only">{text}</span> : null}
    <div aria-hidden={!complete}>
      <MessageContent text={complete ? text : chunks.slice(0, visibleChunks).join('')} />
    </div>
  </>;
}
export function MessageActions({ text }) {
  const [copied, setCopied] = useState(false), [feedback, setFeedback] = useState(null), [speaking, setSpeaking] = useState(false), [status, setStatus] = useState('');
  const timer = useRef(null);
  const speechAvailable = typeof window.speechSynthesis !== 'undefined' && typeof window.SpeechSynthesisUtterance !== 'undefined';
  useEffect(() => () => { clearTimeout(timer.current); if (speechAvailable) window.speechSynthesis.cancel(); }, []);
  async function copy() {
    try { await navigator.clipboard.writeText(text); setCopied(true); setStatus('Resposta copiada.'); clearTimeout(timer.current); timer.current = setTimeout(() => setCopied(false), 2000); }
    catch { setStatus('O navegador não permitiu copiar. Selecione o texto da resposta e copie manualmente.'); }
  }
  function rate(value) { setFeedback(value === feedback ? null : value); setStatus('Feedback marcado apenas nesta sessão; não enviado ao servidor.'); }
  function read() {
    if (!speechAvailable) return;
    window.speechSynthesis.cancel();
    if (speaking) { setSpeaking(false); return; }
    const utterance = new SpeechSynthesisUtterance(text); utterance.lang = 'pt-BR';
    utterance.onend = () => setSpeaking(false); utterance.onerror = () => { setSpeaking(false); setStatus('A leitura em voz alta não está disponível neste dispositivo.'); };
    setSpeaking(true); window.speechSynthesis.speak(utterance);
  }
  return <div className="prisma-actions mt-2"><div className="flex items-center gap-1 flex-wrap">
    <IconButton label={copied ? 'Resposta copiada' : 'Copiar resposta'} onClick={copy}>{copied ? <Check /> : <Copy />}</IconButton>
    <IconButton label="Feedback positivo" aria-pressed={feedback === 'up'} onClick={() => rate('up')}><ThumbsUp /></IconButton>
    <IconButton label="Feedback negativo" aria-pressed={feedback === 'down'} onClick={() => rate('down')}><ThumbsDown /></IconButton>
    <IconButton label={!speechAvailable ? 'Leitura indisponível neste dispositivo' : speaking ? 'Parar leitura' : 'Ler em voz alta'} disabled={!speechAvailable} onClick={read}>{speaking ? <Square /> : <Volume2 />}</IconButton>
  </div><p className="prisma-action-status" role="status">{status}</p></div>;
}
export function MessageFeed({ messages, busy, question, owner }) {
  const [animatedMessageId, setAnimatedMessageId] = useState(null);
  const wasBusy = useRef(false), requestStartId = useRef(null);
  const latestAssistant = [...messages].reverse().find(message => message.role === 'assistant');
  useEffect(() => {
    if (!wasBusy.current && busy) requestStartId.current = latestAssistant?.id ?? null;
    if (wasBusy.current && !busy && latestAssistant && latestAssistant.id !== requestStartId.current) {
      setAnimatedMessageId(latestAssistant.id);
    }
    wasBusy.current = busy;
  }, [busy, latestAssistant?.id]);
  usePageScroll(messages, busy);
  return <div className="prisma-feed flex-1 min-h-0" tabIndex={0} role="region" aria-label="Mensagens da conversa">
    <div className="prisma-message-list mx-auto w-full max-w-3xl" role="log" aria-live="polite" aria-relevant="additions">{messages.map(message => {
      const sources = sourceList(message.sources);
      return <article key={message.id} className={`prisma-message prisma-message-${message.role}`}>
        {message.role === 'assistant' ? <div className="prisma-assistant-avatar"><PrismaMark /></div> : null}
        <div className="prisma-message-body min-w-0"><span className="prisma-author">{message.role === 'user' ? 'Você' : 'Prisma'}</span>
          <div className="prisma-message-text">{message.role === 'user' ? <p>{message.text}</p> : message.id === animatedMessageId ? <ProgressiveMessageContent text={message.text} /> : <MessageContent text={message.text} />}</div>
          {message.role === 'assistant' && message.workout ? <WorkoutModel model={message.workout} owner={owner}/> : null}
          {message.role === 'assistant' && message.origin === 'local' && message.nutrition ? <NutritionEstimate items={message.nutrition} owner={owner} conversational={message.foodConversation}/> : null}
          {sources.length ? <ul className="prisma-sources">{sources.map(source => <li key={source.id}><a href={source.href} target={source.href.startsWith('https:') ? '_blank' : undefined} rel="noopener noreferrer">{source.title}</a></li>)}</ul> : null}
          {message.role === 'assistant' ? <><div className="prisma-guide-actions">{[...new Set(message.actions || [])].filter(key=>Object.hasOwn(guides,key)).map(key=><a key={key} className="prisma-guide-action" href={guides[key].href}>Abrir {guides[key].title}</a>)}</div><small className="prisma-answer-note">{message.origin==='local' ? 'Recurso do Health365; sem geração por IA ou envio à Groq. Não é avaliação clínica.' : message.origin === 'safety' ? 'Orientação de segurança do Health365; não é avaliação clínica.' : sources.length ? 'Resposta educativa. Confirme as informações nas fontes.' : 'Conversa gerada por IA; não é orientação clínica.'}</small><MessageActions text={message.text} /></> : null}
        </div>
      </article>;
    })}{busy ? <><article className="prisma-message prisma-message-user"><div className="prisma-message-body"><span className="prisma-author">Você</span><p>{question}</p></div></article><p role="status" className="prisma-typing"><span>Prisma está digitando</span><span className="prisma-typing-dots" aria-hidden="true"><i></i><i></i><i></i></span></p></> : null}</div>
  </div>;
}
