package com.health365.app.activity;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.core.content.ContextCompat;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONObject;

@CapacitorPlugin(name="Health365ActivityTracking",permissions={
    @Permission(alias="location",strings={Manifest.permission.ACCESS_FINE_LOCATION,Manifest.permission.ACCESS_COARSE_LOCATION}),
    @Permission(alias="notifications",strings={Manifest.permission.POST_NOTIFICATIONS})
})
public final class ActivityTrackingPlugin extends Plugin {
    private ActivitySessionStore store(){return new ActivitySessionStore(getContext());}
    private String uuid(PluginCall call,String field){String value=call.getString(field);try{return UUID.fromString(value).toString();}catch(Exception e){throw new IllegalArgumentException("Sessão inválida.");}}
    @PluginMethod public void prepare(PluginCall call){requestPermissionForAliases(new String[]{"location","notifications"},call,"permissionsReady");}
    @PermissionCallback private void permissionsReady(PluginCall call){JSObject result=new JSObject();result.put("location",getPermissionState("location").toString());result.put("notifications",Build.VERSION.SDK_INT<33?"granted":getPermissionState("notifications").toString());call.resolve(result);}
    @PluginMethod public void start(PluginCall call){try{
        String owner=uuid(call,"owner"),id=uuid(call,"activityId"),type=call.getString("type");long started=call.getLong("startedAt",0L);
        if(!"caminhada".equals(type)&&!"corrida".equals(type))throw new IllegalArgumentException();
        if(started<=0||ContextCompat.checkSelfPermission(getContext(),Manifest.permission.ACCESS_FINE_LOCATION)!=PackageManager.PERMISSION_GRANTED||(Build.VERSION.SDK_INT>=33&&ContextCompat.checkSelfPermission(getContext(),Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED))throw new SecurityException();
        ActivitySessionStore store=store();store.start(owner,id,type,started);
        Intent service=new Intent(getContext(),ActivityTrackingService.class).setAction(ActivityTrackingService.ACTION_START).putExtra("owner",owner).putExtra("activityId",id).putExtra("type",type);
        try{if(Build.VERSION.SDK_INT>=26)getContext().startForegroundService(service);else getContext().startService(service);}catch(Exception e){store.cancel(owner,id);throw e;}
        JSObject result=new JSObject();result.put("started",true);call.resolve(result);
    }catch(Exception e){call.reject("Não foi possível iniciar o rastreamento com proteção de tela. Confira a localização precisa e as notificações.");}}
    private void command(PluginCall call,String action){try{String owner=uuid(call,"owner"),id=uuid(call,"activityId");String target=ActivityTrackingService.ACTION_PAUSE.equals(action)?"paused":ActivityTrackingService.ACTION_RESUME.equals(action)?"active":"ended";store().transition(owner,id,target,System.currentTimeMillis());Intent intent=new Intent(getContext(),ActivityTrackingService.class).setAction(action).putExtra("owner",owner).putExtra("activityId",id);getContext().startService(intent);JSObject result=new JSObject();result.put("accepted",true);call.resolve(result);}catch(Exception e){call.reject("Não foi possível atualizar a sessão de atividade.");}}
    @PluginMethod public void pause(PluginCall call){command(call,ActivityTrackingService.ACTION_PAUSE);}
    @PluginMethod public void resume(PluginCall call){command(call,ActivityTrackingService.ACTION_RESUME);}
    @PluginMethod public void end(PluginCall call){command(call,ActivityTrackingService.ACTION_END);}
    @PluginMethod public void cancel(PluginCall call){try{String owner=uuid(call,"owner"),id=uuid(call,"activityId");ActivityTrackingService.stop(getContext(),owner,id);store().cancel(owner,id);JSObject result=new JSObject();result.put("cancelled",true);call.resolve(result);}catch(Exception e){call.reject("Cancelamento local não confirmado.");}}
    @PluginMethod public void getState(PluginCall call){try{call.resolve(new JSObject(store().state(uuid(call,"owner"),uuid(call,"activityId"),System.currentTimeMillis()).toString()));}catch(Exception e){call.reject("Estado local indisponível.");}}
    @PluginMethod public void active(PluginCall call){try{call.resolve(new JSObject(store().active(uuid(call,"owner"),System.currentTimeMillis()).toString()));}catch(Exception e){call.reject("Sessão local indisponível.");}}
    @PluginMethod public void pending(PluginCall call){try{String owner=uuid(call,"owner"),id=uuid(call,"activityId");JSONObject result=store().state(owner,id,System.currentTimeMillis());result.put("points",store().pointsAfter(owner,id,call.getLong("after",0L))).put("pendingPoints",store().pendingPoints(owner,id));call.resolve(new JSObject(result.toString()));}catch(Exception e){call.reject("Pontos pendentes indisponíveis.");}}
    @PluginMethod public void acknowledge(PluginCall call){try{store().acknowledge(uuid(call,"owner"),uuid(call,"activityId"),new JSONArray(call.getArray("timestamps").toString()));JSObject result=new JSObject();result.put("acknowledged",true);call.resolve(result);}catch(Exception e){call.reject("Confirmação local indisponível.");}}
    @PluginMethod public void complete(PluginCall call){try{String owner=uuid(call,"owner"),id=uuid(call,"activityId");ActivityTrackingService.stop(getContext(),owner,id);store().cancel(owner,id);JSObject result=new JSObject();result.put("completed",true);call.resolve(result);}catch(Exception e){call.reject("Limpeza local da sessão não confirmada.");}}
}
