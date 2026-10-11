import { createClient } from 'npm:@supabase/supabase-js@2.112.4';
import webpush from 'npm:web-push@3.6.7';
import { isAuthorized, isDue, localParts, validEndpoint } from './reminder-utils.ts';

const env = (key: string) => Deno.env.get(key);
const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json' }
});

Deno.serve(async request => {
  if (request.method !== 'POST') return response({ error: 'method_not_allowed' }, 405);
  const supabaseUrl = env('SUPABASE_URL');
  const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY');
  const publicKey = env('VAPID_PUBLIC_KEY');
  const privateKey = env('VAPID_PRIVATE_KEY');
  const subject = env('VAPID_SUBJECT');
  const allowedHosts = (env('WEB_PUSH_ALLOWED_HOSTS') || '').split(',').map(host => host.trim().toLowerCase()).filter(Boolean);
  if (!supabaseUrl || !serviceKey || !publicKey || !privateKey || !subject || !allowedHosts.length) {
    return response({ error: 'push_not_configured' }, 503);
  }
  const bearer = request.headers.get('authorization')?.replace(/^Bearer\\s+/i, '');
  if (!isAuthorized(bearer, request.headers.get('x-cron-secret'), serviceKey, env('CRON_SECRET'))) {
    return response({ error: 'unauthorized' }, 401);
  }
  try {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
    const counts = { checked: 0, sent: 0, failed: 0, skipped: 0, expired: 0 };
    let afterId: string | null = null;
    while (true) {
      let query = admin.from('push_subscriptions').select('*').eq('enabled', true).order('id').limit(200);
      if (afterId) query = query.gt('id', afterId);
      const { data: rows, error } = await query;
      if (error) throw error;
      if (!rows?.length) break;
      afterId = rows[rows.length - 1].id;
      for (const subscription of rows) {
        counts.checked++;
        try {
          if (!validEndpoint(subscription.endpoint, allowedHosts)) throw new Error('untrusted_endpoint');
          const local = localParts(subscription.timezone);
          if (!isDue(local.time, subscription.reminder_time) || subscription.last_notified_date === local.date) {
            counts.skipped++; continue;
          }
          const { data: day, error: dayError } = await admin.from('streak_days').select('success,goals_met')
            .eq('user_id', subscription.user_id).eq('data', local.date).maybeSingle();
          if (dayError) throw dayError;
          if (day?.success) { counts.skipped++; continue; }

          // Reserva atômica: no máximo uma tentativa por data/inscrição entre jobs concorrentes.
          // Falha/crash após a reserva não é retentado automaticamente: evita duplicar push de entrega incerta.
          const { data: claimed, error: claimError } = await admin.from('push_subscriptions')
            .update({ last_notified_date: local.date }).eq('id', subscription.id).eq('enabled', true)
            .or('last_notified_date.is.null,last_notified_date.neq.' + local.date).select('id').maybeSingle();
          if (claimError) throw claimError;
          if (!claimed) { counts.skipped++; continue; }
          try {
            await webpush.sendNotification({
              endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth }
            }, JSON.stringify({
              title: 'Health365 · Lembrete diário',
              body: 'Registre suas metas de hoje e confira seu treino planejado. Se for dia de descanso, respeite sua programação.',
              url: './pages/dashboard.html', tag: 'health365-' + local.date
            }), { TTL: 21600, urgency: 'normal', timeout: 10000 });
            counts.sent++;
          } catch (error) {
            const code = Number((error as { statusCode?: number }).statusCode || 0);
            if (code === 404 || code === 410) {
              const { error: deleteError } = await admin.from('push_subscriptions').delete().eq('id', subscription.id);
              if (deleteError) throw deleteError;
              counts.expired++;
            } else counts.failed++;
          }
        } catch { counts.failed++; }
      }
    }
    return response(counts);
  } catch {
    return response({ error: 'reminder_processing_failed' }, 500);
  }
});
