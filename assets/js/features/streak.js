(function () {
    const labels = {
        sono: 'Sono',
        exercicio: 'Exercício',
        agua: 'Hidratação'
    };

    window.streakSync = async function streakSync(date, { notify = true, profile } = {}) {
        profile ??= (await Health365Auth.requireProfile())?.profile;
        if (!profile) throw new Error('Entre na sua conta para consultar sua sequência.');
        const today = Health365Date.profileDate(profile);
        const dateKey = date == null ? today : Health365Date.localDate(date);
        if (dateKey > today) throw new Error('Não é possível sincronizar uma data futura.');
        const { data, error } = await supabaseClient.rpc('sync_my_streak', { p_date: dateKey });
        if (error) throw error;
        if (notify) window.dispatchEvent(new CustomEvent('health365:streak-updated', { detail: data }));
        return data;
    };

    window.streakLoad = async function streakLoad({ profile } = {}) {
        const user = await Health365Auth.currentUser();
        if (!user) return null;

        profile ??= (await Health365Auth.requireProfile())?.profile;
        if (!profile) throw new Error('Perfil indisponível.');
        const today = Health365Date.profileDate(profile);
        const from = Health365Date.parse(today);
        from.setDate(from.getDate() - 6);
        const [streakResult, daysResult] = await Promise.all([
            supabaseClient.from('streaks').select('*').eq('user_id', user.id).maybeSingle(),
            supabaseClient.from('streak_days').select('*')
                .eq('user_id', user.id)
                .gte('data', Health365Date.localDate(from))
                .lte('data', today)
                .order('data', { ascending: true })
        ]);
        if (streakResult.error) throw streakResult.error;
        if (daysResult.error) throw daysResult.error;
        return { streak: streakResult.data, days: daysResult.data || [] };
    };

    window.streakMessage = function streakMessage(data) {
        if(data && data.ruleVersion!==2)return 'A sequência precisa da atualização do servidor. Calorias não são uma meta.';
        if (!data) return 'Registre suas métricas para cuidar de você hoje.';
        if (data.success) return `Você cuidou de ${data.goalsMet} áreas hoje. Sequência de ${data.currentStreak} dia(s)!`;
        const remaining = Math.max(0, (HEALTH365_CONFIG.streakMinimumGoals ?? 2) - (data.goalsMet || 0));
        return remaining === 1
            ? 'Mais uma meta com bom progresso já mantém sua sequência. Você consegue!'
            : 'Cada pequeno registro conta. Escolha duas áreas possíveis para hoje.';
    };

    window.streakLabels = labels;
    // Optional, versioned extension: no local credits or invented restored days.
    const civil = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
        Number.isFinite(Date.parse(value+'T12:00:00Z')) && new Date(value+'T12:00:00Z').toISOString().slice(0,10) === value;
    function recoveryState(data) {
        const r=data?.recovery,count=data?.currentStreak,record=data?.longestStreak;
        if(data?.ruleVersion!==2||!Number.isSafeInteger(count)||count<0||!Number.isSafeInteger(record)||record<count||
            r?.version!==1||r.limit!==3||!Number.isInteger(r.used)||r.used<0||r.used>3||r.remaining!==3-r.used||
            !civil(r.today)||!civil(r.month)||r.month!==r.today.slice(0,7)+'-01'||!civil(r.renewsOn))return null;
        const yesterday=new Date(r.today+'T12:00:00Z');yesterday.setUTCDate(yesterday.getUTCDate()-1);
        if(r.eligibleDate!==null&&r.eligibleDate!==yesterday.toISOString().slice(0,10))return null;
        if(!Array.isArray(r.restoredDates)||r.restoredDates.length>7||new Set(r.restoredDates).size!==r.restoredDates.length||
            r.restoredDates.some(d=>!civil(d)||d>r.today||Date.parse(r.today)-Date.parse(d)>6*86400000))return null;
        const mascot=count>0?'active':record>0?'frozen':'ready';
        if(r.mascot!==mascot)return null;
        return {...r,restoredDates:[...r.restoredDates]};
    }
    async function restore({owner,date,month,operation}) {
        if(!owner||!civil(date)||!civil(month)||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(operation||''))throw new Error('Confira novamente a restauração.');
        const session=await supabaseClient.auth.getSession();
        if(session.error||session.data?.session?.user?.id!==owner||!session.data.session.access_token)throw new Error('A conta mudou. Reabra a sequência.');
        let query=supabaseClient.rpc('restore_my_streak',{p_operation:operation,p_date:date,p_month:month});
        if(typeof query.setHeader!=='function')throw new Error('Atualize o aplicativo antes de restaurar.');
        query=query.setHeader('Authorization',`Bearer ${session.data.session.access_token}`);
        const result=await query;
        if((await Health365Auth.currentUser())?.id!==owner)throw new Error('A conta mudou. Reabra a sequência.');
        if(result.error)throw new Error(result.error.code==='54000'?'As três restaurações gratuitas deste mês já foram utilizadas.':result.error.code==='42501'?'Entre na conta e confirme seu autenticador para continuar.':'Não foi possível confirmar. Atualize a sequência antes de tentar novamente.');
        if(result.data?.confirmed!==true||!recoveryState(result.data))throw new Error('Resposta não confirmada. Atualize a sequência antes de tentar novamente.');
        return result.data;
    }
    window.Health365StreakRecovery=Object.freeze({parse:recoveryState,restore});
})();
