package com.health365.watchcore;

import org.json.JSONObject;
import org.json.JSONException;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Iterator;
import java.util.UUID;

/** Wire v1. No auth tokens, coordinates, medical interpretation or inferred sensors. */
public final class WatchProtocol {
    public static final String ROOT="/health365/v1/", PAIR=ROOT+"pair", ACCEPT=ROOT+"accept", ACK=ROOT+"ack", STOP=ROOT+"stop", SESSION=ROOT+"session/";
    public static String id(String value) {
        if(value==null || !value.matches("(?i)[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}")) throw new IllegalArgumentException("Identificador inválido.");
        return UUID.fromString(value).toString();
    }
    public static JSONObject session(String text,long now) throws JSONException {
        if(text==null || text.getBytes(StandardCharsets.UTF_8).length>8192) throw new IllegalArgumentException("Sessão excessiva.");
        JSONObject v=new JSONObject(text);
        HashSet<String> keys=new HashSet<>(Arrays.asList("version","sessionId","channel","owner","type","startedAt","endedAt","activeSeconds","distanceMeters","steps","energyKcal","energyKind","heartRate","simulated","interrupted"));
        if(v.length()!=keys.size()) throw new IllegalArgumentException("Contrato incompatível.");
        Iterator<String> it=v.keys();while(it.hasNext())if(!keys.contains(it.next()))throw new IllegalArgumentException("Campo desconhecido.");
        if(!(v.get("version") instanceof Number)||v.getDouble("version")!=1)throw new IllegalArgumentException("Versão incompatível.");
        for(String key:new String[]{"sessionId","channel","owner"}){if(!(v.get(key) instanceof String))throw new IllegalArgumentException("Vínculo inválido.");id(v.getString(key));}
        if(!Arrays.asList("caminhada","corrida").contains(v.get("type"))||!(v.get("simulated") instanceof Boolean)||!(v.get("interrupted") instanceof Boolean))throw new IllegalArgumentException("Origem inválida.");
        double start=number(v,"startedAt",946684800000d,now+300000d,true),end=number(v,"endedAt",946684800000d,now+300000d,true);
        if(end<=start||end-start>86400000||start<now-31d*86400000)throw new IllegalArgumentException("Duração inválida.");
        number(v,"activeSeconds",0,Math.floor((end-start)/1000),true);
        for(String key:new String[]{"distanceMeters","steps","energyKcal"})if(!v.isNull(key))number(v,key,0,key.equals("energyKcal")?20000:1000000,key.equals("steps"));
        if(v.isNull("energyKcal")?!v.isNull("energyKind"):!Arrays.asList("active","total").contains(v.get("energyKind")))throw new IllegalArgumentException("Gasto sem tipo.");
        if(!v.isNull("heartRate")){JSONObject h=v.getJSONObject("heartRate");if(h.length()!=4||!h.has("min")||!h.has("max")||!h.has("mean")||!h.has("count"))throw new IllegalArgumentException("BPM incompleto.");double min=number(h,"min",20,300,false),max=number(h,"max",min,300,false);number(h,"mean",min,max,false);number(h,"count",1,100000,true);}
        return v;
    }
    private static double number(JSONObject o,String k,double min,double max,boolean integer) throws JSONException {
        Object raw=o.get(k);if(!(raw instanceof Number))throw new IllegalArgumentException("Unidade inválida.");double n=((Number)raw).doubleValue();if(Double.isNaN(n)||Double.isInfinite(n)||n<min||n>max||integer&&n!=Math.floor(n))throw new IllegalArgumentException("Valor inválido.");return n;
    }
    private WatchProtocol(){}
}
