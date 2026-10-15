(function () {
    const labels = {
        sono: 'Sono',
        exercicio: 'Exercício',
        agua: 'Hidratação'
    };

    window.streakSync = async function streakSync(date = new Date()) {
        const dateKey = Health365Date.localDate(date);
        if (dateKey > Health365Date.localDate()) throw new Error('Não é possível sincronizar uma data futura.');
        const { data, error } = await supabaseClient.rpc('sync_my_streak', { p_date: dateKey });
        if (error) throw error;
        window.dispatchEvent(new CustomEvent('health365:streak-updated', { detail: data }));
        return data;
    };

    window.streakLoad = async function streakLoad() {
        const user = await Health365Auth.currentUser();
        if (!user) return null;

        const from = new Date();
        from.setDate(from.getDate() - 6);
        const [streakResult, daysResult] = await Promise.all([
            supabaseClient.from('streaks').select('*').eq('user_id', user.id).maybeSingle(),
            supabaseClient.from('streak_days').select('*')
                .eq('user_id', user.id)
                .gte('data', Health365Date.localDate(from))
                .lte('data', Health365Date.localDate())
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
})();
