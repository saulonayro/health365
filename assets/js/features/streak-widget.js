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
            const input = event.target;
            const toggle = document.getElementById('streakPushToggle');
            if (!input.value) {
                if (toggle.dataset.enabled !== 'true') return;
                input.disabled = true;
                try {
                    await Health365Push.disable();
                    notifications.success('Horário removido e lembrete desativado.');
                } catch (error) {
                    notifications.error(error.message, 'Lembrete não desativado');
                } finally {
                    input.disabled = false;
                    await updatePushStatus();
                }
                return;
            }
            if (toggle.dataset.enabled !== 'true') return;
            input.disabled = true;
            try { await Health365Push.enable(input.value); notifications.success('Horário atualizado.'); }
            catch (error) { notifications.error(error.message, 'Horário não salvo'); }
            finally { input.disabled = false; await updatePushStatus(); }
        });
    }

    function togglePanel(badge, force) {
        const open = force ?? panel.hidden;
        panel.hidden = !open;
        badge.setAttribute('aria-expanded', String(open));
    }

    function renderCurrent(data) {
        if (!data || !panel) return;
        if(data.ruleVersion!==2){document.getElementById('streakCount').textContent='--';document.getElementById('streakEncouragement').textContent=streakMessage(data);document.getElementById('streakProgress').textContent='Calorias não entram na sequência. Atualização do servidor pendente.';return;}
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
            items.push(`<div class="streak-day ${day?.success ? 'is-success' : ''}" title="${Math.max(0, Math.min(3, Number(day?.goals_met) || 0))} de 3 metas: sono, exercício e água">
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
            button.textContent = current.enabled ? 'Desativar lembrete' : 'Ativar lembrete';
            button.dataset.enabled = String(current.enabled);
            button.dataset.channel = current.channel || 'web';
            if (!current.supported) {
                status.textContent = 'Notificações indisponíveis neste ambiente. No navegador, use HTTPS; no Android, instale uma versão sincronizada do app.';
            } else if (current.channel === 'local') {
                status.textContent = current.enabled
                    ? `Lembrete local diário ativo às ${current.reminderTime || '20:00'}. O Android pode entregá-lo com pequeno atraso.`
                    : 'Lembrete local do aparelho desativado.';
            } else {
                status.textContent = current.enabled ? 'Push web diário ativo.' : 'Push web diário desativado.';
            }
        } catch (error) {
            status.textContent = error.message || 'Não foi possível consultar as notificações.';
            button.disabled = true;
        }
    }

    async function togglePush(event) {
        const button = event.currentTarget;
        const wasEnabled = button.dataset.enabled === 'true';
        button.disabled = true;
        try {
            if (wasEnabled) await Health365Push.disable();
            else await Health365Push.enable(document.getElementById('streakReminderTime').value);
            notifications?.success(wasEnabled ? 'Lembrete desativado.' : 'Lembrete configurado.');
        } catch (error) {
            notifications?.error(error.message, 'Notificações');
        } finally {
            await updatePushStatus();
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
            if(current?.ruleVersion===2)renderDays(loaded?.days);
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
