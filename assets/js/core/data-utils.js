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

    function optionalBounded(value, min, max, label, step = 1) {
        if (value === null || value === undefined || String(value).trim() === '') return null;
        return bounded(value, min, max, label, step);
    }

    function boundedOrDefault(value, min, max, label, fallback, step = 1) {
        if (value === null || value === undefined || String(value).trim() === '') return fallback;
        return bounded(value, min, max, label, step);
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
    function profileDate(profile, now=new Date()) {
        return new Intl.DateTimeFormat('en-CA',{timeZone:profile?.timezone||'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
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

    const kcalFormat = value => value === null || value === undefined ? 'Sem registro' : `${new Intl.NumberFormat('pt-BR', {maximumFractionDigits:1}).format(value)} kcal`;
    function mealOrigin(origin) {
        return origin === 'manual' ? 'Manual · informado por você' : origin === 'catalogo_usda_v1'
            ? 'Prisma · estimativa USDA confirmada por você' : 'Origem não confirmada';
    }
    function nutritionCaption(row) {
        if (!row || row.calorias === null || row.calorias === undefined) return 'Sem registro calórico confirmado. Registros antigos não foram convertidos.';
        return `Manual: ${row.manuais || 0} · Prisma (estimativa): ${row.estimadas || 0}. Sem meta calórica.`;
    }
    function mergeNutrition(rows, food) {
        const map = new Map(rows.map(row => [row.data, {...metrics(row), calorias:null, metric_registrada:true}]));
        for (const item of food) map.set(item.data, {...(map.get(item.data) || {data:item.data,metric_registrada:false}),...item});
        return [...map.values()].sort((a,b)=>a.data.localeCompare(b.data));
    }
    // Somente leitura. A tabela de refeições e a view precisam concordar antes
    // de os painéis exibirem o total. Nunca copiar kcal para metricas_diarias.
    async function nutrition(client, owner, from, to, {signal} = {}) {
        parseDate(from);parseDate(to);
        if (!owner || from>to || (parseDate(to)-parseDate(from))/86400000>366) throw new Error('Período alimentar inválido.');
        const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),15000);
        const abort=()=>controller.abort();signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();
        async function session() {
            if(controller.signal.aborted)throw new Error('Consulta de alimentação cancelada.');
            const {data,error}=await new Promise((resolve,reject)=>{
                const stop=()=>reject(new DOMException('Consulta cancelada','AbortError'));
                controller.signal.addEventListener('abort',stop,{once:true});
                if(controller.signal.aborted){stop();return;}
                Promise.resolve().then(()=>client.auth.getUser()).then(resolve,reject).finally(()=>controller.signal.removeEventListener('abort',stop));
            });
            if(error || data?.user?.id!==owner)throw new Error('A conta mudou. Consulte novamente.');
        }
        async function read(table,columns) {
            const rows=[],seen=new Set();
            for(let offset=0;;offset+=200){
                const result=await client.from(table).select(columns).eq('user_id',owner).gte('data',from).lte('data',to)
                    .order('data').order(table==='refeicoes_calorias'?'id':'user_id').range(offset,offset+199).abortSignal(controller.signal);
                if(result.error || !Array.isArray(result.data))throw new Error('Alimentação indisponível. Atualize os registros; nenhum total foi estimado.');
                for(const row of result.data){const key=table==='refeicoes_calorias'?row.id:row.data;if(seen.has(key))throw new Error('Lista alimentar duplicada. Atualize os registros.');seen.add(key);rows.push(row);}
                if(result.data.length<200)return rows;
            }
        }
        try {
            await session();
            const meals=await read('refeicoes_calorias','id,user_id,data,calorias,origem,removida');
            const days=await read('calorias_diarias','user_id,data,calorias,refeicoes_confirmadas');
            const totals=new Map(),ids=new Set(),dates=new Set();
            const valid=row=>row.user_id===owner && typeof row.data==='string' && row.data>=from && row.data<=to && localDate(row.data)===row.data;
            for(const meal of meals){
                if(!valid(meal)||typeof meal.id!=='string'||ids.has(meal.id)||typeof meal.removida!=='boolean'||!['manual','catalogo_usda_v1'].includes(meal.origem)||meal.calorias===null||meal.calorias===''||typeof meal.calorias==='boolean'||!Number.isFinite(Number(meal.calorias))||Number(meal.calorias)<0||Number(meal.calorias)>100000||Math.abs(Number(meal.calorias)*10-Math.round(Number(meal.calorias)*10))>1e-8)throw new Error('Lista de refeições não confirmada. Atualize os registros.');
                ids.add(meal.id);if(meal.removida)continue;
                const row=totals.get(meal.data)||{user_id:owner,data:meal.data,calorias:0,refeicoes_confirmadas:0,manuais:0,estimadas:0};
                row.calorias+=Math.round(Number(meal.calorias)*10);row.refeicoes_confirmadas++;row[meal.origem==='manual'?'manuais':'estimadas']++;totals.set(meal.data,row);
            }
            for(const row of totals.values())row.calorias/=10;
            for(const row of days){
                const value=totals.get(row.data);
                if(!valid(row)||dates.has(row.data)||!value||Number(row.calorias)!==value.calorias||Number(row.refeicoes_confirmadas)!==value.refeicoes_confirmadas)throw new Error('O total alimentar mudou durante a consulta. Atualize os registros.');
                dates.add(row.data);
            }
            if(dates.size!==totals.size)throw new Error('Total alimentar não confirmado. Atualize os registros.');
            await session();return [...totals.values()].sort((a,b)=>a.data.localeCompare(b.data));
        } finally {clearTimeout(timer);signal?.removeEventListener('abort',abort);}
    }

    // Médias por dia registrado, incluindo zeros; não inventar valores para dias ausentes.
    function summary(rows) {
        const metricRows=rows.filter(row=>row.metric_registrada!==false);
        const foodRows=rows.filter(row=>row.calorias!==null && row.calorias!==undefined && Number.isFinite(Number(row.calorias)));
        const foodTotal=foodRows.reduce((sum,row)=>sum+Math.round(Number(row.calorias)*10),0)/10;
        const totals = metricRows.map(metrics).reduce((acc, row) => ({
            sleep: acc.sleep + row.horas_sono,
            exercise: acc.exercise + row.atividade_fisica_minutos, water: acc.water + row.agua_ml
        }), { sleep: 0, exercise: 0, water: 0 });
        const count = metricRows.length || 1;
        return { sleep: totals.sleep / count, food: foodRows.length?foodTotal/foodRows.length:null,foodTotal,foodDays:foodRows.length,
            manualMeals:foodRows.reduce((n,r)=>n+(r.manuais||0),0),estimatedMeals:foodRows.reduce((n,r)=>n+(r.estimadas||0),0),exercise: totals.exercise / count,
            water: totals.water / count, waterTotal: totals.water };
    }

    function consistent(row, profile) {
        const value = metrics(row);
        return value.horas_sono >= number(profile?.meta_sono, 8) &&
            value.atividade_fisica_minutos >= number(profile?.meta_exercicio_minutos, 30) &&
            value.agua_ml >= number(profile?.meta_agua_ml, waterGoalByWeight(profile?.peso));
    }

    // Somente sono, exercício e água. Calorias não representam qualidade/meta.
    function dayScore(row, profile) {
        const value = metrics(row);
        return (Math.min(1, value.horas_sono / Math.max(1, number(profile?.meta_sono, 8))) +
            Math.min(1, value.atividade_fisica_minutos / Math.max(1, number(profile?.meta_exercicio_minutos, 30))) +
            Math.min(1, value.agua_ml / Math.max(1, number(profile?.meta_agua_ml, waterGoalByWeight(profile?.peso))))) / 3 * 100;
    }

    // Sugestão de produto, não prescrição: 35 mL por kg, arredondada para mL inteiro.
    function waterGoalByWeight(weight) {
        const parsed = number(weight, 70);
        return Math.round(Math.max(30, Math.min(300, parsed)) * 35);
    }

    function metricPayload(type, value, quality, total) {
        switch (type) {
            case 'sono': return { horas_sono: bounded(value, 0, 24, 'Sono', 0.1), qualidade_sono: bounded(quality, 0, 5, 'Qualidade') };
            case 'alimentacao': throw new Error('Alimentação é registrada em calorias na página Alimentação.');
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
        const height = optionalBounded(values.altura, 100, 250, 'Altura');
        const weight = optionalBounded(values.peso, 30, 300, 'Peso', 0.1);
        const waterGoal = values.meta_agua_ml === '' || values.meta_agua_ml === null || values.meta_agua_ml === undefined
            ? 2450
            : bounded(values.meta_agua_ml, 500, 15000, 'Meta de água');
        return {
            nome: text('nome', 120, true), data_nascimento: birthday, genero: values.genero,
            altura: height, peso: weight,
            meta_sono: boundedOrDefault(values.meta_sono, 4, 12, 'Meta de sono', 8, 0.1),
            meta_exercicio_minutos: boundedOrDefault(values.meta_exercicio_minutos, 1, 600, 'Meta de exercício', 30),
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

    function avatarPath(reference,owner,projectUrl=window.HEALTH365_CONFIG?.supabaseUrl) {
        if(!reference || !owner || !projectUrl)return null;
        try {
            const url=new URL(reference),project=new URL(projectUrl);
            if(url.origin!==project.origin || url.search || url.hash || url.username || url.password)return null;
            const prefix='/storage/v1/object/public/avatars/';
            if(!url.pathname.startsWith(prefix))return null;
            const path=url.pathname.slice(prefix.length);
            if(!new RegExp(`^${owner.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}/[0-9a-f-]{36}\\.(jpg|jpeg|png|webp)$`,'i').test(path))return null;
            return path;
        }catch{return null;}
    }
    const avatarJobs=new WeakMap(),avatarImages=new Set();
    async function showAvatar(image,reference,owner) {
        if(!image)return false;
        const job={};avatarJobs.set(image,job);avatarImages.add(image);
        image.src='../assets/icons/avatar.svg';
        const initialSource=image.src;
        image.onerror=()=>{image.onerror=null;image.src='../assets/icons/avatar.svg';};
        const path=avatarPath(reference,owner);if(!path)return false;
        try {
            const before=await supabaseClient.auth.getUser();
            if(before.error || before.data?.user?.id!==owner)return false;
            const {data,error}=await supabaseClient.storage.from('avatars').createSignedUrl(path,300);
            const after=await supabaseClient.auth.getUser();
            if(error || !data?.signedUrl || after.error || after.data?.user?.id!==owner || avatarJobs.get(image)!==job || image.src!==initialSource)return false;
            const signed=new URL(data.signedUrl),project=new URL(window.HEALTH365_CONFIG.supabaseUrl);
            if(signed.origin!==project.origin || !signed.pathname.startsWith('/storage/v1/object/sign/avatars/'))return false;
            image.src=data.signedUrl;return true;
        }catch{return false;}
    }
    window.addEventListener('health365:account-cleared',()=>{for(const image of avatarImages){avatarJobs.delete(image);image.src='../assets/icons/avatar.svg';}avatarImages.clear();});

    window.Health365Date = Object.freeze({ parse: parseDate, localDate, range, age, profileDate });
    // O sinal entre guias contém só dono/data, nunca alimentos ou totais.
    const nutritionSignal='health365:nutrition-confirmed';
    window.addEventListener('health365:calories-saved',event=>{
        if(event.detail?.remote || typeof event.detail?.owner!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(event.detail?.date||''))return;
        try {localStorage.setItem(nutritionSignal,JSON.stringify({owner:event.detail.owner,date:event.detail.date,at:Date.now(),nonce:crypto.randomUUID()}));}catch{}
    });
    window.addEventListener('storage',event=>{
        if(event.key!==nutritionSignal || !event.newValue)return;
        try {const value=JSON.parse(event.newValue);if(typeof value.owner!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value.date)||!Number.isFinite(value.at)||Date.now()-value.at<0||Date.now()-value.at>120000)return;
            window.dispatchEvent(new CustomEvent('health365:calories-saved',{detail:{owner:value.owner,date:value.date,remote:true}}));
        }catch{}
    });
    window.Health365Data = Object.freeze({ number, bounded, metrics, foodPercent, summary, consistent, dayScore,
        waterGoalByWeight, metricPayload, profilePayload, validateAvatar, uploadAvatar,
        nutrition,mergeNutrition,kcalFormat,mealOrigin,nutritionCaption,avatarPath,showAvatar });
})();
