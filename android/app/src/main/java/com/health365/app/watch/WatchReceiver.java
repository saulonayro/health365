package com.health365.app.watch;

import com.google.android.gms.wearable.*;
import org.json.JSONObject;
import java.nio.charset.StandardCharsets;
import com.health365.watchcore.WatchProtocol;

public final class WatchReceiver extends WearableListenerService {
    public void onMessageReceived(MessageEvent event){
        if(!WatchProtocol.ACCEPT.equals(event.getPath())||event.getData().length>1024)return;
        synchronized(WatchInbox.BINDING_LOCK){
        try{JSONObject received=new JSONObject(new String(event.getData(),StandardCharsets.UTF_8)),b=WatchInbox.binding(this);
            if(!b.optBoolean("revoked")&&event.getSourceNodeId().equals(b.optString("nodeId"))&&received.getString("requestId").equals(b.optString("requestId"))&&received.getString("channel").equals(b.optString("channel"))&&received.getString("owner").equals(b.optString("owner"))&&received.get("simulated") instanceof Boolean){b.put("simulated",received.getBoolean("simulated"));b.put("accepted",true);WatchInbox.binding(this,b);}
        }catch(Exception ignored){/* No health payload or credentials in logs. */}
        }
    }
    public void onDataChanged(DataEventBuffer events){for(DataEvent event:events)if(event.getType()==DataEvent.TYPE_CHANGED)receive(this,event.getDataItem());}
    public static void receive(android.content.Context c,DataItem item){
        if(item.getUri().getPath()==null||!item.getUri().getPath().startsWith(WatchProtocol.SESSION)||item.getData()==null||item.getData().length>16384)return;
        try(WatchInbox db=WatchInbox.open(c)){String raw=DataMapItem.fromDataItem(item).getDataMap().getString("payload");JSONObject v=WatchProtocol.session(raw,System.currentTimeMillis());
            if(!item.getUri().getPath().equals(WatchProtocol.SESSION+v.getString("sessionId")))return;
            if(db.receive(item.getUri().getHost(),raw)){JSONObject ack=new JSONObject().put("channel",v.getString("channel")).put("sessionId",v.getString("sessionId"));Wearable.getMessageClient(c).sendMessage(item.getUri().getHost(),WatchProtocol.ACK,ack.toString().getBytes(StandardCharsets.UTF_8));}
        }catch(Exception ignored){/* Sender keeps its immutable outbox until durable receipt. */}
    }
}
