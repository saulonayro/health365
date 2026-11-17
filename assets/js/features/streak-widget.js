(function () {
    let panel;
    let refreshing = false, refreshAgain = false, generation = 0, pendingCelebration = null, celebration, ownerShown = null, profileShown = null;
    let recoveryShown=null,restoreReview=null,restoring=false,restoreUncertain=false,restoreDialog;
    let thawDialog,thawTimers=[],thawRun=0,thawArt,thawArtFailed=false;
    const today = () => Health365Date.profileDate(profileShown);
    function requestRefresh() {
        if (restoring) { refreshAgain = true; return; }
        if (restoreDialog?.open) restoreDialog.close();
        generation++; pendingCelebration = null;
        if (refreshing) refreshAgain = true; else void refresh();
    }
    async function bounded(task) {
        let timer;
        try { return await Promise.race([task, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Tempo de consulta esgotado.')), 12000); })]); }
        finally { clearTimeout(timer); }
    }
    function clearPresentation(message) {
        pendingCelebration = null;
        closeThaw();
        if (!panel) return;
        document.getElementById('streakCount').textContent = '—';
        document.getElementById('streakBadge').dataset.tier = 'neutral';
        document.getElementById('streakBadge').setAttribute('aria-label', 'Abrir minha sequência — dados indisponíveis');
        panel.dataset.tier = 'neutral';
        recoveryShown=null;restoreReview=null;restoreUncertain=false;
        document.getElementById('streakRecovery').hidden=true;
        document.getElementById('streakRecoveryUnavailable').hidden=false;
        if(restoreDialog?.open)restoreDialog.close();
        document.getElementById('streakTitle').textContent = 'Sua sequência';
        for (const id of ['streakTier','streakRecord','streakProgress','streakCalendar']) document.getElementById(id).textContent = '';
        document.getElementById('streakEncouragement').textContent = message;
    }
    const tiers = [
        { start: 0, name: 'Começando', color: 'neutral', next: 1 },
        { start: 1, name: 'Sequência laranja', color: 'orange', next: 10 },
        { start: 10, name: 'Sequência vermelha', color: 'red', next: 30 },
        { start: 30, name: 'Sequência intensa', color: 'crimson', next: 50 },
        { start: 50, name: 'Sequência rosa', color: 'pink', next: 100 },
        { start: 100, name: 'Sequência azul', color: 'blue', next: null }
    ];
    function validCount(value) { return Number.isSafeInteger(value) && value >= 0; }
    function tierFor(days) { return [...tiers].reverse().find(tier => validCount(days) && days >= tier.start) || tiers[0]; }
    function eligible(data) { return data?.ruleVersion === 2 && data.success === true && validCount(data.currentStreak) && data.currentStreak > 0; }
    function claim(storage, owner, date) {
        if (!owner || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
        try {
            const key = `health365:streak:celebrated:${owner}`;
            if (storage.getItem(key) === date) return false;
            storage.setItem(key, date); return true;
        } catch { return false; } // Sem armazenamento, não repetir celebrações a cada página.
    }
    const flame = '<svg class="streak-flame" viewBox="0 0 24 28" aria-hidden="true"><path class="streak-flame__outer" d="M13 1C14 7 8 9 8 14c-2-1-3-3-3-5C2 12 1 15 1 18a11 11 0 0 0 22 0c0-5-3-9-6-12 0 4-1 6-3 7 2-5 1-9-1-12Z"/><path class="streak-flame__inner" d="M12 14c0 4-5 5-5 9a5 5 0 0 0 10 0c0-3-2-6-4-8 0 3-1 4-2 5 1-2 2-4 1-6Z"/></svg>';
    window.Health365StreakPresentation = { tierFor, eligible, claim };

    function clampPercent(value) {
        return Math.max(0, Math.min(100, (Number(value) || 0) * 100));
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
        badge.innerHTML = flame + ' <strong id="streakCount">—</strong> <span id="streakUnit">dias</span>';
        badge.setAttribute('aria-expanded', 'false');
        badge.setAttribute('aria-controls', 'streakPanel');
        badge.setAttribute('aria-label', 'Abrir minha sequência');

        panel = document.createElement('dialog');
        panel.id = 'streakPanel';
        panel.className = 'streak-panel';
        panel.setAttribute('aria-labelledby', 'streakTitle');
        panel.innerHTML = `
            <div class="streak-panel__header">
                <div class="streak-panel__title">
                    <span class="streak-panel__mark" aria-hidden="true">${flame}</span>
                    <div><span class="streak-panel__eyebrow">UM DIA DE CADA VEZ</span><h2 id="streakTitle">Sua sequência</h2><p id="streakEncouragement">Carregando...</p></div>
                </div>
                <button type="button" id="streakClose" aria-label="Fechar">×</button>
            </div>
            <p id="streakTier" class="streak-tier" role="status"></p>
            <p id="streakRecord" class="streak-record"></p>
            <section id="streakRecovery" class="streak-recovery" hidden aria-labelledby="streakMascotTitle">
                <img id="streakMascot" width="160" height="160" alt="">
                <div><h3 id="streakMascotTitle"></h3><p id="streakMascotCopy"></p><p id="streakRecoveryQuota"></p>
                <p class="streak-recovery__note">3 restaurações gratuitas por mês, sem acúmulo. Não há compra de usos extras.</p>
                <button type="button" id="streakRestore" class="streak-refresh" hidden>Restaurar 1 dia</button></div>
            </section>
            <p id="streakRecoveryUnavailable" class="streak-recovery__note" hidden>As restaurações precisam da atualização do servidor. Nenhum uso foi confirmado por esta tela.</p>
            <div id="streakProgress" class="streak-progress"></div>
            <section class="streak-calendar-section"><strong>Últimos 7 dias</strong><div id="streakCalendar" class="streak-calendar"></div></section>
            <p class="streak-rule">Um dia conta quando você registra pelo menos 70% de duas das três metas: sono, atividade física e hidratação. O mesmo dia conta uma única vez. Calorias não são uma meta.</p>
            <p id="streakStatus" class="streak-status" role="status" aria-live="polite"></p>
            <button type="button" id="streakRefresh" class="streak-refresh">Atualizar sequência</button>
            <details class="streak-notifications">
                <summary>Lembrete diário</summary>
                <label>Horário <input type="time" id="streakReminderTime" value="20:00"></label>
                <button type="button" id="streakPushToggle">Ativar notificações</button>
                <small id="streakPushStatus"></small>
            </details>`;

        host.insertBefore(badge, host.firstChild);
        document.body.appendChild(panel);
        restoreDialog=document.createElement('dialog');restoreDialog.className='streak-restore-dialog';
        restoreDialog.setAttribute('aria-labelledby','streakRestoreTitle');restoreDialog.setAttribute('aria-describedby','streakRestoreDescription');
        restoreDialog.innerHTML='<h2 id="streakRestoreTitle">Usar uma restauração gratuita?</h2><p id="streakRestoreDescription"></p><p id="streakRestoreStatus" role="status" aria-live="polite"></p><div class="streak-restore-actions"><button type="button" id="streakRestoreCancel">Cancelar</button><button type="button" id="streakRestoreConfirm" class="streak-refresh">Restaurar 1 dia</button></div>';
        document.body.appendChild(restoreDialog);
        panel.querySelector('#streakRestore').addEventListener('click',reviewRestore);
        restoreDialog.querySelector('#streakRestoreCancel').addEventListener('click',()=>restoreDialog.close());
        restoreDialog.addEventListener('close',()=>{const target=document.getElementById('streakRestore');if(panel.open&&!thawDialog?.open)(target.hidden||target.disabled?document.getElementById('streakClose'):target).focus();});
        restoreDialog.querySelector('#streakRestoreConfirm').addEventListener('click',confirmRestore);
        badge.addEventListener('click', () => togglePanel(badge));
        panel.querySelector('#streakClose').addEventListener('click', () => togglePanel(badge, false));
        panel.querySelector('#streakRefresh').addEventListener('click', requestRefresh);
        panel.addEventListener('close', () => { badge.setAttribute('aria-expanded', 'false'); badge.focus(); });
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
        const open = force ?? !panel.open;
        if (open) { panel.showModal(); requestRefresh(); } else panel.close();
        badge.setAttribute('aria-expanded', String(open));
    }

    function renderCurrent(data) {
        if (!data || !panel) return;
        if(data.ruleVersion!==2){clearPresentation(streakMessage(data));document.getElementById('streakProgress').textContent='Calorias não entram na sequência. Atualização do servidor pendente.';return;}
        const count = validCount(data.currentStreak) ? data.currentStreak : null;
        renderRecovery(data);
        const tier = tierFor(count);
        document.getElementById('streakCount').textContent = count ?? '—';
        document.getElementById('streakUnit').textContent = count === 1 ? 'dia' : 'dias';
        document.getElementById('streakBadge').dataset.tier = tier.color;
        document.getElementById('streakBadge').setAttribute('aria-label', count === null ? 'Sequência indisponível' : `Abrir sequência de ${count} ${count === 1 ? 'dia' : 'dias'}. ${tier.name}`);
        panel.dataset.tier = tier.color;
        document.getElementById('streakTier').textContent = count === null ? 'Não foi possível confirmar sua sequência.' : `${tier.name}${tier.next ? ` · próximo marco: ${tier.next} ${tier.next === 1 ? 'dia' : 'dias'}` : ' · 100 dias ou mais'}`;
        document.getElementById('streakTitle').textContent = count === null ? 'Sua sequência' : `${count} ${count === 1 ? 'dia' : 'dias'} de sequência`;
        document.getElementById('streakRecord').textContent = validCount(data.longestStreak) ? `Seu recorde: ${data.longestStreak} ${data.longestStreak === 1 ? 'dia' : 'dias'}` : '';
        document.getElementById('streakEncouragement').textContent = data.success ? 'Seu progresso de hoje foi confirmado. Continue no seu ritmo.' : streakMessage(data);
        const progress = data.progress || {};
        document.getElementById('streakProgress').innerHTML = Object.entries(streakLabels).map(([key, label]) => {
            const percent = clampPercent(progress[key]);
            const reached = percent >= (HEALTH365_CONFIG.streakGoalThreshold ?? 0.7) * 100;
            // Não arredondar uma meta ainda pendente para 70% na apresentação.
            const displayValue = reached ? percent : Math.min(percent, (HEALTH365_CONFIG.streakGoalThreshold ?? 0.7) * 100 - .1);
            const displayPercent = new Intl.NumberFormat('pt-BR', { maximumFractionDigits:1 }).format(displayValue);
            return `<div class="streak-progress__item streak-progress__item--${key}">
                <span><span class="streak-progress__state" aria-hidden="true">${reached ? '✓' : '○'}</span>${label}</span><span>${displayPercent}%</span>
                <div><i style="width:${percent}%"></i></div>
            </div>`;
        }).join('');
    }

    function renderRecovery(data){
        recoveryShown=window.Health365StreakRecovery?.parse(data)||null;
        const r=recoveryShown,section=document.getElementById('streakRecovery'),button=document.getElementById('streakRestore');
        section.hidden=!r;document.getElementById('streakRecoveryUnavailable').hidden=!!r;
        if(!r){button.hidden=true;return;}
        if(!thawArt&&typeof Image==='function'){
            thawArt=new Image();thawArt.src='../assets/mascot/heart-runner-body.png';
        }
        const image=document.getElementById('streakMascot');image.src=`../assets/mascot/heart-runner-${r.mascot}.png`;
        image.alt=r.mascot==='active'?'Coração corredor com luvas brancas e uma aura de fogo':r.mascot==='frozen'?'Coração corredor pausado dentro de um bloco de gelo':'Coração corredor pronto para começar';
        document.getElementById('streakMascotTitle').textContent=r.mascot==='active'?'Sua sequência está ativa':r.mascot==='frozen'?'Sua sequência fez uma pausa':'Um primeiro passo para começar';
        document.getElementById('streakMascotCopy').textContent=r.mascot==='frozen'?'Restaure um dia elegível ou confirme o primeiro dia de uma nova sequência para descongelar. No seu ritmo.':r.mascot==='active'?'Continue no seu ritmo. Dias restaurados preservam a continuidade, sem somar um dia conquistado.':'O mascote acende quando seu primeiro dia for confirmado.';
        const date=Health365Date.parse(r.renewsOn).toLocaleDateString('pt-BR');
        document.getElementById('streakRecoveryQuota').textContent=`${r.remaining} de 3 restaurações disponíveis. Renova em ${date}.`;
        button.hidden=!r.eligibleDate||r.remaining===0;button.disabled=restoring||restoreUncertain;
    }

    function reviewRestore(){
        const r=recoveryShown;if(!r?.eligibleDate||!r.remaining||!ownerShown||restoring||restoreUncertain)return;
        if(!restoreReview||restoreReview.owner!==ownerShown||restoreReview.date!==r.eligibleDate||restoreReview.month!==r.month)
            restoreReview={owner:ownerShown,date:r.eligibleDate,month:r.month,operation:crypto.randomUUID(),generation};
        else restoreReview.generation=generation;
        document.getElementById('streakRestoreDescription').textContent=`Recuperar a continuidade de ${Health365Date.parse(r.eligibleDate).toLocaleDateString('pt-BR')} usando 1 das ${r.remaining} restaurações disponíveis. Isso não cria registros de saúde nem conta esse dia como meta cumprida.`;
        document.getElementById('streakRestoreStatus').textContent='';
        document.getElementById('streakRestoreConfirm').disabled=false;
        restoreDialog.showModal();document.getElementById('streakRestoreCancel').focus();
    }

    async function confirmRestore(){
        const review=restoreReview;if(restoring||!review||review.owner!==ownerShown||review.generation!==generation)return;
        restoring=true;const confirm=document.getElementById('streakRestoreConfirm');confirm.disabled=true;
        document.getElementById('streakRestoreStatus').textContent='Confirmando a restauração…';
        try{
            const result=await bounded(window.Health365StreakRecovery.restore(review));
            if(review.generation!==generation||review.owner!==ownerShown)return;
            restoreUncertain=false;renderCurrent(result);restoreDialog.close();restoreReview=null;
            document.getElementById('streakStatus').textContent='Continuidade restaurada. Nenhum registro de saúde foi alterado.';
            // Efeito decorativo após o recibo: não participa da escrita nem pode convertê-la em erro.
            if(result.replayed!==true&&result.confirmed===true&&recoveryShown?.mascot==='active'){
                try{playThaw(review.owner);}catch{closeThaw();}
            }
            requestRefresh();
        }catch{
            if(review.generation!==generation||review.owner!==ownerShown)return;
            restoreUncertain=true;document.getElementById('streakRestore').disabled=true;
            document.getElementById('streakRestoreStatus').textContent='A resposta não foi confirmada. Feche esta janela e atualize a sequência antes de tentar novamente. A operação pode ter sido concluída; o identificador foi mantido.';
        }finally{restoring=false;if(refreshAgain){refreshAgain=false;requestRefresh();}}
    }

    function reducedThawMotion(){
        return document.documentElement.dataset.reduceMotion==='true'||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches===true;
    }
    function cancelThawTimers(){thawRun++;thawTimers.forEach(clearTimeout);thawTimers=[];}
    function closeThaw(){cancelThawTimers();if(thawDialog?.open)thawDialog.close();}
    function reduceThaw(){
        if(!thawDialog?.open)return;
        cancelThawTimers();thawDialog.dataset.phase='reduced';thawDialog.classList.remove('is-running','has-flames');
        document.getElementById('streakThawPhase').textContent='Sua sequência está ativa. Siga no seu ritmo.';
    }
    function buildThaw(){
        if(thawDialog)return;
        const arm=(side,x,y)=>`<g transform="translate(${x} ${y})${side==='back'?' scale(-1 1)':''}"><g class="thaw-arm thaw-arm--${side}"><path d="M0 0 Q-3 17 0 34" class="thaw-limb"/><g transform="translate(0 34)"><g class="thaw-forearm"><path d="M0 0 Q2 13 0 26" class="thaw-limb"/><use class="thaw-glove" href="#streakThawGlove" transform="translate(0 43) rotate(180) scale(.8)"/></g></g></g></g>`;
        const leg=(side,x,y)=>`<g transform="translate(${x} ${y})"><g class="thaw-leg thaw-leg--${side}"><path d="M0 0 Q12 20 0 44" class="thaw-limb"/><g transform="translate(0 44)"><g class="thaw-shin"><path d="M0 0 Q-7 23 0 44" class="thaw-limb"/><g transform="translate(0 44)"><g class="thaw-foot"><use class="thaw-shoe" href="#streakThawShoe"/></g></g></g></g></g></g>`;
        thawDialog=document.createElement('dialog');thawDialog.className='streak-thaw';
        thawDialog.setAttribute('aria-labelledby','streakThawTitle');thawDialog.setAttribute('aria-describedby','streakThawDescription');
        thawDialog.innerHTML=`<h2 id="streakThawTitle">Sequência restaurada!</h2>
          <p id="streakThawDescription">Sua continuidade foi recuperada. Nenhuma meta ou registro de saúde foi criado.</p>
          <div class="streak-thaw__stage" aria-hidden="true">
          <svg viewBox="0 0 480 440" width="480" height="440" focusable="false">
            <defs>
              <g id="streakThawGlove" stroke="#104e4b" stroke-width="3.5" stroke-linejoin="round" fill="#fff">
                <path d="M-13-4Q-21-13-13-21Q-8-26-3-19Q-3-30 6-29Q15-29 14-20Q25-23 28-13Q33-6 25 2Q28 14 14 17L-3 16Q-16 11-13-4Z"/>
                <path d="M-10-8Q-2-14 2-5M8-20L10-8M19-15L18-6" fill="none" stroke-width="2.5"/>
                <path d="M-4 15L14 16L13 24L-6 22Z" fill="#e6f8ef"/>
              </g>
              <g id="streakThawShoe" stroke="#104e4b" stroke-width="3.5" stroke-linejoin="round">
                <path d="M-16-2Q-22 15-12 28Q5 34 39 22Q54 15 48 3Q44-5 28-4L8-8Q-5-15-16-2Z" fill="#fff"/>
                <path d="M-14 19Q5 25 48 7L49 17Q34 33 1 34Q-14 35-14 19Z" fill="#14ac9f"/>
                <path d="M-8 2L7 12L26 0L12-5Z" fill="#9ce3c7" stroke="none"/>
                <path d="M10-5L8 4M19-4L17 4M28-2L26 5" fill="none" stroke-width="2.5"/>
                <path d="M-12 27Q8 37 47 19" fill="none" stroke="#fff"/>
              </g>
            </defs>
            <ellipse class="thaw-shadow" cx="244" cy="401" rx="72" ry="10"/>
            <g class="thaw-speed" fill="none" stroke-width="5" stroke-linecap="round"><path d="M73 337H117M87 363H126M352 345H386"/></g>
            <g class="thaw-puppet">
              <g class="thaw-flames"><g class="thaw-flames__sway">
                <path class="thaw-flame--outer" fill="#ff8a0b" d="M122 319C63 276 94 222 111 199C111 223 130 227 128 203C117 154 145 110 181 91C162 122 193 138 208 102C225 66 264 65 266 20C310 58 288 90 312 112C335 132 349 99 342 86C390 121 371 161 384 179C397 196 404 182 409 170C441 217 402 244 404 264C409 282 425 270 430 256C440 314 388 349 346 345Z"/>
                <path class="thaw-flame--inner" fill="#ffdc37" d="M144 303C111 269 132 242 148 223C147 247 170 242 165 218C152 179 182 160 203 146C199 178 225 168 236 137C245 115 265 98 272 81C292 114 268 141 287 161C304 174 323 162 326 146C354 177 326 207 348 222C365 233 378 217 378 205C405 250 357 256 373 289C389 298 399 285 399 280C401 312 362 328 335 325Z"/>
              </g></g>
              <g class="thaw-runner">
                ${arm('back',326,178)}${leg('back',271,277)}${leg('front',220,280)}
                <image class="thaw-body" href="../assets/mascot/heart-runner-body.png" x="90" y="58" width="300" height="282"/>
                ${arm('front',151,193)}
              </g>
            </g>
            <g class="thaw-ice"><image href="../assets/mascot/heart-runner-frozen.png" x="70" y="32" width="340" height="350"/>
              <g class="thaw-cracks" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M234 69L218 125L248 156L230 210L267 249L253 312L270 352"/><path d="M248 156L303 148L331 116M230 210L186 233L156 217M267 249L315 265L337 300"/></g>
            </g>
            <g class="thaw-shards" fill="#a4e8f7" fill-opacity=".83" stroke="#dffbff" stroke-width="3">
              <path class="thaw-shard" style="--dx:-105px;--dy:80px;--turn:-70deg" d="M98 149L171 112L159 215L115 241Z"/>
              <path class="thaw-shard" style="--dx:108px;--dy:94px;--turn:82deg" d="M319 113L386 152L360 246L310 215Z"/>
              <path class="thaw-shard" style="--dx:-75px;--dy:125px;--turn:-95deg" d="M132 274L195 247L224 334L161 356Z"/>
              <path class="thaw-shard" style="--dx:90px;--dy:120px;--turn:105deg" d="M279 250L342 278L319 361L256 336Z"/>
              <path class="thaw-shard" style="--dx:-50px;--dy:-45px;--turn:-40deg" d="M164 91L228 65L213 123Z"/>
              <path class="thaw-shard" style="--dx:55px;--dy:-40px;--turn:45deg" d="M263 65L326 90L283 126Z"/>
            </g>
          </svg>
          <img class="streak-thaw__static" src="../assets/mascot/heart-runner-active.png" width="320" height="320" alt="">
          </div>
          <p id="streakThawPhase" class="streak-thaw__caption" aria-hidden="true"></p>
          <button type="button" id="streakThawContinue">Continuar</button>`;
        document.body.appendChild(thawDialog);
        document.getElementById('streakThawContinue').addEventListener('click',closeThaw);
        thawDialog.addEventListener('close',()=>{cancelThawTimers();if(document.visibilityState!=='hidden')(panel?.open?document.getElementById('streakClose'):document.getElementById('streakBadge'))?.focus();});
        thawDialog.querySelector('.thaw-body').addEventListener('error',()=>{thawArtFailed=true;reduceThaw();});
        const media=window.matchMedia?.('(prefers-reduced-motion: reduce)');
        media?.addEventListener?.('change',()=>{if(reducedThawMotion())reduceThaw();});
    }
    function playThaw(owner){
        if(owner!==ownerShown||!panel?.open||document.visibilityState==='hidden')return;
        buildThaw();cancelThawTimers();pendingCelebration=null;
        thawDialog.classList.remove('is-running','has-flames');thawDialog.showModal();
        document.getElementById('streakThawContinue').focus();
        // Sem arte pronta, nunca exibir braços/pernas soltos enquanto a imagem baixa.
        if(reducedThawMotion()||thawArtFailed||!thawArt?.complete||!thawArt.naturalWidth){reduceThaw();return;}
        const run=thawRun;
        const phase=(name,label)=>{
            if(run!==thawRun||owner!==ownerShown||!thawDialog.open)return;
            thawDialog.dataset.phase=name;document.getElementById('streakThawPhase').textContent=label;
            if(name==='running')thawDialog.classList.add('is-running');
            if(name==='igniting')thawDialog.classList.add('has-flames');
            if(name==='restored')thawTimers=[];
        };
        phase('cracking','O gelo está rachando…');
        for(const [at,name,label] of [[950,'jumping','De volta ao seu ritmo!'],[1750,'running','Um passo de cada vez.'],[2650,'igniting','Sua sequência está voltando!'],[4850,'restored','Sua sequência está ativa. Siga no seu ritmo.']])
            thawTimers.push(setTimeout(()=>phase(name,label),at));
    }

    function renderDays(days) {
        const byDate = new Map((days || []).map((day) => [day.data, day]));
        const items = [];
        for (let offset = 6; offset >= 0; offset -= 1) {
            const date = Health365Date.parse(today());
            date.setDate(date.getDate() - offset);
            const key = Health365Date.localDate(date);
            const day = byDate.get(key);
            const goals = Math.max(0, Math.min(3, Number(day?.goals_met) || 0));
            const restored=recoveryShown?.restoredDates.includes(key)&&!day?.success;
            const state = day?.success ? 'Dia confirmado' : restored?'Dia restaurado, sem metas confirmadas':day ? `${goals} de 3 metas confirmadas` : 'Sem registro';
            const label = `${date.toLocaleDateString('pt-BR')}: ${state}`;
            items.push(`<div class="streak-day ${day?.success ? 'is-success' : restored?'is-restored':''}" aria-label="${label}" ${offset === 0 ? 'aria-current="date"' : ''} title="${label}">
                <span>${date.toLocaleDateString('pt-BR', { weekday: 'short' }).slice(0, 3)}</span>
                <strong>${date.getDate()}</strong>
                <span class="streak-day__state" aria-hidden="true">${day?.success ? '✓' : restored?'R':day ? '○' : '—'}</span>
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

    async function tryCelebrate() {
        const pending = pendingCelebration;
        if (!pending || document.visibilityState === 'hidden' || document.querySelector('dialog[open]') ||
            document.activeElement?.matches('input,textarea,select,[contenteditable=true]')) return;
        pendingCelebration = null;
        const show = async () => {
            if (pending.generation !== generation || pending.date !== today()) return;
            const user = await bounded(Health365Auth.currentUser());
            if (user?.id !== pending.owner || pending.generation !== generation || pending.date !== today()) return;
            // Outro diálogo pode ter aberto enquanto a conta era conferida.
            if (document.querySelector('dialog[open]') || document.visibilityState === 'hidden' || document.activeElement?.matches('input,textarea,select,[contenteditable=true]')) { pendingCelebration = pending; return; }
            if (!claim(localStorage, pending.owner, pending.date)) return;
            if (!celebration) {
                celebration = document.createElement('dialog'); celebration.className = 'streak-celebration';
                celebration.setAttribute('aria-labelledby', 'streakCelebrationTitle');
                celebration.innerHTML = `<div class="streak-confetti" aria-hidden="true">${Array.from({length:12},(_,i)=>`<i style="--i:${i}"></i>`).join('')}</div>${flame}<p class="streak-panel__eyebrow">PROGRESSO CONFIRMADO</p><h2 id="streakCelebrationTitle"></h2><p class="streak-celebration__message"></p><p>Cada pequeno passo faz parte da sua rotina. No seu ritmo.</p><button type="button">Continuar</button>`;
                celebration.querySelector('button').addEventListener('click', () => celebration.close());
                celebration.addEventListener('close', () => document.getElementById('streakBadge')?.focus());
                document.body.appendChild(celebration);
            }
            celebration.dataset.tier = tierFor(pending.count).color;
            celebration.querySelector('h2').textContent = `${pending.count} ${pending.count === 1 ? 'dia' : 'dias'} de sequência!`;
            celebration.querySelector('.streak-celebration__message').textContent = tiers.some(t => t.start === pending.count) ? 'Sua sequência ganhou uma nova cor.' : 'Mais um dia para celebrar.';
            celebration.showModal();
        };
        try {
            if (navigator.locks?.request) await navigator.locks.request(`health365-streak:${pending.owner}`, show);
            else await show(); // Melhor esforço entre abas em navegadores sem Web Locks.
        } catch { /* Uma celebração nunca bloqueia o registro ou a navegação. */ }
    }

    async function refresh() {
        if (!panel || refreshing) return;
        refreshing = true;
        const requestGeneration = generation;
        const status = document.getElementById('streakStatus'), button = document.getElementById('streakRefresh');
        status.textContent = 'Conferindo sua sequência…'; button.disabled = true;
        try {
            const context = await bounded(Health365Auth.requireProfile());
            if (!context) return;
            const owner = context.user?.id;
            const date = Health365Date.profileDate(context.profile);
            const current = await bounded(streakSync(undefined, { notify:false, profile:context.profile }));
            const user = await bounded(Health365Auth.currentUser());
            if (!owner || user?.id !== owner || generation !== requestGeneration || date !== Health365Date.profileDate(context.profile)) return;
            ownerShown = owner; profileShown = context.profile;
            restoreUncertain=false;
            renderCurrent(current);
            if (eligible(current)) pendingCelebration = { owner, date, count: current.currentStreak, generation };
            const loaded = await bounded(streakLoad({ profile:context.profile }));
            if (generation !== requestGeneration || (await bounded(Health365Auth.currentUser()))?.id !== owner) return;
            if(current?.ruleVersion===2)renderDays(loaded?.days);
            status.textContent = current?.ruleVersion===2 ? 'Sequência conferida com seus registros.' : 'Atualização do servidor pendente. Nenhum dia foi confirmado por esta tela.';
            await updatePushStatus();
            void tryCelebrate();
        } catch (error) {
            if (generation !== requestGeneration) return;
            await updatePushStatus();
            if (!String(error.message).toLowerCase().includes('not authenticated')) {
                clearPresentation('Não foi possível confirmar sua sequência.');
                status.textContent = 'Confira sua conexão e toque em Atualizar sequência. Seus registros não foram apagados.';
            }
        } finally { refreshing = false; button.disabled = false; if (refreshAgain) { refreshAgain = false; void refresh(); } }
    }

    document.addEventListener('DOMContentLoaded', () => {
        buildWidget();
        refresh();
        window.supabaseClient?.auth?.onAuthStateChange?.((event, session) => {
            if (event !== 'SIGNED_OUT' && event !== 'SIGNED_IN') return;
            if (event === 'SIGNED_IN' && session?.user?.id === ownerShown) return;
            generation++; pendingCelebration = null;
            if (panel?.open) panel.close();
            if (celebration?.open) celebration.close();
            ownerShown = null;
            clearPresentation('Entre na sua conta para consultar sua sequência.');
            // Não executar chamadas Auth dentro do callback de autenticação.
            if (event === 'SIGNED_IN') setTimeout(() => { if (refreshing) refreshAgain = true; else void refresh(); }, 0);
        });
        document.addEventListener('close', () => setTimeout(tryCelebrate, 0), true);
        document.addEventListener('focusout', () => setTimeout(tryCelebrate, 0));
        document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'hidden') requestRefresh(); else closeThaw(); });
        window.addEventListener('health365:appearance',()=>{if(reducedThawMotion())reduceThaw();});
        if (window.MutationObserver) new MutationObserver(() => void tryCelebrate()).observe(document.body, {attributes:true,subtree:true,attributeFilter:['open']});
    });
    window.addEventListener('pagehide', () => { generation++; pendingCelebration = null; closeThaw(); });
    window.addEventListener('pageshow', event => {
        if (!event.persisted) return;
        clearPresentation('Conferindo sua sequência…');
        if (refreshing) refreshAgain = true; else void refresh();
    });
    // Confirmar o proprietário e a data via servidor; não confiar em eventos antigos de outra conta.
    window.addEventListener('health365:streak-updated', requestRefresh);
    window.addEventListener('online', requestRefresh);
})();
