import { LocalNotifications } from '@capacitor/local-notifications';
import { Capacitor } from '@capacitor/core';

window.Health365LocalNotifications = LocalNotifications;
// Somente IDs próprios; abrir o app não autoriza gravações ou alterações de metas.
if (Capacitor.isNativePlatform()) {
  LocalNotifications.addListener('localNotificationActionPerformed', ({ notification }) => {
    if (![36501,36502,36503,36504].includes(notification.id)) return;
    window.location.href = new URL(notification.id === 36503 ? 'sono.html' : 'dashboard.html', window.location.href).href;
  });
}
