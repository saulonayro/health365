package com.health365.wear;

import java.util.Locale;

/** Health Services checkpoint + elapsed active time, never a synthetic sensor value. */
public final class WatchTiming {
    private final long startedAt, checkpointTime, activeMillis;
    private final boolean running;
    public WatchTiming(long startedAt, long checkpointTime, long activeMillis, boolean running) {
        if (startedAt < 0 || checkpointTime < 0 || activeMillis < 0 || activeMillis > 86_400_000)
            throw new IllegalArgumentException("Invalid duration checkpoint");
        this.startedAt = startedAt; this.checkpointTime = checkpointTime;
        this.activeMillis = activeMillis; this.running = running;
    }
    public long seconds(long now) {
        long elapsed = Math.max(0, Math.min(86_400_000, now - startedAt));
        long sinceCheckpoint = running ? Math.max(0, Math.min(86_400_000, now - checkpointTime)) : 0;
        return Math.min(elapsed, activeMillis + sinceCheckpoint) / 1000;
    }
    public static String format(long seconds) {
        long value = Math.max(0, seconds);
        return String.format(Locale.ROOT, "%02d:%02d:%02d", value / 3600, value % 3600 / 60, value % 60);
    }
}
