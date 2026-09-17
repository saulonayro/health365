(function () {
    let panel;

    function clampPercent(value) {
        return Math.max(0, Math.min(100, Math.round((Number(value) || 0) * 100)));
    }

    function buildWidget() {
        const header = document.querySelector('header');
        let host = document.querySelector('.user-section');
        if (!host && header) {
            host = document.createElement('div');
            host.className = 'user-section user-section--streak-only';
            header.appendChild(host);
        }
        if (!host || document.getElementById('streakBadge')) return;

        const badge = document.createElement('button');
        badge.id = 'streakBadge';
        badge.className = 'streak-badge';
        badge.type = 'button';
        badge.innerHTML = '<svg class="ui-icon" aria-hidden="true"><use href="assets/icons/ui-icons.svg#flame"></use></svg> <strong id="streakCount">0</strong> dias';
        badge.setAttribute('aria-expanded', 'false');

        panel = document.createElement('aside');
        panel.id = 'streakPanel';
        panel.className = 'streak-panel';
        panel.hidden = true;
        panel.innerHTML = `
            <div class="streak-panel__header">
                <div class="streak-panel__title">
                    <span class="streak-panel__mark" aria-hidden="true"><svg class="ui-icon"><use href="assets/icons/ui-icons.svg#flame"></use></svg></span>
                    <div><span class="streak-panel__eyebrow">SEU RITMO</span><strong>Sua sequência saudável</strong><p id="streakEncouragement">Carregando...</p></div>
                </div>
                <button type="button" id="streakClose" aria-label="Fechar">×</button>
            </div>
            <div id="streakProgress" class="streak-progress"></div>
            <section class="streak-calendar-section"><strong>Últimos 7 dias</strong><div id="streakCalendar" class="streak-calendar"></div></section>
            <div class="streak-notifications">
                <strong>Lembrete diário</strong>
                <label>Horário <input type="time" id="streakReminderTime" value="20:00"></label>
                <button type="button" id="streakPushToggle">Ativar notificações</button>
                <small id="streakPushStatus"></small>
            </div>`;

        host.insertBefore(badge, host.firstChild);
        document.body.appendChild(panel);
        badge.addEventListener('click', () => togglePanel(badge));
        panel.querySelector('#streakClose').addEventListener('click', () => togglePanel(badge, false));
        panel.querySelector('#streakPushToggle').addEventListener('click', togglePush);
        panel.querySelector('#streakReminderTime').addEventListener('change', async event => {
            if (document.getElementById('streakPushToggle').dataset.enabled !== 'true') return;
            event.target.disabled = true;
            try { await Health365Push.enable(event.target.value); notifications.success('Horário atualizado.'); }
            catch (error) { notifications.error(error.message, 'Horário não salvo'); }
            finally { event.target.disabled = false; await updatePushStatus(); }
        });
    }

    function togglePanel(badge, force) {
        const open = force ?? panel.hidden;
        panel.hidden = !open;
        badge.setAttribute('aria-expanded', String(open));
    }

    function renderCurrent(data) {
        if (!data || !panel) return;
        document.getElementById('streakCount').textContent = data.currentStreak || 0;
        document.getElementById('streakEncouragement').textContent = streakMessage(data);
        const progress = data.progress || {};
        document.getElementById('streakProgress').innerHTML = Object.entries(streakLabels).map(([key, label]) => {
            const percent = clampPercent(progress[key]);
            const reached = percent >= Math.round((HEALTH365_CONFIG.streakGoalThreshold ?? 0.7) * 100);
            return `<div class="streak-progress__item streak-progress__item--${key}">
                <span><span class="streak-progress__state" aria-hidden="true">${reached ? '✓' : '○'}</span>${label}</span><span>${percent}%</span>
                <div><i style="width:${percent}%"></i></div>
            </div>`;
        }).join('');
    }

    function renderDays(days) {
        const byDate = new Map((days || []).map((day) => [day.data, day]));
        const items = [];
        for (let offset = 6; offset >= 0; offset -= 1) {
            const date = new Date();
            date.setHours(12, 0, 0, 0);
            date.setDate(date.getDate() - offset);
            const key = Health365Date.localDate(date);
            const day = byDate.get(key);
            items.push(`<div class="streak-day ${day?.success ? 'is-success' : ''}" title="${Math.max(0, Math.min(4, Number(day?.goals_met) || 0))} de 4 metas">
                <span>${date.toLocaleDateString('pt-BR', { weekday: 'short' }).slice(0, 3)}</span>
                <strong>${date.getDate()}</strong>
            </div>`);
        }
        document.getElementById('streakCalendar').innerHTML = items.join('');
    }

    async function updatePushStatus() {
        const status = document.getElementById('streakPushStatus');
        const button = document.getElementById('streakPushToggle');
        if (!window.Health365Push) {
            status.textContent = 'Disponível no Dashboard.';
            button.disabled = true;
            return;
        }
        try {
            const current = await Health365Push.status();
            button.disabled = !current.supported;
            if (current.reminderTime) document.getElementById('streakReminderTime').value = current.reminderTime;
            button.textContent = current.enabled ? 'Desativar notificações' : 'Ativar notificações';
            button.dataset.enabled = String(current.enabled);
            status.textContent = current.supported ? (current.enabled ? 'Lembretes ativos.' : 'Lembretes desativados.') : 'Push web incompatível neste ambiente; push nativo pendente.';
        } catch (error) {
            status.textContent = error.message;
        }
    }

    async function togglePush(event) {
        const button = event.currentTarget;
        button.disabled = true;
        try {
            if (button.dataset.enabled === 'true') await Health365Push.disable();
            else await Health365Push.enable(document.getElementById('streakReminderTime').value);
            await updatePushStatus();
        } catch (error) {
            notifications?.error(error.message, 'Notificações');
        } finally {
            button.disabled = false;
        }
    }

    async function refresh() {
        if (!panel) return;
        try {
            const context = await Health365Auth.requireProfile();
            if (!context) return;
            const current = await streakSync();
            renderCurrent(current);
            const loaded = await streakLoad();
            renderDays(loaded?.days);
            await updatePushStatus();
        } catch (error) {
            await updatePushStatus();
            if (!String(error.message).toLowerCase().includes('not authenticated')) {
                document.getElementById('streakCount').textContent = '--';
                document.getElementById('streakEncouragement').textContent = 'Sequência indisponível. Tente reabrir a página.';
            }
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        buildWidget();
        refresh();
    });
    window.addEventListener('health365:streak-updated', (event) => renderCurrent(event.detail));
})();
