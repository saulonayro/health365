package com.health365.app.watch;

import android.content.Context;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import org.json.JSONObject;
import org.json.JSONArray;
import com.health365.watchcore.WatchProtocol;

/** Private durable inbox. Receiving ACK means local storage, not a confirmed health credit. */
public final class WatchInbox extends SQLiteOpenHelper {
    public static final Object BINDING_LOCK=new Object();
    private final Context context;
    public WatchInbox(Context c){super(c.getApplicationContext(),"health365-watch.db",null,1);context=c.getApplicationContext();}
    public void onCreate(SQLiteDatabase db){db.execSQL("create table inbox(owner text not null,channel text not null,id text not null,payload text not null,state text not null default 'pending',primary key(owner,channel,id))");}
    public void onUpgrade(SQLiteDatabase db,int oldV,int newV){throw new IllegalStateException("Unsupported inbox upgrade");}
    public static JSONObject binding(Context c){try{return new JSONObject(c.getSharedPreferences("health365-watch",0).getString("binding","{}"));}catch(Exception e){throw new IllegalStateException("Vínculo local inválido.");}}
    public static void binding(Context c,JSONObject b){if(!c.getSharedPreferences("health365-watch",0).edit().putString("binding",b.toString()).commit())throw new IllegalStateException("Não foi possível guardar o vínculo.");}
    public boolean receive(String node,String payload) throws Exception {
      synchronized(BINDING_LOCK){
        JSONObject v=WatchProtocol.session(payload,System.currentTimeMillis()),b=bindingContext();
        if(!b.optBoolean("accepted")||!node.equals(b.optString("nodeId"))||!v.getString("owner").equals(b.optString("owner"))||!v.getString("channel").equals(b.optString("channel"))||v.getBoolean("simulated")!=b.getBoolean("simulated"))return false;
        SQLiteDatabase db=getWritableDatabase();db.beginTransaction();
        try{
            try(Cursor cursor=db.rawQuery("select payload from inbox where owner=? and channel=? and id=?",new String[]{v.getString("owner"),v.getString("channel"),v.getString("sessionId")})){
                if(cursor.moveToFirst()){if(!new JSONObject(cursor.getString(0)).toString().equals(v.toString()))throw new IllegalArgumentException("Sessão repetida com conteúdo diferente.");db.setTransactionSuccessful();return true;}
            }
            try(Cursor count=db.rawQuery("select count(*) from inbox where state='pending'",null)){count.moveToFirst();if(count.getInt(0)>=200)return false;}
            ContentValues row=new ContentValues();row.put("owner",v.getString("owner"));row.put("channel",v.getString("channel"));row.put("id",v.getString("sessionId"));row.put("payload",v.toString());db.insertOrThrow("inbox",null,row);db.setTransactionSuccessful();return true;
        }finally{db.endTransaction();}
      }
    }
    public static WatchInbox open(Context c){return new WatchInbox(c);}
    private JSONObject bindingContext(){return binding(context);}
    public JSONArray pending(String owner,String channel) throws Exception {JSONArray rows=new JSONArray();try(Cursor c=getReadableDatabase().rawQuery("select payload from inbox where owner=? and channel=? and state='pending' order by rowid limit 200",new String[]{owner,channel})){while(c.moveToNext())rows.put(new JSONObject(c.getString(0)));}return rows;}
    public void confirmed(String owner,String channel,String id,String state){
        if(!java.util.Arrays.asList("simulation","review","credited","included").contains(state))throw new IllegalArgumentException("Recibo inválido.");
        SQLiteDatabase db=getWritableDatabase();ContentValues row=new ContentValues();row.put("state",state);db.update("inbox",row,"owner=? and channel=? and id=?",new String[]{owner,channel,id});
        // Only already uploaded local receipts are pruned; pending data is never dropped.
        db.execSQL("delete from inbox where state<>'pending' and rowid not in(select rowid from inbox where state<>'pending' order by rowid desc limit 50)");
    }
}
