import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const base = 'android/wear/src/main/';
const source = readFileSync(`${base}java/com/health365/wear/WatchActivity.java`, 'utf8');
const colors = readFileSync(`${base}res/values/colors.xml`, 'utf8');
const strings = readFileSync(`${base}res/values/strings.xml`, 'utf8');
const design = readFileSync('DESIGN.md', 'utf8');

test('real JVM verifies round viewport geometry and action-state invariants', () => {
  const bundled = 'C:/Program Files/Android/Android Studio/jbr';
  const home = process.env.JAVA_HOME || (existsSync(bundled) ? bundled : null);
  const executable = name => home ? join(home, 'bin', name + (process.platform === 'win32' ? '.exe' : '')) : name;
  const output = mkdtempSync(join(tmpdir(), 'health365-wear-layout-'));
  try {
    execFileSync(executable('javac'), ['-J-Xmx128m', '-encoding', 'UTF-8', '-d', output,
      `${base}java/com/health365/wear/WatchLayout.java`, 'tests/native/WatchLayoutCheck.java',
      `${base}java/com/health365/wear/WatchTiming.java`, 'tests/native/WatchTimingCheck.java',
      `${base}java/com/health365/wear/WatchHeartRate.java`, 'tests/native/WatchHeartRateCheck.java'], { timeout: 30000 });
    const result = execFileSync(executable('java'), ['-Xmx64m', '-cp', output, 'WatchLayoutCheck'],
      { encoding: 'utf8', timeout: 15000 });
    assert.match(result, /invariants passed/);
    const timing = execFileSync(executable('java'), ['-Xmx64m', '-cp', output, 'WatchTimingCheck'],
      { encoding: 'utf8', timeout: 15000 });
    assert.match(timing, /final duration and formatting passed/);
    const heart = execFileSync(executable('java'), ['-Xmx64m', '-cp', output, 'WatchHeartRateCheck'],
      {encoding:'utf8',timeout:15000});
    assert.match(heart,/quality, duplicate, stale, restore and summary invariants passed/);
  } finally {
    rmSync(output, { recursive: true, force: true });
  }
});

test('native palette mirrors existing Health365 tokens instead of a new theme', () => {
  const mapping = {background: 'darkBackground', surface: 'darkSurface', raised: 'darkRaised',
    text: 'darkText', muted: 'darkMuted', border: 'darkBorder', focus: 'darkFocus',
    accent: 'darkAccent', primary: 'primary'};
  for (const [resource, token] of Object.entries(mapping)) {
    const expected = design.match(new RegExp(`^  ${token}: "(#[0-9a-fA-F]{6})"`, 'm'))?.[1];
    const actual = colors.match(new RegExp(`<color name="health_${resource}">(#[0-9a-fA-F]{6})</color>`))?.[1];
    assert.ok(expected && actual, `Missing token ${token}`);
    assert.equal(actual.toLowerCase(), expected.toLowerCase());
  }
});

test('native scroll owner applies round insets and dp-sized touch controls', () => {
  assert.match(source, /setClipToPadding\(true\)/);
  assert.match(source, /isScreenRound\(\)/);
  assert.match(source, /WatchLayout\.roundInset\(width\)/);
  assert.match(source, /WatchLayout\.roundInset\(height\)/);
  assert.match(source, /setMinimumHeight\(dp\(48\)\)/);
  assert.match(source, /setAllCaps\(false\)/);
  assert.match(source, /onApplyWindowInsets\(WindowInsets insets\)/);
  assert.match(source, /params\.width = Math\.max\(1, width - left - right\)/);
  assert.match(source, /protected void onMeasure/);
  assert.match(source, /SCROLLBARS_INSIDE_OVERLAY/);
  assert.match(source, /view\.setHorizontallyScrolling\(false\)/);
  assert.match(source, /button\.setSingleLine\(false\)/);
  assert.match(source, /scroll\.requestFocus\(\)/);
  assert.match(source, /getDisplayMetrics\(\)\.density/);
  assert.doesNotMatch(source, /setPadding\(24,36,24,36\)/);
});

test('state-specific controls do not change authorization or simulation policy', () => {
  assert.match(source, /show\(accept, state\.canAccept\)/);
  assert.match(source, /show\(walk, state\.canStart\)/);
  assert.match(source, /show\(finish, state\.canFinish\)/);
  assert.match(source, /WatchLinkService\.simulated\(\)/);
  assert.match(source, /WatchLinkService\.accept\(this\)/);
  assert.match(source, /requestPermissions\(missing\.toArray/);
  assert.doesNotMatch(source, /\.edit\(\)|putBoolean|putString|remove\("active"\)/);
  assert.match(strings, /Simulação · sem metas reais/);
  assert.match(strings, /Entrega ao celular não confirma gravação na conta/);
});

test('guidance is expandable; long copy is not truncated or repeatedly announced', () => {
  assert.match(source, /explanation\.setVisibility\(expanded \? View\.VISIBLE : View\.GONE\)/);
  assert.doesNotMatch(source, /setMaxLines|setEllipsize|setSingleLine\(true\)/);
  assert.match(source, /stateTitle\.setAccessibilityHeading\(true\)/);
  assert.doesNotMatch(source, /status\.setAccessibilityLiveRegion/);
  assert.match(source, /if \(!view\.getText\(\)\.toString\(\)\.contentEquals\(value\)\)/);
});
