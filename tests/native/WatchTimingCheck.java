import com.health365.wear.WatchTiming;

public final class WatchTimingCheck {
    private static void equal(Object actual, Object expected) {
        if (!actual.equals(expected)) throw new AssertionError(actual + " != " + expected);
    }
    public static void main(String[] args) {
        long start = 1_800_000_000_000L;
        WatchTiming running = new WatchTiming(start, start, 0, true);
        equal(running.seconds(start + 48_900), 48L);
        equal(running.seconds(start + 61_000), 61L);
        WatchTiming paused = new WatchTiming(start, start + 61_000, 61_000, false);
        equal(paused.seconds(start + 121_000), 61L);
        WatchTiming resumed = new WatchTiming(start, start + 121_000, 61_000, true);
        equal(resumed.seconds(start + 130_000), 70L);
        WatchTiming ended = new WatchTiming(start, start + 130_000, 70_000, false);
        equal(ended.seconds(start + 190_000), 70L);
        equal(new WatchTiming(start, start + 5_000, 0, true).seconds(start + 2_000), 0L);
        equal(new WatchTiming(start, start, 99_000, false).seconds(start + 2_000), 2L);
        equal(running.seconds(start - 1), 0L);
        equal(running.seconds(start + 90_000_000), 86_400L);
        equal(WatchTiming.format(48), "00:00:48");
        equal(WatchTiming.format(3661), "01:01:01");
        equal(WatchTiming.format(0), "00:00:00");
        System.out.println("SDK checkpoint, pause/resume, final duration and formatting passed");
    }
}
