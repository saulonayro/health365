package com.health365.app.watch;

import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.tasks.Tasks;
import com.google.android.gms.wearable.*;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.concurrent.*;
import org.json.*;
import com.health365.watchcore.WatchProtocol;

@CapacitorPlugin(name="Health365Watch")
public final class WatchBridgePlugin extends Plugin {
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    interface Work{JSONObject run()throws Exception;}
    private void task(PluginCall call,Work work){worker.execute(()->{try{call.resolve(new JSObject(work.run().toString()));}catch(Exception e){call.reject("Relógio indisponível. Confira o vínculo, a conexão e tente novamente.");}});}
    private JSONObject own(PluginCall call)throws Exception{String owner=WatchProtocol.id(call.getString("owner"));JSONObject b=WatchInbox.binding(getContext());if(!owner.equals(b.optString("owner")))return new JSONObject().put("accepted",false);return b;}
    @PluginMethod public void devices(PluginCall call){task(call,()->{JSONArray nodes=new JSONArray();CapabilityInfo capability=Tasks.await(Wearable.getCapabilityClient(getContext()).getCapability("health365_watch_v1",CapabilityClient.FILTER_REACHABLE),8,TimeUnit.SECONDS);for(Node node:capability.getNodes())nodes.put(new JSONObject().put("id",node.getId()).put("name",node.getDisplayName()));return new JSONObject().put("nodes",nodes);});}
    @PluginMethod public void connect(PluginCall call){task(call,()->{
        if(!Boolean.TRUE.equals(call.getBoolean("consent")))throw new IllegalArgumentException();
        String owner=WatchProtocol.id(call.getString("owner")),node=call.getString("nodeId");
        CapabilityInfo cap=Tasks.await(Wearable.getCapabilityClient(getContext()).getCapability("health365_watch_v1",CapabilityClient.FILTER_REACHABLE),8,TimeUnit.SECONDS);Node chosen=null;for(Node n:cap.getNodes())if(n.getId().equals(node))chosen=n;if(chosen==null)throw new IllegalArgumentException();
        JSONObject b;String channel;
        synchronized(WatchInbox.BINDING_LOCK){
            JSONObject previous=WatchInbox.binding(getContext());channel=owner.equals(previous.optString("owner"))&&node.equals(previous.optString("nodeId"))?previous.getString("channel"):UUID.randomUUID().toString();
            b=new JSONObject().put("owner",owner).put("channel",channel).put("requestId",UUID.randomUUID().toString()).put("nodeId",node).put("name",chosen.getDisplayName()).put("accepted",false);
            WatchInbox.binding(getContext(),b);
        }
        Tasks.await(Wearable.getMessageClient(getContext()).sendMessage(node,WatchProtocol.PAIR,new JSONObject().put("owner",owner).put("channel",channel).put("requestId",b.getString("requestId")).toString().getBytes(StandardCharsets.UTF_8)),8,TimeUnit.SECONDS);
        return b;
    });}
    @PluginMethod public void status(PluginCall call){task(call,()->own(call));}
    @PluginMethod public void pending(PluginCall call){task(call,()->{
        JSONObject b=own(call);if(!b.optBoolean("accepted")||!b.getString("channel").equals(call.getString("channel")))throw new IllegalArgumentException();
        DataItemBuffer items=Tasks.await(Wearable.getDataClient(getContext()).getDataItems(),8,TimeUnit.SECONDS);try{for(DataItem item:items)WatchReceiver.receive(getContext(),item);}finally{items.release();}
        try(WatchInbox inbox=WatchInbox.open(getContext())){return new JSONObject().put("sessions",inbox.pending(b.getString("owner"),b.getString("channel")));}
    });}
    @PluginMethod public void confirmed(PluginCall call){task(call,()->{JSONObject b=own(call);if(!b.optBoolean("accepted")||!b.getString("channel").equals(call.getString("channel")))throw new IllegalArgumentException();try(WatchInbox inbox=WatchInbox.open(getContext())){inbox.confirmed(b.getString("owner"),b.getString("channel"),WatchProtocol.id(call.getString("sessionId")),call.getString("state"));}return new JSONObject().put("confirmed",true);});}
    @PluginMethod public void disconnect(PluginCall call){task(call,()->{synchronized(WatchInbox.BINDING_LOCK){JSONObject b=own(call);if(b.has("channel")){b.put("accepted",false).put("revoked",true);WatchInbox.binding(getContext(),b);Wearable.getMessageClient(getContext()).sendMessage(b.getString("nodeId"),WatchProtocol.STOP,new JSONObject().put("channel",b.getString("channel")).put("requestId",b.getString("requestId")).toString().getBytes(StandardCharsets.UTF_8));}return new JSONObject().put("accepted",false);}});}
    protected void handleOnDestroy(){worker.shutdownNow();}
}
