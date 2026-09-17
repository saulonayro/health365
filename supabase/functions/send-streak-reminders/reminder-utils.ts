export function isAuthorized(bearer: string | null | undefined, cron: string | null, serviceKey: string | undefined, cronKey: string | undefined) {
  return Boolean((serviceKey && bearer === serviceKey) || (cronKey && cron === cronKey));
}

export function localParts(timezone: string, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(now);
  const part = (type: string) => parts.find(item => item.type === type)?.value || '';
  return { date: `${part('year')}-${part('month')}-${part('day')}`, time: `${part('hour')}:${part('minute')}` };
}

export function isDue(now: string, reminder: string) {
  const minutes = (value: string) => {
    if (!/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(value)) return NaN;
    const [hours, mins] = value.split(':').map(Number);
    return hours * 60 + mins;
  };
  const delta = minutes(now) - minutes(reminder);
  return delta >= 0 && delta < 20;
}

// Lista explícita de hosts oficiais de push configurada pelo operador. Não aceitar endpoints arbitrários.
export function validEndpoint(endpoint: string, allowedHosts: string[]) {
  try {
    const url = new URL(endpoint);
    return url.protocol === 'https:' && !url.username && !url.password && !url.hash &&
      (!url.port || url.port === '443') && allowedHosts.includes(url.hostname) &&
      !/^(localhost|127\.|0\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[)/.test(url.hostname);
  } catch { return false; }
}
