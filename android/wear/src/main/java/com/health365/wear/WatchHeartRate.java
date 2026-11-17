package com.health365.wear;

/** Sensor samples only. No inferred BPM, clinical zones, or persisted live reading. */
public final class WatchHeartRate {
    public static final long FRESH_MS=15000;
    private double sum,min=300,max=20,latest=Double.NaN;
    private int count;
    private long lastBoot=-1;
    private boolean signal;
    public WatchHeartRate() {}
    public WatchHeartRate(double sum,int count,double min,double max,long lastBoot) {
        if(count<0||count>100000||!Double.isFinite(sum)||sum<0||lastBoot< -1
                ||count>0&&(!Double.isFinite(min)||!Double.isFinite(max)||min<20||max>300
                ||min>max||sum/count<min||sum/count>max))throw new IllegalArgumentException("Invalid heart rate state");
        this.sum=sum;this.count=count;this.min=min;this.max=max;this.lastBoot=lastBoot;
    }
    public boolean add(long atBoot,double bpm,boolean reliable,long sessionStartBoot,long nowBoot) {
        if(!reliable||!Double.isFinite(bpm)||bpm<20||bpm>300||atBoot<sessionStartBoot||atBoot>nowBoot
                ||atBoot<=lastBoot||count>=100000)return false;
        lastBoot=atBoot;latest=bpm;signal=true;sum+=bpm;count++;min=Math.min(min,bpm);max=Math.max(max,bpm);
        return true;
    }
    public void setSignal(boolean available){signal=available;}
    public double current(long nowBoot) {
        return signal&&Double.isFinite(latest)&&nowBoot>=lastBoot&&nowBoot-lastBoot<=FRESH_MS?latest:Double.NaN;
    }
    public double sum(){return sum;}
    public int count(){return count;}
    public double min(){return min;}
    public double max(){return max;}
    public double mean(){return count==0?Double.NaN:sum/count;}
    public long lastBoot(){return lastBoot;}
}
