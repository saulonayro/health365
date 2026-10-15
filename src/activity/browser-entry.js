import * as metrics from './metrics.js';
import { createLocationAdapter } from './location.js';
window.Health365ActivityMetrics=metrics;
window.Health365Location=createLocationAdapter({isNative:()=>window.Capacitor?.isNativePlatform?.()===true,
  native:()=>window.Health365NativeGPS,web:()=>navigator.geolocation});
