import com.health365.wear.WatchHeartRate;

public final class WatchHeartRateCheck {
  private static void check(boolean value,String message){if(!value)throw new AssertionError(message);}
  public static void main(String[] args) {
    WatchHeartRate h=new WatchHeartRate();
    check(Double.isNaN(h.current(1000)),"no sample must not become zero");
    check(!h.add(90,100,true,100,1000),"before session");
    check(!h.add(1001,100,true,100,1000),"future sample");
    check(!h.add(100,100,false,100,1000),"low quality");
    check(!h.add(100,Double.NaN,true,100,1000),"nonfinite");
    check(!h.add(100,0,true,100,1000),"zero");
    check(h.add(100,80,true,100,1000),"first sample");
    check(!h.add(100,80,true,100,1000),"duplicate");
    check(!h.add(99,120,true,100,1000),"old sample");
    check(h.add(200,140,true,100,1000),"second sample");
    check(h.count()==2&&h.mean()==110&&h.min()==80&&h.max()==140,"independent summary");
    check(h.current(200)==140,"latest, not mean");
    check(Double.isNaN(h.current(15201)),"stale sample must disappear");
    check(Double.isNaN(h.current(199)),"clock reversal");
    h.setSignal(false);check(Double.isNaN(h.current(200)),"off-body or unavailable");
    WatchHeartRate restored=new WatchHeartRate(h.sum(),h.count(),h.min(),h.max(),h.lastBoot());
    check(Double.isNaN(restored.current(200)),"restoration must await fresh sensor sample");
    check(restored.mean()==110,"historical summary preserved");
    check(restored.add(300,110,true,100,1000)&&restored.count()==3,"resume without double count");
    System.out.println("heart rate quality, duplicate, stale, restore and summary invariants passed");
  }
}
