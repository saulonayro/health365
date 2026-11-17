package com.health365.wear;

import android.content.Context;
import android.content.SharedPreferences;
import com.google.android.gms.wearable.*;
import java.nio.charset.StandardCharsets;
import org.json.*;
import com.health365.watchcore.WatchProtocol;

public final class WatchLinkService extends WearableListenerService {
    static SharedPreferences prefs(Context c){return c.getSharedPreferences("health365-watch-link",0);}
    static boolean simulated(){return BuildConfig.DEBUG||android.os.Build.FINGERPRINT.startsWith("generic")||android.os.Build.HARDWARE.contains("goldfish")||android.os.Build.HARDWARE.contains("ranchu");}
    public void onMessageReceived(MessageEvent event){
      synchronized(WatchLinkService.class){
        if(event.getData().length>1024)return;
        try{
            JSONObject v=new JSONObject(new String(event.getData(),StandardCharsets.UTF_8));SharedPreferences p=prefs(this);
            if(WatchProtocol.PAIR.equals(event.getPath())){
                WatchProtocol.id(v.getString("owner"));WatchProtocol.id(v.getString("channel"));WatchProtocol.id(v.getString("requestId"));v.put("nodeId",event.getSourceNodeId());
                if(!p.edit().putString("pendingBinding",v.toString()).commit())throw new IllegalStateException();
            }else{
                JSONObject b=new JSONObject(p.getString("binding","{}"));if(!event.getSourceNodeId().equals(b.optString("nodeId"))||!v.getString("channel").equals(b.optString("channel")))return;
                if(WatchProtocol.STOP.equals(event.getPath())&&v.getString("requestId").equals(b.optString("requestId"))){b.put("accepted",false);p.edit().putString("binding",b.toString()).commit();}
                if(WatchProtocol.ACK.equals(event.getPath())){
                    String id=WatchProtocol.id(v.getString("sessionId"));JSONObject box=new JSONObject(p.getString("outbox","{}"));
                    JSONObject record=box.optJSONObject(id);if(record==null||!record.getString("channel").equals(b.getString("channel")))return;
                    // ACK only means the phone saved its private inbox. Never claim cloud credit here.
                    box.remove(id);p.edit().putString("outbox",box.toString()).commit();
                    Wearable.getNodeClient(this).getLocalNode().addOnSuccessListener(node->Wearable.getDataClient(this).deleteDataItems(new android.net.Uri.Builder().scheme("wear").authority(node.getId()).path(WatchProtocol.SESSION+id).build()));
                }
            }
        }catch(Exception ignored){/* No payload logging. */}
      }
    }
    static synchronized void accept(Context c)throws Exception{
        SharedPreferences p=prefs(c);if(p.contains("active"))throw new IllegalStateException("Encerre a sessão antes de trocar o vínculo.");
        JSONObject b=new JSONObject(p.getString("pendingBinding","{}"));WatchProtocol.id(b.getString("owner"));WatchProtocol.id(b.getString("channel"));b.put("simulated",simulated()).put("accepted",true);
        if(!p.edit().putString("binding",b.toString()).remove("pendingBinding").commit())throw new IllegalStateException("Vínculo não foi salvo.");
        Wearable.getMessageClient(c).sendMessage(b.getString("nodeId"),WatchProtocol.ACCEPT,b.toString().getBytes(StandardCharsets.UTF_8));retry(c);
    }
    static synchronized void queue(Context c,JSONObject session)throws Exception{
        SharedPreferences p=prefs(c);JSONObject box=new JSONObject(p.getString("outbox","{}"));if(box.length()>=100)throw new IllegalStateException("Envie as sessões pendentes antes de iniciar outra.");
        box.put(session.getString("sessionId"),session);
        if(!p.edit().putString("outbox",box.toString()).remove("active").commit())throw new IllegalStateException("Sessão não foi guardada.");retry(c);
    }
    static synchronized void retry(Context c)throws Exception{
        SharedPreferences p=prefs(c);JSONObject b=new JSONObject(p.getString("binding","{}"));if(!b.optBoolean("accepted"))return;
        // Re-send consent ACK too: a lost acknowledgement must not require a new session ID.
        Wearable.getMessageClient(c).sendMessage(b.getString("nodeId"),WatchProtocol.ACCEPT,b.toString().getBytes(StandardCharsets.UTF_8));
        JSONObject box=new JSONObject(p.getString("outbox","{}"));java.util.Iterator<String> it=box.keys();
        while(it.hasNext()){JSONObject v=box.getJSONObject(it.next());if(!v.getString("channel").equals(b.getString("channel"))||!v.getString("owner").equals(b.getString("owner")))continue;
            PutDataMapRequest put=PutDataMapRequest.create(WatchProtocol.SESSION+v.getString("sessionId"));put.getDataMap().putString("payload",v.toString());put.getDataMap().putLong("retryAt",System.currentTimeMillis());Wearable.getDataClient(c).putDataItem(put.asPutDataRequest().setUrgent());
        }
    }
}
