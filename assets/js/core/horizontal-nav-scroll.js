(() => {
    const menus = document.querySelectorAll(
        '.dashboard-header .nav-menu, .historico-header .nav-menu, .relatorios-header .nav-menu, .topo .nav-menu, .activity-header .nav-menu'
    );

    menus.forEach((menu) => {
        let pointerId = null;
        let startX = 0;
        let startScrollLeft = 0;
        let moved = false;
        let suppressClick = false;

        const canScroll = () => menu.scrollWidth > menu.clientWidth + 1;
        const clamp = (value) => Math.max(0, Math.min(value, menu.scrollWidth - menu.clientWidth));

        menu.addEventListener('wheel', (event) => {
            if (!canScroll()) return;

            const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY)
                ? event.deltaX
                : event.deltaY;
            const next = clamp(menu.scrollLeft + delta);

            if (next === menu.scrollLeft) return;
            event.preventDefault();
            menu.scrollLeft = next;
        }, { passive: false });

        menu.addEventListener('pointerdown', (event) => {
            if (event.pointerType !== 'mouse' || event.button !== 0 || !canScroll()) return;

            pointerId = event.pointerId;
            startX = event.clientX;
            startScrollLeft = menu.scrollLeft;
            moved = false;
            menu.setPointerCapture(pointerId);
            menu.classList.add('is-dragging');
        });

        menu.addEventListener('pointermove', (event) => {
            if (event.pointerId !== pointerId) return;

            const distance = event.clientX - startX;
            if (Math.abs(distance) > 4) moved = true;
            menu.scrollLeft = clamp(startScrollLeft - distance);
        });

        const finishDrag = (event) => {
            if (event.pointerId !== pointerId) return;

            if (menu.hasPointerCapture(pointerId)) menu.releasePointerCapture(pointerId);
            suppressClick = moved;
            pointerId = null;
            menu.classList.remove('is-dragging');
            window.setTimeout(() => { suppressClick = false; }, 0);
        };

        menu.addEventListener('pointerup', finishDrag);
        menu.addEventListener('pointercancel', finishDrag);
        menu.addEventListener('click', (event) => {
            if (!suppressClick) return;
            event.preventDefault();
            event.stopPropagation();
        }, true);
    });
})();
