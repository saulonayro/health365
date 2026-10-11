import { useEffect, useRef } from 'react';

// The document owns the conversation scroll. Never move someone reading older messages.
export function usePageScroll(messages, busy) {
  const following = useRef(true);
  useEffect(() => {
    const track = () => {
      const page = document.scrollingElement || document.documentElement;
      following.current = page.scrollHeight - page.scrollTop - page.clientHeight < 120;
    };
    window.addEventListener('scroll', track, { passive:true });
    return () => window.removeEventListener('scroll', track);
  }, []);
  useEffect(() => {
    if (!following.current) return;
    const frame = window.requestAnimationFrame(() => {
      if (following.current) document.getElementById('prisma-composer')?.scrollIntoView({ block:'end', behavior:'instant' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [messages, busy]);
}
