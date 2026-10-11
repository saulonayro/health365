import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export function IconButton({ label, children, className = '', ...props }) {
  return <button type="button" aria-label={label} title={label} className={`prisma-icon-button ${className}`} {...props}>{children}</button>;
}
export function Modal({ open, title, onClose, children, className = '', busy = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    const trigger = document.activeElement;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
    return () => {
      if (!open) return;
      if (dialog.open) dialog.close();
      if (trigger?.isConnected && !trigger.disabled) trigger.focus();
    };
  }, [open]);
  return <dialog ref={ref} className={`prisma-modal ${className}`} aria-label={title}
    onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => { if (event.target === ref.current) onClose(); }}>
    <div className="prisma-modal-body"><div className="prisma-modal-heading flex items-center justify-between gap-4 mb-4"><h2>{title}</h2><IconButton label="Fechar" disabled={busy} onClick={onClose}><X /></IconButton></div>{children}</div>
  </dialog>;
}
