import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export function IconButton({ label, children, className = '', ...props }) {
  return <button type="button" aria-label={label} title={label} className={`prisma-icon-button ${className}`} {...props}>{children}</button>;
}
export function Modal({ open, title, onClose, children, className = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return <dialog ref={ref} className={`prisma-modal ${className}`} aria-label={title}
    onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => { if (event.target === ref.current) onClose(); }}>
    <div className="prisma-modal-body"><div className="flex items-center justify-between gap-4 mb-4"><h2>{title}</h2><IconButton label="Fechar" onClick={onClose}><X /></IconButton></div>{children}</div>
  </dialog>;
}
