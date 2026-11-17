import {Capacitor} from '@capacitor/core';
import {Filesystem,Directory} from '@capacitor/filesystem';
import {Share} from '@capacitor/share';
import {createNativeStoryShare} from './story-share.js';
const isNative=Capacitor.isNativePlatform();
const supported=Capacitor.getPlatform()==='android'&&Capacitor.isPluginAvailable('Filesystem')&&Capacitor.isPluginAvailable('Share');
function toBase64(blob){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(new Error('Imagem indisponível.'));reader.readAsDataURL(blob);});}
const native=createNativeStoryShare({filesystem:Filesystem,share:Share,directory:Directory.Cache,toBase64});
window.Health365StoryShare=Object.freeze({isNative,supported,async share(blob){if(!supported)throw new Error('Atualize o APK para compartilhar imagens.');return native.share(blob);}});
if(supported)void native.cleanup();
