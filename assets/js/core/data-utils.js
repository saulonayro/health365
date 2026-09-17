(function () {
    'use strict';

    function number(value, fallback = 0) {
        if (value === null || value === undefined || value === '') return fallback;
        const parsed = Number(value);
        return Number.isFinite(parsed) ? parsed : fallback;
    }

    function bounded(value, min, max, label, step = 1) {
        if (value === '' || value === null || value === undefined) throw new Error(`${label}: informe um valor.`);
        const parsed = Number(value);
        if (!Number.isFinite(parsed) || parsed < min || parsed > max ||
            Math.abs(parsed / step - Math.round(parsed / step)) > 0.000001) {
            throw new Error(`${label}: use um valor entre ${min} e ${max}, em passos de ${step}.`);
        }
        return parsed;
    }

    function parseDate(value) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('Data inválida.');
        const [year, month, day] = value.split('-').map(Number);
        const result = new Date(year, month - 1, day, 12);
        if (result.getFullYear() !== year || result.getMonth() !== month - 1 || result.getDate() !== day) {
            throw new Error('Data inválida.');
        }
        return result;
    }

    function localDate(value = new Date()) {
        const date = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? parseDate(value) : new Date(value);
        if (Number.isNaN(date.getTime())) throw new Error('Data inválida.');
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    }

    function range(days, end = new Date()) {
        bounded(days, 1, 366, 'Período');
        const to = localDate(end);
        const start = parseDate(to);
        start.setDate(start.getDate() - (days - 1));
        return { from: localDate(start), to };
    }

    function age(birthday, today = new Date()) {
        const birth = parseDate(birthday);
        let years = today.getFullYear() - birth.getFullYear();
        if (today.getMonth() < birth.getMonth() || (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate())) years--;
        return years;
    }

    function metrics(row = {}) {
        const result = { ...row };
        const limits = { horas_sono: 24, qualidade_sono: 5, refeicoes_saudaveis: 20,
            refeicoes_total: 20, atividade_fisica_minutos: 1440, agua_ml: 15000 };
        for (const [key, max] of Object.entries(limits)) result[key] = Math.max(0, Math.min(max, number(row?.[key])));
        result.qualidade_sono = Math.floor(result.qualidade_sono);
        result.refeicoes_saudaveis = Math.min(result.refeicoes_saudaveis, result.refeicoes_total);
        return result;
    }

    function foodPercent(row) {
        const value = metrics(row);
        return value.refeicoes_total > 0 ? value.refeicoes_saudaveis / value.refeicoes_total * 100 : 0;
    }

    // Médias por dia registrado, incluindo zeros; não inventar valores para dias ausentes.
    function summary(rows) {
        const totals = rows.map(metrics).reduce((acc, row) => ({
            sleep: acc.sleep + row.horas_sono, food: acc.food + foodPercent(row),
            exercise: acc.exercise + row.atividade_fisica_minutos, water: acc.water + row.agua_ml
        }), { sleep: 0, food: 0, exercise: 0, water: 0 });
        const count = rows.length || 1;
        return { sleep: totals.sleep / count, food: totals.food / count, exercise: totals.exercise / count,
            water: totals.water / count, waterTotal: totals.water };
    }

    function consistent(row, profile) {
        const value = metrics(row);
        return value.horas_sono >= number(profile?.meta_sono, 8) &&
            foodPercent(value) >= number(profile?.meta_alimentacao, 90) &&
            value.atividade_fisica_minutos >= number(profile?.meta_exercicio_minutos, 30) &&
            value.agua_ml >= number(profile?.meta_agua_ml, waterGoalByWeight(profile?.peso));
    }

    // Indicador das quatro metas diárias; não é o streak nem uma avaliação clínica.
    function dayScore(row, profile) {
        const value = metrics(row);
        return (Math.min(1, value.horas_sono / Math.max(1, number(profile?.meta_sono, 8))) +
            Math.min(1, foodPercent(value) / Math.max(1, number(profile?.meta_alimentacao, 90))) +
            Math.min(1, value.atividade_fisica_minutos / Math.max(1, number(profile?.meta_exercicio_minutos, 30))) +
            Math.min(1, value.agua_ml / Math.max(1, number(profile?.meta_agua_ml, waterGoalByWeight(profile?.peso))))) / 4 * 100;
    }

    // Sugestão de produto, não prescrição: 35 mL por kg, arredondada para mL inteiro.
    function waterGoalByWeight(weight) {
        const parsed = number(weight, 70);
        return Math.round(Math.max(30, Math.min(300, parsed)) * 35);
    }

    function metricPayload(type, value, quality, total) {
        switch (type) {
            case 'sono': return { horas_sono: bounded(value, 0, 24, 'Sono', 0.1), qualidade_sono: bounded(quality, 0, 5, 'Qualidade') };
            case 'alimentacao': {
                const healthy = bounded(value, 0, 20, 'Refeições saudáveis');
                const meals = bounded(total, 0, 20, 'Total de refeições');
                if (healthy > meals) throw new Error('Refeições saudáveis não podem superar o total.');
                return { refeicoes_saudaveis: healthy, refeicoes_total: meals };
            }
            case 'exercicio': return { atividade_fisica_minutos: bounded(value, 0, 1440, 'Exercício') };
            case 'agua': return { agua_ml: bounded(value, 0, 15000, 'Água') };
            default: throw new Error('Métrica desconhecida.');
        }
    }

    function profilePayload(values) {
        const text = (key, max, required = false) => {
            const value = String(values[key] ?? '').trim();
            if ((required && value.length < 2) || value.length > max) throw new Error(`${key}: tamanho inválido.`);
            return value || null;
        };
        const birthday = localDate(parseDate(values.data_nascimento));
        if (birthday > localDate()) throw new Error('Nascimento não pode estar no futuro.');
        if (!['masculino', 'feminino', 'outro', 'prefiro_nao_dizer'].includes(values.genero)) throw new Error('Gênero inválido.');
        const blood = values.tipo_sanguineo || null;
        if (blood && !['a_plus','a_minus','b_plus','b_minus','ab_plus','ab_minus','o_plus','o_minus'].includes(blood)) throw new Error('Tipo sanguíneo inválido.');
        const weight = bounded(values.peso, 30, 300, 'Peso', 0.1);
        const waterGoal = values.meta_agua_ml === '' || values.meta_agua_ml === null || values.meta_agua_ml === undefined
            ? waterGoalByWeight(weight)
            : bounded(values.meta_agua_ml, 500, 15000, 'Meta de água');
        return {
            nome: text('nome', 120, true), data_nascimento: birthday, genero: values.genero,
            altura: bounded(values.altura, 100, 250, 'Altura'), peso: weight,
            meta_sono: bounded(values.meta_sono, 4, 12, 'Meta de sono', 0.1),
            meta_alimentacao: bounded(values.meta_alimentacao, 1, 100, 'Meta de alimentação'),
            meta_exercicio_minutos: bounded(values.meta_exercicio_minutos, 1, 600, 'Meta de exercício'),
            meta_agua_ml: waterGoal,
            tipo_sanguineo: blood, cidade: text('cidade', 120), bio: text('bio', 1000), perfil_completo: true
        };
    }

    function validateAvatar(file) {
        const extensions = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
        if (!extensions[file?.type]) throw new Error('Use uma imagem JPG, PNG ou WebP.');
        if (!file.size || file.size > 5 * 1024 * 1024) throw new Error('A imagem deve ter entre 1 byte e 5 MB.');
        return extensions[file.type];
    }

    async function uploadAvatar(userId, file) {
        const extension = validateAvatar(file);
        // URL diferente a cada upload: evita imagem antiga no cache, inclusive após reabrir o app.
        const path = `${userId}/${crypto.randomUUID()}.${extension}`;
        const bucket = supabaseClient.storage.from('avatars');
        const { error } = await bucket.upload(path, file, { upsert: false, contentType: file.type, cacheControl: '3600' });
        if (error) throw error;
        const { data } = bucket.getPublicUrl(path);
        return { path, url: data.publicUrl };
    }

    window.Health365Date = Object.freeze({ parse: parseDate, localDate, range, age });
    window.Health365Data = Object.freeze({ number, bounded, metrics, foodPercent, summary, consistent, dayScore,
        waterGoalByWeight, metricPayload, profilePayload, validateAvatar, uploadAvatar });
})();
