package com.health365.app.activity;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import com.health365.app.MainActivity;
import org.json.JSONObject;

/** Explicitly started location foreground service. It never publishes coordinates in its notification. */
public final class ActivityTrackingService extends Service implements LocationListener {
    public static final String ACTION_START="com.health365.activity.START", ACTION_PAUSE="com.health365.activity.PAUSE", ACTION_RESUME="com.health365.activity.RESUME", ACTION_END="com.health365.activity.END";
    private static final String CHANNEL="activity_tracking_v1";
    private static final int NOTIFICATION_ID=36501;
    private ActivitySessionStore store;
    private LocationManager locations;
    private String owner,id,kind;
    private final Handler handler=new Handler(Looper.getMainLooper());
    private final ExecutorService pointWriter=Executors.newSingleThreadExecutor();
    private boolean segmentStart=true;
    private boolean isPaused=false;
    private final Runnable ticker=new Runnable(){@Override public void run(){if(owner!=null)publish();handler.postDelayed(this,1000);}};
    @Override public void onCreate(){super.onCreate();store=new ActivitySessionStore(this);locations=(LocationManager)getSystemService(Context.LOCATION_SERVICE);createChannel();}
    @Override public int onStartCommand(Intent intent,int flags,int startId){
        if(intent==null){stopSelf(startId);return START_NOT_STICKY;}
        String action=intent.getAction();
        try{
            if(ACTION_START.equals(action)){owner=intent.getStringExtra("owner");id=intent.getStringExtra("activityId");kind=intent.getStringExtra("type");startForeground(NOTIFICATION_ID,notification("Atividade em andamento",false));requestLocation();handler.removeCallbacks(ticker);handler.post(ticker);}
            else {owner=intent.getStringExtra("owner");id=intent.getStringExtra("activityId");if(owner==null||id==null){stopSelf(startId);return START_NOT_STICKY;}kind=store.state(owner,id,System.currentTimeMillis()).optString("type","caminhada");
                if(ACTION_PAUSE.equals(action)){removeLocation();store.transition(owner,id,"paused",System.currentTimeMillis());segmentStart=true;isPaused=true;startForeground(NOTIFICATION_ID,notification("Atividade pausada",true));}
                else if(ACTION_RESUME.equals(action)){store.transition(owner,id,"active",System.currentTimeMillis());segmentStart=true;isPaused=false;startForeground(NOTIFICATION_ID,notification("Atividade em andamento",false));requestLocation();}
                else if(ACTION_END.equals(action)){removeLocation();store.transition(owner,id,"ended",System.currentTimeMillis());stopForeground(STOP_FOREGROUND_REMOVE);handler.removeCallbacks(ticker);stopSelf(startId);}
            }
        }catch(Exception e){removeLocation();stopForeground(STOP_FOREGROUND_REMOVE);stopSelf(startId);}
        return START_NOT_STICKY;
    }
    private void requestLocation(){
        if(ContextCompat.checkSelfPermission(this,Manifest.permission.ACCESS_FINE_LOCATION)!=PackageManager.PERMISSION_GRANTED){stopSelf();return;}
        try{locations.requestLocationUpdates(LocationManager.GPS_PROVIDER,5000L,5f,this,Looper.getMainLooper());}catch(SecurityException|IllegalArgumentException e){stopSelf();}
    }
    private void removeLocation(){try{locations.removeUpdates(this);}catch(Exception ignored){}}
    @Override public void onLocationChanged(Location location){
        if(owner==null||id==null||location==null||!location.hasAccuracy()||location.getAccuracy()>50)return;
        try{long time=location.getTime();boolean startsSegment=segmentStart;JSONObject point=new JSONObject().put("time",time).put("timestamp",iso(time)).put("latitude",location.getLatitude()).put("longitude",location.getLongitude()).put("accuracy",location.getAccuracy()).put("altitude",location.hasAltitude()?location.getAltitude():JSONObject.NULL).put("speed",location.hasSpeed()?location.getSpeed():JSONObject.NULL).put("segmentStart",startsSegment);String savedOwner=owner,savedId=id;pointWriter.execute(()->{try{store.append(savedOwner,savedId,point);}catch(Exception ignored){}});segmentStart=false;}catch(Exception ignored){}
    }
    @Override public void onProviderDisabled(String provider){removeLocation();}
    @Override public void onProviderEnabled(String provider){}
    @Override public void onStatusChanged(String provider,int status,android.os.Bundle extras){}
    @Override public void onTaskRemoved(Intent rootIntent){publish();super.onTaskRemoved(rootIntent);}
    @Override public void onDestroy(){handler.removeCallbacks(ticker);removeLocation();pointWriter.shutdown();super.onDestroy();}
    private void createChannel(){if(Build.VERSION.SDK_INT>=26){NotificationManager manager=getSystemService(NotificationManager.class);manager.createNotificationChannel(new NotificationChannel(CHANNEL,"Atividade Health365",NotificationManager.IMPORTANCE_LOW));}}
    private PendingIntent serviceIntent(String action,int requestCode){Intent intent=new Intent(this,ActivityTrackingService.class).setAction(action).putExtra("owner",owner).putExtra("activityId",id);return PendingIntent.getService(this,requestCode,intent,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);}
    private Notification notification(String status,boolean paused){
        Intent open=new Intent(this,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP|Intent.FLAG_ACTIVITY_CLEAR_TOP).putExtra("health365_activity_id",id);
        PendingIntent content=PendingIntent.getActivity(this,36500,open,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        long seconds=0;try{seconds=store.state(owner,id,System.currentTimeMillis()).optLong("activeMilliseconds")/1000;}catch(Exception ignored){}
        NotificationCompat.Builder builder=new NotificationCompat.Builder(this,CHANNEL).setSmallIcon(android.R.drawable.ic_menu_mylocation).setContentTitle(kind!=null&&kind.equals("corrida")?"Corrida · Health365":"Caminhada · Health365").setContentText(status+" · "+duration(seconds)).setContentIntent(content).setOnlyAlertOnce(true).setOngoing(true).setCategory(NotificationCompat.CATEGORY_SERVICE).setVisibility(NotificationCompat.VISIBILITY_PRIVATE);
        if(paused)builder.addAction(android.R.drawable.ic_media_play,"Retomar",serviceIntent(ACTION_RESUME,36502));else builder.addAction(android.R.drawable.ic_media_pause,"Pausar",serviceIntent(ACTION_PAUSE,36501));
        builder.addAction(android.R.drawable.ic_media_next,"Encerrar",serviceIntent(ACTION_END,36503));return builder.build();
    }
    private void publish(){try{if(owner!=null)getSystemService(NotificationManager.class).notify(NOTIFICATION_ID,notification(isPaused?"Atividade pausada":"Atividade em andamento",isPaused));}catch(Exception ignored){}}
    private String duration(long seconds){return String.format(java.util.Locale.ROOT,"%02d:%02d:%02d",seconds/3600,(seconds/60)%60,seconds%60);}
    private String iso(long time){SimpleDateFormat format=new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",Locale.ROOT);format.setTimeZone(TimeZone.getTimeZone("UTC"));return format.format(new Date(time));}
    @Override public IBinder onBind(Intent intent){return null;}
    public static void stop(Context context,String owner,String id){context.stopService(new Intent(context,ActivityTrackingService.class));}
}
