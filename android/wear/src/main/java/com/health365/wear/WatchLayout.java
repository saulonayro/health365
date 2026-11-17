package com.health365.wear;

/** Presentation only: no persistence, sensors, permissions, or transport. */
public final class WatchLayout {
    private WatchLayout() {}

    // Largest axis-aligned rectangle inside a round/elliptical screen.
    public static int roundInset(int length) {
        return (int) Math.ceil(Math.max(0, length) * (1 - Math.sqrt(0.5)) / 2);
    }

    public enum Mode { CONNECT, AUTHORIZE, READY, ACTIVE }

    public static final class State {
        public final Mode mode;
        public final boolean canAccept, canStart, canFinish, canRetry, showRetry;

        public State(boolean active, boolean bound, boolean request, int pending) {
            mode = active ? Mode.ACTIVE : bound ? Mode.READY
                    : request ? Mode.AUTHORIZE : Mode.CONNECT;
            canAccept = request && !active;
            canStart = bound && !active;
            canFinish = active;
            canRetry = bound;
            showRetry = pending > 0;
        }
    }
}
