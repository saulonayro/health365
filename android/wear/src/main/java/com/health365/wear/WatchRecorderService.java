package com.health365.wear;

import android.app.*;
import android.content.Intent;
import android.os.IBinder;
import androidx.health.services.client.*;
import androidx.health.services.client.data.*;
import com.google.common.util.concurrent.ListenableFuture;
import com.health365.watchcore.WatchProtocol;
import org.json.*;
import java.util.*;
import java.util.function.Consumer;

/** Only sessions started here. Health Services, not phone GPS, supplies sensor estimates. */
public final class WatchRecorderService extends Service implements ExerciseUpdateCallback {
    private ExerciseClient client; private JSONObject record; private boolean busy,stopRequested,restoring,ended;
    private final android.os.Handler deadlines=new android.os.Handler(android.os.Looper.getMainLooper());
    private WatchHeartRate heart=new WatchHeartRate();
    private boolean heartSupported;
    private static volatile WatchHeartRate liveHeart;
    private static volatile String heartMessage="Aguardando leitura do sensor.";
    static double currentHeartRate(){WatchHeartRate h=liveHeart;return h==null?Double.NaN:h.current(android.os.SystemClock.elapsedRealtime());}
    static String heartRateStatus(){return liveHeart==null?"Aguardando nova leitura do relógio.":heartMessage.equals("Última amostra recebida do sensor.")?"Sem leitura recente. Aguardando o sensor.":heartMessage;}
    private static volatile WatchTiming liveTiming;
    static long previewSeconds(long confirmedSeconds) {
        WatchTiming timing=liveTiming;
        return timing==null?confirmedSeconds:timing.seconds(System.currentTimeMillis());
    }
    public IBinder onBind(Intent intent){return null;}
    private void status(String value){WatchLinkService.prefs(this).edit().putString("status",value).apply();}
    public void onCreate(){super.onCreate();NotificationManager n=getSystemService(NotificationManager.class);n.createNotificationChannel(new NotificationChannel("health365_watch","Sessão no relógio",NotificationManager.IMPORTANCE_LOW));
        PendingIntent open=PendingIntent.getActivity(this,0,new Intent(this,WatchActivity.class),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        startForeground(36540,new Notification.Builder(this,"health365_watch").setSmallIcon(android.R.drawable.ic_menu_compass).setContentTitle("Health365 · sessão em andamento").setContentText("Abra para conferir ou encerrar a coleta.").setContentIntent(open).setOngoing(true).build());
        client=HealthServices.getClient(this).getExerciseClient();
    }
    private <T> void waitFor(ListenableFuture<T> future,Consumer<T> success){
        java.util.concurrent.atomic.AtomicBoolean completed=new java.util.concurrent.atomic.AtomicBoolean();
        Runnable timeout=()->{if(ended||!completed.compareAndSet(false,true))return;busy=false;status("Operação sem confirmação. Abra novamente para recuperar a sessão; nenhum crédito foi anunciado.");shutdown();};
        deadlines.postDelayed(timeout,15000);
        future.addListener(()->{if(ended||!completed.compareAndSet(false,true))return;deadlines.removeCallbacks(timeout);try{success.accept(future.get());}catch(Exception e){busy=false;status("Não foi possível confirmar a operação. Abra novamente para recuperar a sessão; nenhum crédito foi anunciado.");shutdown();}},getMainExecutor());
    }
    public int onStartCommand(Intent intent,int flags,int startId){
        if(intent!=null&&"stop".equals(intent.getAction())){stopRequested=true;if(record!=null&&!busy)waitFor(client.endExerciseAsync(),v->status("Encerrando; aguardando o resumo dos sensores…"));}
        if(record!=null||busy)return START_STICKY;
        busy=true;
        try{
            String saved=WatchLinkService.prefs(this).getString("active",null);restoring=saved!=null;
            if(restoring){JSONObject data=new JSONObject(saved);record=data.getJSONObject("session");heart=new WatchHeartRate(data.optDouble("hrSum",0),data.optInt("hrCount",0),data.optDouble("hrMin",300),data.optDouble("hrMax",20),data.optLong("lastHrBoot",-1));heartSupported=data.optBoolean("hrSupported",true);liveHeart=heart;heartMessage="Aguardando nova leitura do sensor.";}
            final String type=intent==null?"caminhada":intent.getStringExtra("type");
            waitFor(client.getCurrentExerciseInfoAsync(),info->{
                if(info.getExerciseTrackedStatus()==ExerciseTrackedStatus.OTHER_APP_IN_PROGRESS){status("Outro aplicativo está registrando uma sessão. Não vamos interrompê-lo.");if(record!=null)finish(true);else shutdown();return;}
                if(restoring){if(info.getExerciseTrackedStatus()==ExerciseTrackedStatus.OWNED_EXERCISE_IN_PROGRESS){client.setUpdateCallback(this);status("Retomando a sessão preservada…");}else finish(true);return;}
                if(info.getExerciseTrackedStatus()!=ExerciseTrackedStatus.NO_EXERCISE_IN_PROGRESS){status("Há uma sessão sem estado local. Encerre-a no aplicativo que a iniciou.");shutdown();return;}
                prepare("corrida".equals(type)?ExerciseType.RUNNING:ExerciseType.WALKING);
            });
        }catch(Exception e){status("Estado local não pôde ser lido. A sessão anterior foi preservada.");shutdown();}
        return START_STICKY;
    }
    private void prepare(ExerciseType type){
        waitFor(client.getCapabilitiesAsync(),caps->{try{
            if(!caps.getSupportedExerciseTypes().contains(type))throw new IllegalStateException();
            JSONObject b=new JSONObject(WatchLinkService.prefs(this).getString("binding","{}"));if(!b.optBoolean("accepted"))throw new IllegalStateException();
            if(new JSONObject(WatchLinkService.prefs(this).getString("outbox","{}")).length()>=100)throw new IllegalStateException();
            Set<DataType<?,?>> supported=caps.getExerciseTypeCapabilities(type).getSupportedDataTypes(),requested=new HashSet<>();
            for(DataType<?,?> d:Arrays.asList(DataType.DISTANCE_TOTAL,DataType.STEPS_TOTAL,DataType.CALORIES_TOTAL,DataType.HEART_RATE_BPM))if(supported.contains(d))requested.add(d);
            heartSupported=requested.contains(DataType.HEART_RATE_BPM);liveHeart=heart;
            heartMessage=heartSupported?"Aguardando leitura do sensor.":"Este relógio não fornece BPM nesta atividade.";
            if(requested.isEmpty())throw new IllegalStateException();
            long now=System.currentTimeMillis();record=new JSONObject().put("version",1).put("sessionId",UUID.randomUUID().toString()).put("owner",b.getString("owner")).put("channel",b.getString("channel")).put("type",type.equals(ExerciseType.RUNNING)?"corrida":"caminhada").put("startedAt",now).put("endedAt",now+1).put("activeSeconds",0).put("distanceMeters",JSONObject.NULL).put("steps",JSONObject.NULL).put("energyKcal",JSONObject.NULL).put("energyKind",JSONObject.NULL).put("heartRate",JSONObject.NULL).put("simulated",WatchLinkService.simulated()).put("interrupted",false);
            persist();config=new ExerciseConfig.Builder(type).setDataTypes(requested).setIsGpsEnabled(false).setIsAutoPauseAndResumeEnabled(false).build();client.setUpdateCallback(this);
        }catch(Exception e){status("Autorize o vínculo e as permissões; confira se o relógio suporta caminhada/corrida.");shutdown();}});
    }
    private ExerciseConfig config;
    public void onRegistered(){if(ended)return;busy=false;if(restoring){if(stopRequested)waitFor(client.endExerciseAsync(),v->{});return;}waitFor(client.startExerciseAsync(config),v->{status("Coletando a sessão iniciada no Health365.");if(stopRequested)waitFor(client.endExerciseAsync(),x->{});});}
    public void onRegistrationFailed(Throwable error){busy=false;status("Sensores indisponíveis. A tentativa foi preservada; abra novamente para recuperar.");shutdown();}
    public void onExerciseUpdateReceived(ExerciseUpdate update){if(record==null||ended)return;try{
        ExerciseState state=update.getExerciseStateInfo().getState();
        long start=update.getStartTime()==null?record.getLong("startedAt"):update.getStartTime().toEpochMilli(),end=System.currentTimeMillis();
        if(end<=start||end-start>86400000){status("Relógio/data inválidos. Nenhum registro foi enviado.");shutdown();return;}
        record.put("startedAt",start).put("endedAt",end);
        ExerciseUpdate.ActiveDurationCheckpoint checkpoint=update.getActiveDurationCheckpoint();
        if(checkpoint!=null)liveTiming=new WatchTiming(start,checkpoint.getTime().toEpochMilli(),checkpoint.getActiveDuration().toMillis(),ExerciseState.ACTIVE.equals(state));
        else if(!ExerciseState.ACTIVE.equals(state))liveTiming=null;
        if(liveTiming!=null)record.put("activeSeconds",liveTiming.seconds(end));
        DataPointContainer metrics=update.getLatestMetrics();
        CumulativeDataPoint<Double> distance=metrics.getData(DataType.DISTANCE_TOTAL),energy=metrics.getData(DataType.CALORIES_TOTAL);CumulativeDataPoint<Long> steps=metrics.getData(DataType.STEPS_TOTAL);
        if(distance!=null)record.put("distanceMeters",distance.getTotal());if(steps!=null)record.put("steps",steps.getTotal());if(energy!=null)record.put("energyKcal",energy.getTotal()).put("energyKind","total");
        // Batches may arrive unordered. Sort before advancing the persisted high-water mark.
        List<SampleDataPoint<Double>> heartPoints=new ArrayList<>(metrics.getData(DataType.HEART_RATE_BPM));
        heartPoints.sort(Comparator.comparingLong(p->p.getTimeDurationFromBoot().toMillis()));
        long bootNow=android.os.SystemClock.elapsedRealtime(),bootStart=Math.max(0,bootNow-(end-start));
        for(SampleDataPoint<Double> point:heartPoints){
            long instant=point.getTimeDurationFromBoot().toMillis();double bpm=point.getValue();
            if(instant<=heart.lastBoot()||instant<bootStart||instant>bootNow)continue;
            HeartRateAccuracy.SensorStatus s=point.getAccuracy() instanceof HeartRateAccuracy?((HeartRateAccuracy)point.getAccuracy()).getSensorStatus():null;
            boolean reliable=HeartRateAccuracy.SensorStatus.ACCURACY_HIGH.equals(s)||HeartRateAccuracy.SensorStatus.ACCURACY_MEDIUM.equals(s);
            if(heart.add(instant,bpm,reliable,bootStart,bootNow))heartMessage="Última amostra recebida do sensor.";
            else {heart.setSignal(false);heartMessage=HeartRateAccuracy.SensorStatus.NO_CONTACT.equals(s)?"Ajuste o relógio no pulso para obter leitura.":"Sinal insuficiente; aguardando leitura válida.";}
        }
        if(heart.count()>0)record.put("heartRate",new JSONObject().put("min",heart.min()).put("max",heart.max()).put("mean",heart.mean()).put("count",heart.count()));
        persist();
        if(state.isEnded())finish(!stopRequested);else status("Em coleta · "+WatchTiming.format(record.getLong("activeSeconds"))+" ativos. Leituras ausentes não são zero.");
    }catch(Exception e){status("Leitura inválida; sessão preservada sem confirmação.");}}
    private void persist()throws Exception{JSONObject data=new JSONObject().put("session",record).put("hrSum",heart.sum()).put("hrCount",heart.count()).put("hrMin",heart.min()).put("hrMax",heart.max()).put("lastHrBoot",heart.lastBoot()).put("hrSupported",heartSupported);if(!WatchLinkService.prefs(this).edit().putString("active",data.toString()).commit())throw new IllegalStateException();}
    private void finish(boolean interrupted){try{record.put("interrupted",interrupted);WatchProtocol.session(record.toString(),System.currentTimeMillis());WatchLinkService.queue(this,record);status("Sessão guardada. Envio ao telefone pendente até confirmação local; confira o Health para o registro no servidor.");shutdown();}catch(Exception e){status("A sessão está guardada localmente; não foi possível concluir. Abra novamente para recuperar.");shutdown();}}
    private void shutdown(){ended=true;if(client!=null)client.clearUpdateCallbackAsync(this);stopForeground(STOP_FOREGROUND_REMOVE);stopSelf();}
    public void onLapSummaryReceived(ExerciseLapSummary summary){}
    public void onAvailabilityChanged(DataType<?,?> type,Availability availability){
        if(DataType.HEART_RATE_BPM.equals(type)&&!DataTypeAvailability.AVAILABLE.equals(availability)){
            heart.setSignal(false);heartMessage="Sensor indisponível; aguardando nova leitura.";
        }
    }
    public void onDestroy(){liveTiming=null;liveHeart=null;deadlines.removeCallbacksAndMessages(null);if(client!=null)client.clearUpdateCallbackAsync(this);super.onDestroy();}
}
