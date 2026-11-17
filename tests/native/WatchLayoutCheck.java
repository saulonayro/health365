import com.health365.wear.WatchLayout;

public final class WatchLayoutCheck {
    private static void require(boolean value, String message) {
        if (!value) throw new AssertionError(message);
    }

    public static void main(String[] args) {
        for (int[] screen : new int[][]{{320,320},{384,384},{454,454},{480,480},{640,640},{384,454}}) {
            double rx = screen[0] / 2.0, ry = screen[1] / 2.0;
            int x = WatchLayout.roundInset(screen[0]), y = WatchLayout.roundInset(screen[1]);
            double corner = Math.pow((rx - x) / rx, 2) + Math.pow((ry - y) / ry, 2);
            require(corner <= 1.0, "A viewport corner escapes the round screen");
            require(screen[0] - 2 * x >= screen[0] * .69, "Unnecessarily narrow viewport");
        }
        require(WatchLayout.roundInset(384) == 57, "384px round inset");
        require(WatchLayout.roundInset(0) == 0, "Unmeasured view");
        require(WatchLayout.roundInset(-20) == 0, "Invalid size");
        WatchLayout.State disconnected = new WatchLayout.State(false, false, false, 0);
        require(disconnected.mode == WatchLayout.Mode.CONNECT, "Disconnected instruction");
        require(!disconnected.canStart && !disconnected.canFinish && !disconnected.canAccept,
                "No actionable session before a phone is authorized");
        require(!disconnected.showRetry, "No empty-queue retry");
        WatchLayout.State request = new WatchLayout.State(false, false, true, 0);
        require(request.mode == WatchLayout.Mode.AUTHORIZE && request.canAccept, "Explicit consent");
        require(!request.canStart, "Request is not accepted consent");
        WatchLayout.State ready = new WatchLayout.State(false, true, false, 0);
        require(ready.mode == WatchLayout.Mode.READY && ready.canStart && !ready.canFinish,
                "Ready activity choices");
        WatchLayout.State active = new WatchLayout.State(true, true, true, 2);
        require(active.mode == WatchLayout.Mode.ACTIVE && active.canFinish,
                "Finish remains available during collection");
        require(!active.canAccept && !active.canStart, "Do not change phone/start while active");
        require(active.showRetry && active.canRetry, "Keep pending delivery accessible");
        WatchLayout.State revoked = new WatchLayout.State(true, false, false, 2);
        require(revoked.canFinish && !revoked.canRetry && revoked.showRetry,
                "Revocation must not hide an active session or undelivered records");
        System.out.println("Round geometry and connection/action-state invariants passed");
    }
}
