import test from 'node:test';
import assert from 'node:assert/strict';
import postcss from 'postcss';
import {read} from './harness.mjs';

const css=postcss.parse(read('assets/css/streak-thaw.css'));
const times=[0,12.5,25,37.5,50,62.5,75,87.5,100];
function angle(name,time){
 let result;
 css.walkAtRules('keyframes',key=>{if(key.params===name)key.walkRules(frame=>{
  if(frame.selector.split(',').some(p=>Number(p.trim().replace('%',''))===time))frame.walkDecls('transform',d=>{result=Number(/rotate\((-?[\d.]+)deg\)/.exec(d.value)?.[1]);});
 });});
 assert.ok(Number.isFinite(result),`${name}: pose ${time}% is present`);return result;
}
function pose(side,time){return ['stride','knee','ankle'].map(j=>angle(`thaw-${j}-${side}`,time));}
const rad=a=>a*Math.PI/180;
function ankle([hip,knee]){return {x:-44*Math.sin(rad(hip))-44*Math.sin(rad(hip+knee)),y:44*Math.cos(rad(hip))+44*Math.cos(rad(hip+knee))};}
const close=(a,b,msg)=>assert.ok(Math.abs(a-b)<.08,`${msg}: ${a} vs ${b}`);

test('gait has opposite, synchronized legs without negative delays or overlapping cycles',()=>{
 for(const t of times){const opposite=t<50?t+50:t-50;pose('back',t).forEach((v,i)=>close(v,pose('front',opposite)[i],`opposite joint ${i} at ${t}%`));}
 css.walkRules(rule=>{if(rule.selector.startsWith('.streak-thaw.is-running'))rule.walkDecls('animation-delay',d=>assert.ok(!d.value.includes('-'),'no limb stops early from a negative delay'));});
 for(const selector of ['.streak-thaw.is-running .thaw-runner','.streak-thaw.is-running .thaw-leg','.streak-thaw.is-running .thaw-shin','.streak-thaw.is-running .thaw-foot']){
  let animation;css.walkRules(rule=>{if(rule.selector===selector)rule.walkDecls('animation',d=>animation=d.value);});
  assert.match(animation||'',/\.62s\s+linear\s+5\s+both/,'shared cadence spans the existing 3100ms running phase');
 }
 assert.doesNotMatch(read('assets/css/streak-thaw.css'),/\binfinite\b/);
});
test('stance shoes counter-rotate flat while the recovering knee clears the ground',()=>{
 for(const [t,x,y] of [[0,20,84],[12.5,0,86]]){const p=pose('front',t),a=ankle(p);close(a.x,x,'support ankle x');close(a.y,y,'support ankle y');close(p.reduce((sum,v)=>sum+v,0),0,'shoe remains flat during support');}
 const support=ankle(pose('front',0)),recovery=ankle(pose('front',50));assert.ok(support.y-recovery.y>35,'swing foot lifts clearly instead of pedalling at ground height');
 assert.ok(ankle(pose('back',0)).y<support.y-35,'the other foot is recovering during support');
 assert.equal((read('assets/js/features/streak-widget.js').match(/class="thaw-foot"/g)||[]).length,1,'shared leg template includes an independent ankle for each shoe');
});
test('gait closes cleanly after five cycles and does not retime ice, jump or flame ignition',()=>{
 for(const side of ['front','back'])pose(side,0).forEach((v,i)=>close(v,pose(side,100)[i],`${side} loop seam ${i}`));
 const widget=read('assets/js/features/streak-widget.js');assert.match(widget,/\[950,'jumping'/);assert.match(widget,/\[1750,'running'/);assert.match(widget,/\[2650,'igniting'/);assert.match(widget,/\[4850,'restored'/);
 assert.equal(.62*5*1000,4850-1750);
});

test('arms hinge at shoulders and elbows, with cuffs attached rather than rotating a rigid loop',()=>{
 const widget=read('assets/js/features/streak-widget.js');
 assert.equal((widget.match(/class="thaw-forearm"/g)||[]).length,1,'shared arm template has an elbow joint');
 assert.match(widget,/translate\(0 34\)/,'elbow is anchored at the end of the upper arm');
 assert.match(widget,/translate\(0 43\) rotate\(180\) scale\(\.8\)/,'glove cuff meets the forearm, with fingers facing away from the wrist');
 for(const t of times){
  const front=angle('thaw-arm-front',t),back=angle('thaw-arm-back',t);
  close(front,back,`right shoulder follows mirrored anatomy rather than counter-rotating at ${t}%`);
  assert.ok(Math.abs(front)<=22,'shoulder swing stays restrained');
  const bend=angle('thaw-elbow-front',t);
  assert.ok(bend<=-95&&bend>=-115,'elbow bends toward the torso rather than away from it');
  close(bend,angle('thaw-elbow-back',t),'right arm shares the same local elbow pose inside its mirrored coordinate system');
 }
 close(angle('thaw-elbow-front',0),angle('thaw-elbow-front',100),'elbow loop closes');
 const wristX=(side,t)=>-34*Math.sin(rad(angle(`thaw-arm-${side}`,t)))-43*Math.sin(rad(angle(`thaw-arm-${side}`,t)+angle(`thaw-elbow-${side}`,t)));
 for(const t of times)close(wristX('back',t),wristX('front',t),'mirrored right glove moves inward/outward with the left glove');
 assert.ok(wristX('front',0)>0,'left glove bends toward the center of the body');
});

test('restoration uses sequence wording and flame layers flow independently without endless motion',()=>{
 const widget=read('assets/js/features/streak-widget.js');
 assert.match(widget,/Sua sequência está ativa\. Siga no seu ritmo\./);
 assert.doesNotMatch(widget,/Sua chama|Chama laranja/);
 for(const layer of ['outer','inner']){
  assert.match(widget,new RegExp(`class="thaw-flame--${layer}"`));
  let animation;
  css.walkRules(rule=>{if(rule.selector===`.streak-thaw.has-flames .thaw-flame--${layer}`)rule.walkDecls('animation',d=>animation=d.value);});
  assert.match(animation||'',new RegExp(`thaw-${layer}-flow`),'each color layer has its own flowing contour');
  assert.ok(!animation.includes('infinite'));
 }
});
