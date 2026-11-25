# Rastreamento Híbrido de Caminhada — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Registrar caminhadas externas pela rota GPS e caminhadas internas por passos com distância estimada, deixando fonte e precisão explícitas.

**Architecture:** O modo é escolhido antes da sessão e permanece fixo até seu encerramento. GPS segue como fonte de rota, pace e elevação; no modo interno, um serviço Android de saúde lê o sensor cumulativo de passos e estima distância pela passada editável de 0,70 m, sem localização. Um RPC próprio valida e salva conclusões por passos; registros antigos mantêm origem desconhecida/null.

**Tech Stack:** Java/Android foreground service + SensorManager, SQLite/Android Keystore local, JavaScript ES modules, Leaflet, Supabase PostgreSQL/RPC, Node test runner.

**Spec:** `docs/superpowers/specs/2026-11-19-hybrid-walking-tracking-design.md`

## Global Constraints

- Android-only indoor mode; no device sensor means no inferred steps or distance.
- Ask for `ACTIVITY_RECOGNITION` only when the user starts indoor step tracking; do not request location for that mode.
- Initial stride is editable `0.70 m/step`; show the distance as an estimate.
- Indoor steps must never create GPS points, a route, pace, or elevation.
- Do not relax the current 50 m GPS-accuracy filter or infer a route from step data.
- Keep existing GPS completion behavior and compatibility with already released APKs.
- SQL migration remains local; do not publish Supabase, Cloudflare, or APK without separate authorization.

## Review Focus

- **No step sensor / permission denied:** session must not start or fabricate metrics; covered by Android plugin/service tests in Task 2.
- **Cumulative sensor resets after reboot or pause:** count only positive within-session deltas and exclude paused steps; covered by Task 2.
- **Invalid stride, overflow, or zero steps:** estimate stays bounded and user-visible as unavailable/zero; covered by Task 1 and Task 3.
- **Forged step totals or cross-user RPC calls:** server rejects them without crediting minutes or changing another user's activity; covered by Task 3 SQL tests.
- **GPS regressions and stale route redraw:** GPS still follows accepted coordinates, filters inaccurate points, preserves gaps, and keeps route/map separate from indoor mode; covered by Task 4 UI/map tests.

---

### Task 1: Passos → distância estimada (regra pura)

**Files:**
- Create: `src/activity/step-distance.js`
- Create: `tests/activity-step-distance.test.mjs`

**Interfaces:**
- Produces `estimateStepDistance(steps: number, strideMeters: number): { steps: number, distanceMeters: number }` or throws for invalid inputs. Accept nonnegative integer steps up to 100,000 and stride from 0.30 through 1.50 m; round distance to two decimals.

- [ ] **Step 1: Write failing tests** for 100 steps × 0.70 m = 70 m; zero steps = zero m; reject fractional/negative/over-limit steps and stride outside the inclusive range.
- [ ] **Step 2: Run `node --test tests/activity-step-distance.test.mjs`** and confirm failures are the missing export/expected validation.
- [ ] **Step 3: Implement the pure function** in `src/activity/step-distance.js`, without Android or browser globals.
- [ ] **Step 4: Re-run the test file** and require all assertions to pass.

### Task 2: Sensor Android seguro e serviço visível

**Files:**
- Create: `android/app/src/main/java/com/health365/app/activity/StepCounterSession.java`
- Modify: `android/app/src/main/java/com/health365/app/activity/ActivitySessionStore.java`
- Modify: `android/app/src/main/java/com/health365/app/activity/ActivityTrackingPlugin.java`
- Modify: `android/app/src/main/java/com/health365/app/activity/ActivityTrackingService.java`
- Modify: `android/app/src/main/AndroidManifest.xml`
- Create: `android/app/src/test/java/com/health365/app/activity/StepCounterSessionTest.java`

**Interfaces:**
- `StepCounterSession.acceptTotalSteps(float cumulativeSensorValue): int` returns only new steps; first sample establishes baseline and a lower counter after reboot establishes a new baseline without subtracting.
- `ActivitySessionStore` persists mode, stride, step delta, baseline and pause state in the private local journal; protect step state with Android Keystore AES-GCM and migrate SQLite v1 → v2 without dropping sessions or route points.
- `Health365ActivityTracking.prepare({mode})` requests notifications for both modes, location only for GPS, and activity recognition only for indoor steps. `start({... mode, strideMeters })` passes the selected mode to the service.
- Service uses foreground type `location` for GPS and `health` for steps; unregister the relevant sensor/provider on pause, end, cancel, and destruction.

- [ ] **Step 1: Write failing JVM tests** for first-sample baseline, increasing counter delta, reset/reboot baseline, and ignoring samples while paused.
- [ ] **Step 2: Run `.\gradlew.bat --no-daemon --console=plain testDebugUnitTest`** and confirm the new helper tests fail before implementation.
- [ ] **Step 3: Implement the pure counter state machine** in `StepCounterSession.java` and persist mode/step state with a versioned SQLite upgrade that preserves existing encrypted points.
- [ ] **Step 4: Implement mode-scoped permissions and service behavior**; declare `ACTIVITY_RECOGNITION`, `FOREGROUND_SERVICE_HEALTH`, and both manifest service types; check the `TYPE_STEP_COUNTER` sensor before creating the session.
- [ ] **Step 5: Run JVM tests and Android manifest/build checks**; no permission denial or missing sensor may create a session or fallback to GPS silently.

### Task 3: RPC e persistência server-side

**Files:**
- Create: `supabase/migrations/20261119000100_activity_step_tracking.sql`
- Modify: `tests/sql/database.mjs`

**Interfaces:**
- Add nullable `metodo_distancia` (`gps`, `passos_estimados`) and nullable `passos_contados` to `public.atividades`; leave old rows null, do not backfill/reclassify them.
- Add authenticated `public.finish_activity_steps(...)` + `health365_private.finish_activity_steps(...)`; lock the owner's in-progress row, validate duration/date/session exactly as GPS completion, validate 0–100,000 integer steps and stride 0.30–1.50 m, compute distance server-side, and atomically credit active minutes.
- Existing `finish_activity_active(...)` keeps its signature and marks new GPS-completed records as `gps`. Revoke from `public`/`anon`; grant only authenticated users; retain row ownership/RLS and fixed `search_path`.

- [ ] **Step 1: Add SQL regression cases to the existing disposable-database suite** for valid step completion, exact distance derivation, old row remains null, invalid range/stride, replay/idempotency, unauthenticated call, and another user's activity; apply the new migration after the existing activity migration in the fixture setup.
- [ ] **Step 2: Run `node tests/sql/database.mjs`** and confirm the new assertions fail against the absent migration/function.
- [ ] **Step 3: Implement the local migration and RPCs** while preserving the five-argument GPS RPC and its current security checks.
- [ ] **Step 4: Re-run `node tests/sql/database.mjs`** against its disposable loopback PostgreSQL cluster; do not apply to the active Supabase project.

### Task 4: Interface de atividade, feedback GPS e mapa Health365

**Files:**
- Modify: `pages/atividade.html`
- Modify: `assets/js/pages/atividade.js`
- Modify: `src/activity/map.js`
- Modify: `assets/css/atividade.css`
- Modify: `tests/activity-ui.test.mjs`
- Modify: `tests/activity-map.test.mjs`

**Interfaces:**
- Add mode selector (`GPS externo` / `Passos internos`) on Android, initial editable stride `0.70 m`, live step count, explicit estimated distance label, and no route/pace/elevation display in indoor mode.
- Keep browser users on GPS mode and preserve current route recovery.
- Call `finish_activity_steps` only for indoor sessions; keep `finish_activity_active` unchanged for GPS.
- GPS state copy distinguishes inaccurate fix (include received accuracy), discarded jump/jitter, waiting for fix, and accepted route. Indoor copy identifies sensor unavailable/permission denied.
- Replace the default blue Leaflet marker with a Health365 marker and brand the route line; keep OSM tiles, visible attribution, and no new tile provider/key.

- [ ] **Step 1: Add failing UI tests** for selecting indoor mode, requesting step permission only then, receiving steps without GPS calls, estimated distance label, and no route/pace/elevation in indoor mode.
- [ ] **Step 2: Add failing map tests** for branded marker options and existing GPS follow/filter behavior.
- [ ] **Step 3: Run `node --test tests/activity-ui.test.mjs tests/activity-map.test.mjs`** and confirm each new assertion fails for the missing behavior.
- [ ] **Step 4: Implement the selector/state and two completion paths** in `pages/atividade.html` and `assets/js/pages/atividade.js`; include accuracy-specific status copy without weakening GPS filtering.
- [ ] **Step 5: Implement the Health365 marker/route treatment** in `src/activity/map.js` and `assets/css/atividade.css`, preserving OSM attribution and dark/light theme contrast.
- [ ] **Step 6: Build generated assets with `node scripts/build-assets.mjs` and rerun both UI/map suites.**

### Task 5: Integração e APK de teste (sem publicação)

**Files:**
- Modify: `android/app/build.gradle` for a new test version only after the implementation is complete.
- Generated: `assets/js/features/activity-map.js`, Android Capacitor assets, debug APK.

**Interfaces:**
- APK packages the web UI and Android foreground service; APK is a debug test artifact, not a release-signed production package.

- [ ] **Step 1: Run activity, location, step, auth and SQL regression suites** using their existing project commands.
- [ ] **Step 2: Run `node scripts/build-mobile.mjs` and Capacitor sync** to package the new web assets.
- [ ] **Step 3: Run Android unit tests and `assembleDebug`**; inspect APK metadata for versionCode/versionName and confirm the artifact path.
- [ ] **Step 4: Report that device GPS/step-sensor validation is still required** if no authorized Android device is available; do not publish SQL, deploy Cloudflare, or claim production completion.

## Platform references

- Android requires `ACTIVITY_RECOGNITION` for step-counter sensors on API 29+ and recommends a foreground service while tracking: [step counter docs](https://developer.android.com/health-and-fitness/fitness/basic-app/read-step-count-data).
- Android 14+ requires the `health` foreground-service type/permission for long-running health tracking: [foreground-service type docs](https://developer.android.com/about/versions/14/changes/fgs-types-required).
