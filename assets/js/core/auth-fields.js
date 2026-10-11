(function () {
    'use strict';
    // Mesmo dono para autenticação e formulários gerais; mantém o nome legado por compatibilidade.
    const forms = [...document.querySelectorAll('form[data-auth-fields], form[data-form-fields]')];
    const fields = form => [...form.querySelectorAll('input:not([type="hidden"]):not([type="file"]), select, textarea')];
    function fieldError(input, message) {
        const id = `${input.id}-error`;
        let error = document.getElementById(id);
        if (!error) {
            error = document.createElement('span');
            error.id = id;
            error.className = 'auth-field-error';
            (input.closest('.password-field') || input).insertAdjacentElement('afterend', error);
            input.setAttribute('aria-describedby', [input.getAttribute('aria-describedby'), id].filter(Boolean).join(' '));
        }
        error.textContent = message;
        input.setAttribute('aria-invalid', message ? 'true' : 'false');
    }
    function message(input, form) {
        const value = input.value;
        if (input.type === 'checkbox') return input.required && !input.checked ? 'Marque esta opção para continuar.' : '';
        if (input.required && !(input.dataset.passwordField !== undefined ? value : value.trim())) return 'Preencha este campo.';
        if (input.type === 'email' && (!input.validity.valid || (form.hasAttribute('data-form-fields') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())))) return 'Informe um e-mail válido, como nome@exemplo.com.';
        if (input.dataset.passwordField !== undefined && input.minLength > 0 && value.length < input.minLength) return `Use pelo menos ${input.minLength} caracteres.`;
        if (input.dataset.confirmPassword) {
            if (value !== document.getElementById(input.dataset.confirmPassword).value) return 'As senhas não coincidem. Digite a mesma senha nos dois campos.';
        }
        if (input.id === 'nome' && (value.trim().length < 2 || value.trim().length > 120)) return 'Informe um nome de 2 a 120 caracteres.';
        if (input.dataset.passwordField === undefined) {
            if (input.minLength > 0 && value.trim().length < input.minLength && value.trim()) return `Use pelo menos ${input.minLength} caracteres.`;
            if (input.maxLength > 0 && value.trim().length > input.maxLength) return `Use no máximo ${input.maxLength} caracteres.`;
            if (input.type === 'number' && value) {
                if (!Number.isFinite(Number(value)) || input.validity.badInput) return 'Informe um número válido.';
                if (input.validity.rangeUnderflow || input.validity.rangeOverflow) return `Informe um valor entre ${input.min} e ${input.max}.`;
                if (input.validity.stepMismatch) return input.step === '0.1' ? 'Use no máximo uma casa decimal.' : 'Informe um número inteiro.';
            }
            if (input.type === 'date' && value && (!input.validity.valid || (input.max && value > input.max))) return 'Informe uma data válida, sem ultrapassar o dia de hoje.';
        }
        return '';
    }
    function validate(form) {
        let first = null;
        for (const input of fields(form)) {
            if (input.disabled) continue;
            const error = message(input, form);
            fieldError(input, error);
            if (error && !first) first = input;
        }
        first?.focus();
        return !first;
    }
    const remask = [];
    for (const form of forms) {
        form.noValidate = true;
        for (const input of fields(form)) {
            input.addEventListener('input', () => {
                for (const field of fields(form).filter(field => field.getAttribute('aria-invalid') === 'true')) fieldError(field, message(field, form));
            });
            input.addEventListener('change', () => { if (input.getAttribute('aria-invalid') === 'true') fieldError(input, message(input, form)); });
            if (input.dataset.passwordField === undefined) continue;
            const wrapper = document.createElement('div');
            wrapper.className = 'password-field';
            input.replaceWith(wrapper);
            wrapper.append(input);
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'password-toggle';
            button.setAttribute('aria-controls', input.id);
            const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            for (const [name, value] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(name, value);
            const eye = document.createElementNS(svg.namespaceURI, 'path');
            eye.setAttribute('d', 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z');
            const pupil = document.createElementNS(svg.namespaceURI, 'circle');
            pupil.setAttribute('cx', '12'); pupil.setAttribute('cy', '12'); pupil.setAttribute('r', '3');
            const slash = document.createElementNS(svg.namespaceURI, 'path');
            slash.setAttribute('d', 'm3 3 18 18');
            svg.append(eye, pupil, slash); button.append(svg); wrapper.append(button);
            function reveal(show) {
                const start = input.selectionStart, end = input.selectionEnd;
                input.type = show ? 'text' : 'password';
                if (start !== null) input.setSelectionRange(start, end);
                slash.style.display = show ? 'none' : '';
                const label = `${show ? 'Ocultar' : 'Mostrar'} ${input.dataset.passwordField || 'senha'}`;
                button.setAttribute('aria-label', label); button.setAttribute('aria-pressed', String(show)); button.title = label;
            }
            reveal(false);
            button.addEventListener('click', () => reveal(input.type === 'password'));
            remask.push(() => reveal(false));
        }
    }
    window.addEventListener('pagehide', () => remask.forEach(reset => reset()));
    document.addEventListener('visibilitychange', () => { if (document.hidden) remask.forEach(reset => reset()); });
    const guards = new WeakMap();
    const disabledFields = new WeakMap();
    function snapshot(form) { return JSON.stringify(fields(form).map(field => [field.id, field.type === 'checkbox' ? field.checked : field.value])); }
    function protect(form) {
        if (guards.has(form)) return guards.get(form);
        const state = { baseline: snapshot(form), next: null, focus: null };
        const panel = document.createElement('section'); panel.className = 'form-discard-guard'; panel.hidden = true; panel.dataset.discardGuard = '';
        const title = document.createElement('p'); title.textContent = 'Você tem alterações não salvas. Deseja descartá-las?';
        const keep = document.createElement('button'); keep.type = 'button'; keep.textContent = 'Continuar editando'; keep.dataset.keepEditing = '';
        const discard = document.createElement('button'); discard.type = 'button'; discard.textContent = 'Descartar alterações'; discard.dataset.discardEdits = '';
        panel.append(title, keep, discard); form.append(panel);
        keep.addEventListener('click', () => { panel.hidden = true; state.next = null; state.focus?.focus(); });
        discard.addEventListener('click', () => { const next = state.next; state.next = null; panel.hidden = true; state.baseline = snapshot(form); next?.(); });
        state.dirty = () => snapshot(form) !== state.baseline;
        state.clean = () => { state.baseline = snapshot(form); panel.hidden = true; state.next = null; };
        state.request = next => {
            if (form.getAttribute('aria-busy') === 'true') return;
            if (!state.dirty()) { next(); return; }
            state.next = next; state.focus = document.activeElement; panel.hidden = false; keep.focus();
        };
        window.addEventListener('beforeunload', event => { if (state.dirty() || form.getAttribute('aria-busy') === 'true') { event.preventDefault(); event.returnValue = ''; } });
        window.addEventListener('health365:before-back', event => {
            if (event.defaultPrevented || (!state.dirty() && form.getAttribute('aria-busy') !== 'true')) return;
            event.preventDefault(); state.request(event.detail.proceed);
        });
        document.addEventListener('click', event => {
            const link = event.target.closest?.('a[href]');
            if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || link.target === '_blank' || link.hasAttribute('download') || (!state.dirty() && form.getAttribute('aria-busy') !== 'true')) return;
            if (link.href.split('#')[0] === window.location.href.split('#')[0]) return;
            event.preventDefault(); state.request(() => window.location.assign(link.href));
        });
        guards.set(form, state); return state;
    }
    async function request(work, timeoutMs = 15000) {
        const controller = new AbortController(); let timer;
        try {
            return await Promise.race([Promise.resolve().then(() => work(controller.signal)), new Promise((_, reject) => {
                timer = setTimeout(() => { controller.abort(); reject(new Error('Confirmação indisponível')); }, timeoutMs);
            })]);
        } finally { clearTimeout(timer); controller.abort(); }
    }
    window.Health365AuthFields = Object.freeze({ validate, fieldError, protect, request,
        clear(form) { for (const input of fields(form)) fieldError(input, ''); },
        status(form, text) { const node = form.querySelector('[data-form-status], [data-auth-status]'); if (node) node.textContent = text; },
        busy(form, value) {
            form.setAttribute('aria-busy', String(value)); form.querySelector('button[type="submit"]').disabled = value;
            if (!form.hasAttribute('data-form-fields')) return;
            if (value) {
                const controls = [...form.querySelectorAll('input, select, textarea, button:not([type="submit"])')];
                disabledFields.set(form, controls.map(control => [control, control.disabled]));
                for (const control of controls) control.disabled = true;
            } else {
                for (const [control, disabled] of disabledFields.get(form) || []) control.disabled = disabled;
                disabledFields.delete(form);
            }
        }
    });
    window.Health365FormFields = window.Health365AuthFields;
})();
