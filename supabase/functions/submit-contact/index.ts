import {createContactHandler} from '../../../server/contact.mjs';
const keys=JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}');
Deno.serve(createContactHandler({url:Deno.env.get('SUPABASE_URL'),serviceKey:keys.default||Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),turnstileSecret:Deno.env.get('TURNSTILE_SECRET_KEY')}));
