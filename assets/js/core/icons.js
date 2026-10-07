/* Compatibilidade para SVG externo em file:// e servidores locais.
   Mantém os ícones no HTML e insere os traços diretamente no SVG visível. */
(function () {
    const paths = {
        settings: '<path d="m9 3-.5 2.2-1.8 1L4.6 5.5 2.6 9l1.6 1.5v3L2.6 15l2 3.5 2.1-.7 1.8 1L9 21h4l.5-2.2 1.8-1 2.1.7 2-3.5-1.6-1.5v-3L19.4 9l-2-3.5-2.1.7-1.8-1L13 3Z"/><circle cx="11" cy="12" r="3"/>',
        moon: '<path d="M20 15a8 8 0 0 1-11-11A8.5 8.5 0 1 0 20 15Z"/>',
        bell: '<path d="M5 17h14l-2-3V9a5 5 0 0 0-10 0v5l-2 3ZM10 20h4"/>',
        text: '<path d="M3 6h12M9 6v14M5 20h8M16 11h6M19 11v9M17 20h4"/>',
        shield: '<path d="m12 3 8 3v6c0 4-4 7-8 9-4-2-8-5-8-9V6l8-3Z"/><path d="m8 12 3 3 5-6"/>',
        grid: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>',
        chart: '<path d="M4 20V5M4 20h16"/><path d="M7 16v-4M12 16V8M17 16V5"/>',
        trend: '<path d="M4 17 10 11l4 4 6-7"/><path d="M15 8h5v5"/>',
        bed: '<path d="M4 19V7M20 19v-7M4 15h16"/><path d="M7 15v-4h5a3 3 0 0 1 3 3v1M7 11V9h3a2 2 0 0 1 2 2"/>',
        leaf: '<path d="M20 4C11 4 5 8.2 5 14.2 5 18 7.7 20 11.2 20 17.2 20 20 14 20 4Z"/><path d="M4 20c3.7-4.5 7.7-7.2 12-8.5"/>',
        activity: '<circle cx="14.2" cy="4.6" r="1.8"/><path d="m12 9 2.1-2.2 2.4 1.5M12 9l-2.5 4.1 3.8 2.1 1.5 4.2M13.3 15.2l-4.4 3.2M15.2 10.3l3.3 3.1"/>',
        dumbbell: '<path d="m7 8 10 8M9.5 6l-4 4M18.5 14l-4 4M4.5 9 7 6.5l3 3-2.5 2.5ZM14 14.5l3-3 2.5 2.5-3 3Z"/>',
        scale: '<path d="M5 20h14l-1.2-12H6.2L5 20Z"/><path d="M8.5 8a3.5 3.5 0 0 1 7 0M12 11l1.7-1.4"/>',
        drop: '<path d="M12 3.5S5.5 10.2 5.5 14.4a6.5 6.5 0 0 0 13 0C18.5 10.2 12 3.5 12 3.5Z"/><path d="M9 15.5c.4 1.2 1.3 2 2.6 2.2"/>',
        user: '<circle cx="12" cy="8" r="3.3"/><path d="M5 20c.8-3.6 3.3-5.4 7-5.4s6.2 1.8 7 5.4"/>',
        pin: '<path d="M12 21s6-6.1 6-11a6 6 0 1 0-12 0c0 4.9 6 11 6 11Z"/><circle cx="12" cy="10" r="2"/>',
        calendar: '<rect x="4" y="5.5" width="16" height="14" rx="2"/><path d="M8 3.5v4M16 3.5v4M4 10h16"/>',
        target: '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="3"/><path d="M16.8 7.2 21 3M17.5 3H21v3.5"/>',
        bulb: '<path d="M8.3 15.5c-1.1-1-1.8-2.5-1.8-4.1a5.5 5.5 0 1 1 11 0c0 1.6-.7 3.1-1.8 4.1-.8.7-1.2 1.4-1.3 2.1H9.6c-.1-.7-.5-1.4-1.3-2.1Z"/><path d="M9.5 20h5M10.2 17.6h3.6"/>',
        clipboard: '<rect x="5" y="5" width="14" height="15" rx="2"/><path d="M9 5V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1M8.5 11h7M8.5 15h5"/>',
        camera: '<path d="M4 8.5h3l1.3-2h7.4l1.3 2h3v10H4z"/><circle cx="12" cy="13.5" r="3.2"/>',
        edit: '<path d="m4 20 4.1-1 10.1-10.1a2.1 2.1 0 0 0-3-3L5.1 16 4 20Z"/><path d="m13.8 7.2 3 3M4 20h16"/>',
        download: '<path d="M12 4v10M8.5 10.5 12 14l3.5-3.5M5 19h14"/>',
        search: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4.5 4.5"/>',
        refresh: '<path d="M19 8.5A7.5 7.5 0 0 0 6.2 6.2L4 8.5M4 4v4.5h4.5M5 15.5a7.5 7.5 0 0 0 12.8 2.3l2.2-2.3M20 20v-4.5h-4.5"/>',
        route: '<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M7.8 17.1c3.7-1.1 1.2-5.6 4.9-6.8 1.9-.6 2.8.2 3.5-1.5"/>',
        flame: '<path d="M12.8 3.5c.7 3-1.6 4.5-1.6 6.7 0 1.2.8 2.1 1.9 2.1 1.4 0 2.2-1.2 1.8-3.1 2.1 1.4 3.1 3.5 3.1 5.7a6 6 0 0 1-12 0c0-3.8 2.2-6.8 6.8-11.4Z"/>',
        star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"/>'
    };

    function hydrate(root = document) {
        const uses = root.matches?.('use') ? [root] : [...(root.querySelectorAll?.('use[href*="ui-icons.svg#"]') || [])];
        uses.forEach((use) => {
            const key = (use.getAttribute('href') || '').split('#').pop();
            if (paths[key]) {
                const svg = use.parentElement;
                // O observer pode receber um <use> já removido por outra hidratação.
                if (!svg || svg.localName !== 'svg') return;
                // Ao substituir o <use>, o viewBox do <symbol> externo se perde.
                // Preserva a escala e o centro do desenho em qualquer tamanho CSS.
                if (!svg.getAttribute('viewBox')) svg.setAttribute('viewBox', '0 0 24 24');
                svg.innerHTML = paths[key];
            }
        });
    }

    window.Health365Icons = { hydrate };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => hydrate());
    else hydrate();
    new MutationObserver((records) => records.forEach((record) => record.addedNodes.forEach((node) => {
        if (node.nodeType === Node.ELEMENT_NODE) hydrate(node);
    }))).observe(document.documentElement, { childList: true, subtree: true });
})();
