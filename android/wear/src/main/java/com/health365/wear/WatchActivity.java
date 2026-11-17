package com.health365.wear;

import android.Manifest;
import android.app.Activity;
import android.content.*;
import android.content.pm.PackageManager;
import android.content.res.ColorStateList;
import android.graphics.Typeface;
import android.graphics.drawable.*;
import android.os.*;
import android.text.*;
import android.text.style.ForegroundColorSpan;
import android.view.*;
import android.widget.*;
import java.util.*;
import org.json.*;

public final class WatchActivity extends Activity {
    private TextView stateTitle, hint, consent, status, pending, explanation, heartValue, heartHint;
    private Button accept, walk, run, finish, retry, help;
    private String requestedType, actionError;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable refresh = new Runnable() {
        public void run() { render(); handler.postDelayed(this, 1500); }
    };

    public void onCreate(Bundle saved) {
        super.onCreate(saved);
        ScrollView scroll = new WatchScrollView();
        scroll.setBackgroundColor(getColor(R.color.health_background));
        scroll.setClipToPadding(true);
        scroll.setVerticalFadingEdgeEnabled(false);
        scroll.setScrollbarFadingEnabled(false);
        scroll.setScrollBarStyle(View.SCROLLBARS_INSIDE_OVERLAY);
        scroll.setDescendantFocusability(ViewGroup.FOCUS_BEFORE_DESCENDANTS);
        scroll.setFocusableInTouchMode(true);
        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setGravity(Gravity.CENTER_HORIZONTAL);
        scroll.addView(content, new ScrollView.LayoutParams(-1, -2));
        setContentView(scroll);
        scroll.requestFocus();
        scroll.requestApplyInsets();

        TextView brand = text(content, 14, false);
        SpannableString wordmark = new SpannableString(getString(R.string.watch_brand));
        wordmark.setSpan(new ForegroundColorSpan(getColor(R.color.health_accent)),
                6, wordmark.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        brand.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        brand.setText(wordmark);
        TextView note = text(content, 10, true);
        note.setText(WatchLinkService.simulated()
                ? R.string.watch_simulation : R.string.watch_real_source);
        note.setPadding(dp(6), dp(4), dp(6), dp(4));
        note.setBackground(surface(R.color.health_raised, R.color.health_border));
        stateTitle = text(content, 16, false);
        stateTitle.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        stateTitle.setAccessibilityHeading(true);
        stateTitle.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        hint = text(content, 12, true);
        heartValue = text(content, 20, false);
        heartValue.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        heartHint = text(content, 11, true);
        consent = text(content, 12, false);
        consent.setText(R.string.watch_consent);
        accept = button(content, R.string.watch_accept, true, () -> {
            actionError = null;
            try { WatchLinkService.accept(this); }
            catch (Exception e) { actionError = getString(R.string.watch_accept_error); }
            render();
        });
        walk = button(content, R.string.watch_walk, true, () -> start("caminhada"));
        run = button(content, R.string.watch_run, false, () -> start("corrida"));
        finish = button(content, R.string.watch_finish, true, () -> {
            actionError = null;
            startForegroundService(new Intent(this, WatchRecorderService.class).setAction("stop"));
        });
        status = text(content, 12, false);
        pending = text(content, 11, true);
        retry = button(content, R.string.watch_retry, false, () -> {
            actionError = null;
            try { WatchLinkService.retry(this); }
            catch (Exception e) { actionError = getString(R.string.watch_retry_error); }
            render();
        });
        help = button(content, R.string.watch_help_open, false, () -> {
            boolean expanded = explanation.getVisibility() != View.VISIBLE;
            explanation.setVisibility(expanded ? View.VISIBLE : View.GONE);
            help.setText(expanded ? R.string.watch_help_close : R.string.watch_help_open);
        });
        explanation = text(content, 11, true);
        explanation.setText(R.string.watch_help);
        explanation.setVisibility(View.GONE);
        render();
    }

    private final class WatchScrollView extends ScrollView {
        private WindowInsets windowInsets;
        WatchScrollView() { super(WatchActivity.this); }
        @Override public WindowInsets onApplyWindowInsets(WindowInsets insets) {
            windowInsets = insets;
            requestLayout();
            return insets;
        }
        @Override protected void onMeasure(int widthSpec, int heightSpec) {
            applySafeInsets(this, windowInsets, View.MeasureSpec.getSize(widthSpec),
                    View.MeasureSpec.getSize(heightSpec));
            super.onMeasure(widthSpec, heightSpec);
        }
    }

    private void applySafeInsets(ScrollView scroll, WindowInsets insets, int width, int height) {
        if (width <= 0 || height <= 0) return;
        boolean round = getResources().getConfiguration().isScreenRound();
        int x = round ? WatchLayout.roundInset(width) : dp(12);
        int y = round ? WatchLayout.roundInset(height) : dp(12);
        int left = x, right = x, top = y, bottom = y;
        if (insets != null) {
            android.graphics.Insets system = insets.getInsets(
                    WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            left = Math.max(left, system.left);
            right = Math.max(right, system.right);
            top = Math.max(top, system.top);
            bottom = Math.max(bottom, system.bottom);
        }
        if (scroll.getPaddingLeft() != left || scroll.getPaddingTop() != top
                || scroll.getPaddingRight() != right || scroll.getPaddingBottom() != bottom)
            scroll.setPadding(left, top, right, bottom);
        View child = scroll.getChildAt(0);
        if (child != null && child.getLayoutParams().width != width - left - right) {
            ViewGroup.LayoutParams params = child.getLayoutParams();
            params.width = Math.max(1, width - left - right);
            child.setLayoutParams(params);
        }
    }

    private int dp(float value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private TextView text(LinearLayout parent, float size, boolean muted) {
        TextView view = new TextView(this);
        view.setTextSize(size); // sp: preserves the system font scale.
        view.setSingleLine(false);
        view.setHorizontallyScrolling(false);
        view.setTypeface(Typeface.create("sans-serif", Typeface.NORMAL));
        view.setTextColor(getColor(muted ? R.color.health_muted : R.color.health_text));
        view.setGravity(Gravity.CENTER);
        view.setIncludeFontPadding(false);
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2);
        params.setMargins(0, dp(5), 0, dp(5));
        parent.addView(view, params);
        return view;
    }

    private GradientDrawable surface(int fill, int border) {
        GradientDrawable background = new GradientDrawable();
        background.setColor(getColor(fill));
        background.setCornerRadius(dp(16));
        background.setStroke(dp(1), getColor(border));
        return background;
    }

    private Button button(LinearLayout parent, int label, boolean primary, Runnable work) {
        Button button = new Button(this);
        button.setText(label);
        button.setAllCaps(false);
        button.setSingleLine(false);
        button.setHorizontallyScrolling(false);
        button.setTextSize(12);
        button.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        button.setGravity(Gravity.CENTER);
        button.setMinHeight(dp(48));
        button.setMinimumHeight(dp(48));
        button.setPadding(dp(8), dp(10), dp(8), dp(10));
        button.setElevation(0);
        button.setTextColor(new ColorStateList(new int[][]{
            new int[]{-android.R.attr.state_enabled}, new int[]{}
        }, new int[]{getColor(R.color.health_muted),
                getColor(primary ? R.color.health_on_primary : R.color.health_text)}));
        StateListDrawable states = new StateListDrawable();
        states.addState(new int[]{-android.R.attr.state_enabled},
                surface(R.color.health_raised, R.color.health_border));
        states.addState(new int[]{android.R.attr.state_focused},
                surface(primary ? R.color.health_primary : R.color.health_surface, R.color.health_focus));
        states.addState(new int[]{}, surface(primary ? R.color.health_primary : R.color.health_surface,
                primary ? R.color.health_primary : R.color.health_border));
        button.setBackground(new RippleDrawable(ColorStateList.valueOf(
                getColor(R.color.health_accent)), states, null));
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2);
        params.setMargins(0, dp(4), 0, dp(4));
        parent.addView(button, params);
        button.setOnClickListener(v -> { if (button.isEnabled()) work.run(); });
        return button;
    }

    private void setText(TextView view, CharSequence value) {
        if (!view.getText().toString().contentEquals(value)) view.setText(value);
    }

    private void show(View view, boolean visible) {
        int visibility = visible ? View.VISIBLE : View.GONE;
        if (view.getVisibility() != visibility) view.setVisibility(visibility);
    }

    private void render() {
        try {
            SharedPreferences prefs = WatchLinkService.prefs(this);
            boolean active = prefs.contains("active");
            boolean bound = new JSONObject(prefs.getString("binding", "{}")).optBoolean("accepted");
            int count = new JSONObject(prefs.getString("outbox", "{}")).length();
            WatchLayout.State state = new WatchLayout.State(active, bound, prefs.contains("pendingBinding"), count);
            int title = R.string.watch_connect_title, instruction = R.string.watch_connect_hint;
            if (state.mode == WatchLayout.Mode.ACTIVE) {
                title = R.string.watch_active_title; instruction = R.string.watch_active_hint;
            } else if (state.mode == WatchLayout.Mode.READY) {
                title = R.string.watch_ready_title; instruction = R.string.watch_ready_hint;
            } else if (state.mode == WatchLayout.Mode.AUTHORIZE) {
                title = R.string.watch_authorize_title;
            }
            setText(stateTitle, getString(title));
            setText(hint, getString(instruction));
            show(hint, state.mode != WatchLayout.Mode.AUTHORIZE);
            show(heartValue, active); show(heartHint, active);
            if(active){
                double bpm=WatchRecorderService.currentHeartRate();
                setText(heartValue,Double.isFinite(bpm)?String.format(new Locale("pt","BR"),"%.0f bpm",bpm):getString(R.string.watch_heart_waiting));
                setText(heartHint,Double.isFinite(bpm)?getString(WatchLinkService.simulated()?R.string.watch_heart_simulated:R.string.watch_heart_latest):WatchRecorderService.heartRateStatus());
            }
            show(consent, state.canAccept);
            show(accept, state.canAccept); accept.setEnabled(state.canAccept);
            show(walk, state.canStart); walk.setEnabled(state.canStart);
            show(run, state.canStart); run.setEnabled(state.canStart);
            show(finish, state.canFinish); finish.setEnabled(state.canFinish);
            show(retry, state.showRetry); retry.setEnabled(state.canRetry);
            show(pending, count > 0);
            if (count > 0) setText(pending, getResources().getQuantityString(R.plurals.watch_pending, count, count)
                    + (bound ? "" : "\n" + getString(R.string.watch_pending_unbound)));
            String message = actionError != null ? actionError : prefs.getString("status", "");
            if (active && actionError == null && message.startsWith("Em coleta · ")) {
                JSONObject session = new JSONObject(prefs.getString("active", "{}")).getJSONObject("session");
                message = "Em coleta · " + WatchTiming.format(WatchRecorderService.previewSeconds(
                        session.getLong("activeSeconds"))) + " ativos. Leituras ausentes não são zero.";
            }
            show(status, !message.isEmpty());
            setText(status, message);
        } catch (Exception e) {
            show(status, true);
            setText(status, getString(R.string.watch_state_error));
            for (Button button : new Button[]{accept, walk, run, finish, retry}) button.setEnabled(false);
        }
    }

    private void start(String type) {
        actionError = null;
        requestedType = type;
        List<String> missing = new ArrayList<>();
        for (String permission : new String[]{Manifest.permission.ACTIVITY_RECOGNITION,
                Build.VERSION.SDK_INT >= 36 ? "android.permission.health.READ_HEART_RATE" : Manifest.permission.BODY_SENSORS})
            if (checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED) missing.add(permission);
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            missing.add(Manifest.permission.POST_NOTIFICATIONS);
        if (!missing.isEmpty()) { requestPermissions(missing.toArray(new String[0]), 365); return; }
        startForegroundService(new Intent(this, WatchRecorderService.class).putExtra("type", type));
        render();
    }

    public void onRequestPermissionsResult(int code, String[] permissions, int[] grants) {
        super.onRequestPermissionsResult(code, permissions, grants);
        if (code != 365) return;
        for (int grant : grants) if (grant != PackageManager.PERMISSION_GRANTED) {
            actionError = getString(R.string.watch_permissions_error); render(); return;
        }
        start(requestedType);
    }

    protected void onResume() {
        super.onResume(); handler.post(refresh);
        try { WatchLinkService.retry(this); } catch (Exception ignored) {}
    }

    protected void onPause() { handler.removeCallbacks(refresh); super.onPause(); }
}
