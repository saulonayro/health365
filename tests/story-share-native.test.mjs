import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createNativeStoryShare,validateStoryPng} from '../src/mobile/story-share.js';
import {shareStory} from '../assets/js/features/achievement-story.js';
const id='12345678-1234-4234-8234-123456789abc';
function png(width=1080,height=1920){const bytes=new Uint8Array(33);bytes.set([137,80,78,71,13,10,26,10]);new DataView(bytes.buffer).setUint32(8,13);bytes.set([73,72,68,82],12);new DataView(bytes.buffer).setUint32(16,width);new DataView(bytes.buffer).setUint32(20,height);return new Blob([bytes],{type:'image/png'});}
function setup(overrides={}){const calls=[];const filesystem={writeFile:async options=>{calls.push(['write',options]);return {uri:`file:///data/user/0/com.health365.app/cache/${options.path}`};},readdir:async()=>({files:[]}),deleteFile:async options=>calls.push(['delete',options]),...overrides.filesystem};const share={canShare:async()=>({value:true}),share:async options=>{calls.push(['share',options]);return {activityType:'external-app'};},...overrides.share};return {calls,api:createNativeStoryShare({filesystem,share,directory:'CACHE',toBase64:async()=> 'synthetic-png-base64',randomUUID:()=>id,now:()=>2*86400000})};}
test('native share accepts only bounded 9:16 PNG header and never opens arbitrary files/URLs',async()=>{
 await validateStoryPng(png());
 for(const blob of [new Blob(['fake'],{type:'image/png'}),png(1,1),new Blob(['x'],{type:'text/plain'}),{type:'image/png',size:5242881}])await assert.rejects(()=>validateStoryPng(blob));
 const h=setup();await assert.rejects(()=>h.api.share(new Blob(['x'],{type:'image/png'})));assert.equal(h.calls.length,0);
 await h.api.share(png());assert.equal(h.calls[0][0],'write');assert.equal(h.calls[0][1].directory,'CACHE');assert.equal(h.calls[0][1].path,`health365-stories/story-${id}.png`);
 const options=h.calls.find(x=>x[0]==='share')[1];assert.equal(options.files.length,1);assert.ok(options.files[0].startsWith('file:///data/user/0/com.health365.app/cache/health365-stories/'));assert.ok(!('text'in options));assert.ok(!('url'in options));
 const bad=setup({filesystem:{writeFile:async()=>({uri:'file:///data/user/0/com.health365.app/files/private.txt'})}});await assert.rejects(()=>bad.api.share(png()));assert.ok(!bad.calls.some(c=>c[0]==='share'));
});
test('native sharing prevents duplicate dispatch, handles cancel and does not claim social publication',async()=>{
 let release;const h=setup({share:{share:()=>new Promise(r=>release=r)}});const pending=h.api.share(png());await new Promise(r=>setImmediate(r));await assert.rejects(()=>h.api.share(png()),/Conclua/);release({activityType:'example'});assert.deepEqual(await pending,{opened:true});
 const cancel=setup({share:{share:async()=>{throw new Error('Share canceled');}}});await assert.rejects(()=>cancel.api.share(png()),e=>e.name==='AbortError');
 let nativeCalled=false;const result=await shareStory(png(),{share:()=>assert.fail('must use Android bridge')},{isNative:true,supported:true,share:async()=>{nativeCalled=true;}});assert.ok(nativeCalled);assert.deepEqual(result,{supported:true,native:true});
});
test('native cache cleanup touches only generated old files in its own cache folder',async()=>{
 const h=setup({filesystem:{readdir:async()=>({files:[{name:`story-${id}.png`,type:'file',mtime:0},{name:'../../private.txt',type:'file',mtime:0},{name:'other.png',type:'file',mtime:0}]})}});await h.api.cleanup();assert.deepEqual(h.calls,[['delete',{path:`health365-stories/story-${id}.png`,directory:'CACHE'}]]);
});
test('Android provider is non-exported and restricted to the generated story cache, plugins are packaged',()=>{
 const manifest=readFileSync(new URL('../android/app/src/main/AndroidManifest.xml',import.meta.url),'utf8'),paths=readFileSync(new URL('../android/app/src/main/res/xml/file_paths.xml',import.meta.url),'utf8');
 assert.match(manifest,/android:exported="false"/);assert.match(paths,/path="health365-stories\/"/);assert.ok(!/<external-path|path="\."/.test(paths));
 const pkg=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'));assert.equal(pkg.dependencies['@capacitor/share'],'8.0.3');assert.equal(pkg.dependencies['@capacitor/filesystem'],'8.1.5');
});
