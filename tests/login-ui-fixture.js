// Exclusivo do servidor isolado de UI. Nunca integra o pacote público.
(() => {
  const scenario=new URLSearchParams(location.search).get('scenario');
  if(scenario?.startsWith('login-google')){
    window.Health365Preferences?.set({theme:scenario.includes('dark')?'dark':'light',textScale:scenario.includes('large')?2:1,reduceMotion:true});
    let verified;
    window.HEALTH365_CONFIG={...window.HEALTH365_CONFIG,googleClientId:'fixture-google-not-a-real-client'};
    window.Capacitor={isNativePlatform:()=>true};
    window.Health365Captcha=Object.freeze({enabled:true,hasToken:true,onVerified:fn=>{verified=fn;fn('fixture-not-a-real-captcha');return()=>{};},
      mount:async id=>{const host=document.getElementById(id);host.hidden=false;host.textContent='Segurança conferida · simulação local.';return true;},
      token:async()=> 'fixture-not-a-real-captcha',reset:async()=>{verified?.('');}});
    window.Health365NativeGoogle={initialize:async()=>{},login:async()=>{throw Object.assign(new Error('Cancelamento de teste'),{code:'USER_CANCELLED'});}};
    return;
  }
  if(!['login-limited','login-captcha-missing','login-captcha-failed','login-success'].includes(scenario))return;
  let calls=0;
  const label=document.createElement('p');label.id='loginFixtureCalls';label.setAttribute('role','status');
  label.textContent='Chamadas fictícias: 0. Nenhuma conexão ao Auth real.';
  document.querySelector('.login-container').append(label);
  window.Health365Captcha=Object.freeze({
    enabled:true,hasToken:false,onVerified:()=>()=>{},
    mount:async(id)=>{const host=document.getElementById(id);host.hidden=false;host.textContent='Verificação simulada — somente teste local.';return true;},
    token:async()=>scenario==='login-captcha-missing'?null:'fixture-not-a-real-captcha',
    reset:async()=>{}
  });
  const originalFixtureLogin=window.supabaseClient.auth.signInWithPassword.bind(window.supabaseClient.auth);
  window.supabaseClient.auth.signInWithPassword=async()=>{
    label.textContent=`Chamadas fictícias: ${++calls}. Nenhuma conexão ao Auth real.`;
    if(scenario==='login-limited')return{data:null,error:{status:429,code:'over_request_rate_limit'}};
    if(scenario==='login-captcha-failed')return{data:null,error:{status:400,code:'captcha_failed'}};
    return originalFixtureLogin();
  };
})();
