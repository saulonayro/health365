(function () {
    const isNativeApp = window.Capacitor?.isNativePlatform?.() === true;
    if (!isNativeApp && 'serviceWorker' in navigator && window.isSecureContext) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('../sw.js').catch((error) => {
                console.warn('Service worker não pôde ser registrado:', error);
            });
        });
    }
})();
