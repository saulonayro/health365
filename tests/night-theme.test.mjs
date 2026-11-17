import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const css = readFileSync(new URL('../assets/css/preferences.css', import.meta.url), 'utf8');
const design = readFileSync(new URL('../DESIGN.md', import.meta.url), 'utf8');
const theme = css.slice(css.indexOf('html[data-theme=dark] {'), css.indexOf('/* !important'));
const token = name => theme.match(new RegExp(`--${name}: (#[a-f0-9]{6});`))[1];
function luminance(hex) {
  const channels = hex.slice(1).match(/../g).map(value => parseInt(value,16)/255)
    .map(value => value <= .04045 ? value/12.92 : ((value+.055)/1.055)**2.4);
  return channels[0]*.2126+channels[1]*.7152+channels[2]*.0722;
}
const contrast = (a,b) => { const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05); };
test('texto e métricas noturnos têm contraste AA em cada superfície de leitura',()=>{
  for(const background of ['ui-bg','ui-surface','ui-raised']) {
    for(const foreground of ['ui-text','ui-muted','ui-accent','night-sleep','night-food','night-exercise','night-water','night-quality','night-danger']) {
      assert.ok(contrast(token(foreground),token(background)) >= 4.5, `${foreground}/${background}`);
    }
  }
  assert.ok(contrast(token('ui-focus'),token('ui-surface')) >= 3);
});
test('DESIGN espelha exatamente os tokens canônicos noturnos',()=>{
  const mapping={darkBackground:'ui-bg',darkSurface:'ui-surface',darkRaised:'ui-raised',darkText:'ui-text',darkMuted:'ui-muted',darkBorder:'ui-border',darkFocus:'ui-focus',darkAccent:'ui-accent'};
  for(const [name,variable] of Object.entries(mapping)) assert.match(design,new RegExp(`${name}: "${token(variable)}"`));
});
test('logo aprovado é único e dispensa faixa nas superfícies internas neutras',()=>{
  const landing=readFileSync(new URL('../pages/landing.html',import.meta.url),'utf8');
  const styles=readFileSync(new URL('../assets/css/brand.css',import.meta.url),'utf8');
  assert.match(landing,/health-brand-image[^>]*health365-brand\.svg/);
  assert.doesNotMatch(landing,/landing-logo-(?:day|night)/);
  assert.match(styles,/health365-brand-ink\.svg/);assert.match(styles,/background:transparent/);
  const brand=readFileSync(new URL('../assets/icons/health365-brand.svg',import.meta.url),'utf8');
  assert.match(brand,/<title>Health365<\/title>/);assert.match(brand,/<path fill="#fff"/);assert.match(brand,/<path fill="#c9f2e5"/);
});
test('gráficos não mantêm uma paleta noturna literal independente',()=>{
  const source=readFileSync(new URL('../assets/js/core/preferences.js',import.meta.url),'utf8');
  assert.match(source,/getPropertyValue\('--ui-muted'\)/);assert.match(source,/getPropertyValue\('--ui-border'\)/);
  assert.ok(!source.includes('#e4f1f4'));assert.ok(!source.includes('#3b5967'));
});
