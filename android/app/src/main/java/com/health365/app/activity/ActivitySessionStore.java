package com.health365.app.activity;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import java.nio.ByteBuffer;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONArray;
import org.json.JSONObject;

/** Private activity journal. Coordinates are AES-GCM encrypted with a non-exportable Keystore key. */
public final class ActivitySessionStore extends SQLiteOpenHelper {
    private static final String DB="health365-activity.db", KEY="health365.activity.location.v1";
    private static final Object LOCK=new Object();
    public ActivitySessionStore(Context context){super(context.getApplicationContext(),DB,null,1);setWriteAheadLoggingEnabled(true);}
    @Override public void onCreate(SQLiteDatabase db){
        db.execSQL("CREATE TABLE session(owner TEXT NOT NULL, activity_id TEXT NOT NULL PRIMARY KEY, kind TEXT NOT NULL, started_at INTEGER NOT NULL, active_ms INTEGER NOT NULL DEFAULT 0, resumed_at INTEGER, status TEXT NOT NULL, ended_at INTEGER)");
        db.execSQL("CREATE TABLE point(owner TEXT NOT NULL, activity_id TEXT NOT NULL, recorded_at INTEGER NOT NULL, payload BLOB NOT NULL, uploaded INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(activity_id,recorded_at), FOREIGN KEY(activity_id) REFERENCES session(activity_id) ON DELETE CASCADE)");
    }
    @Override public void onUpgrade(SQLiteDatabase db,int oldVersion,int newVersion){throw new IllegalStateException("Unsupported activity journal upgrade.");}
    private static SecretKey secret()throws Exception{
        KeyStore store=KeyStore.getInstance("AndroidKeyStore");store.load(null);
        java.security.Key key=store.getKey(KEY,null);if(key instanceof SecretKey)return (SecretKey)key;
        KeyGenerator generator=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(KEY,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setRandomizedEncryptionRequired(true).build());
        return generator.generateKey();
    }
    private static byte[] seal(byte[] value)throws Exception{Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,secret());byte[] iv=c.getIV(),body=c.doFinal(value);ByteBuffer out=ByteBuffer.allocate(1+iv.length+body.length);out.put((byte)iv.length).put(iv).put(body);return out.array();}
    private static byte[] open(byte[] value)throws Exception{ByteBuffer in=ByteBuffer.wrap(value);int n=in.get()&255;if(n!=12||in.remaining()<=n)throw new IllegalArgumentException("Encrypted point invalid.");byte[] iv=new byte[n],body=new byte[in.remaining()-n];in.get(iv).get(body);Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.DECRYPT_MODE,secret(),new GCMParameterSpec(128,iv));return c.doFinal(body);}
    private Cursor session(SQLiteDatabase db,String owner,String id){return db.rawQuery("SELECT owner,activity_id,kind,started_at,active_ms,resumed_at,status,ended_at FROM session WHERE owner=? AND activity_id=?",new String[]{owner,id});}
    public void start(String owner,String id,String kind,long now){synchronized(LOCK){SQLiteDatabase db=getWritableDatabase();ContentValues v=new ContentValues();v.put("owner",owner);v.put("activity_id",id);v.put("kind",kind);v.put("started_at",now);v.put("active_ms",0);v.put("resumed_at",now);v.put("status","active");db.insertOrThrow("session",null,v);}}
    public JSONObject state(String owner,String id,long now)throws Exception{synchronized(LOCK){SQLiteDatabase db=getReadableDatabase();try(Cursor c=session(db,owner,id)){if(!c.moveToFirst())return new JSONObject().put("found",false);long active=c.getLong(4);if("active".equals(c.getString(6)))active+=Math.max(0,now-c.getLong(5));JSONObject value=new JSONObject().put("found",true).put("owner",owner).put("activityId",id).put("type",c.getString(2)).put("startedAt",c.getLong(3)).put("activeMilliseconds",active).put("state",c.getString(6));if(!c.isNull(7))value.put("endedAt",c.getLong(7));return value;}}}
    public void transition(String owner,String id,String state,long now)throws Exception{synchronized(LOCK){SQLiteDatabase db=getWritableDatabase();db.beginTransaction();try(Cursor c=session(db,owner,id)){if(!c.moveToFirst())throw new IllegalStateException("Activity session not found.");String previous=c.getString(6);if("active".equals(previous)&&"paused".equals(state)){ContentValues v=new ContentValues();v.put("active_ms",c.getLong(4)+Math.max(0,now-c.getLong(5)));v.putNull("resumed_at");v.put("status","paused");db.update("session",v,"owner=? AND activity_id=?",new String[]{owner,id});}
        else if("paused".equals(previous)&&"active".equals(state)){ContentValues v=new ContentValues();v.put("resumed_at",now);v.put("status","active");db.update("session",v,"owner=? AND activity_id=?",new String[]{owner,id});}
        else if(("active".equals(previous)||"paused".equals(previous))&&"ended".equals(state)){long active=c.getLong(4);if("active".equals(previous))active+=Math.max(0,now-c.getLong(5));ContentValues v=new ContentValues();v.put("active_ms",active);v.putNull("resumed_at");v.put("status","ended");v.put("ended_at",now);db.update("session",v,"owner=? AND activity_id=?",new String[]{owner,id});}
        else if(!previous.equals(state))throw new IllegalStateException("Invalid activity transition.");db.setTransactionSuccessful();}finally{db.endTransaction();}}}
    public void append(String owner,String id,JSONObject point)throws Exception{synchronized(LOCK){SQLiteDatabase db=getWritableDatabase();try(Cursor c=session(db,owner,id)){if(!c.moveToFirst()||!"active".equals(c.getString(6)))return;}ContentValues v=new ContentValues();v.put("owner",owner);v.put("activity_id",id);v.put("recorded_at",point.getLong("time"));v.put("payload",seal(point.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8)));db.insertWithOnConflict("point",null,v,SQLiteDatabase.CONFLICT_IGNORE);}}
    private JSONArray points(String owner,String id,String clause)throws Exception{JSONArray out=new JSONArray();try(Cursor c=getReadableDatabase().rawQuery("SELECT payload FROM point WHERE owner=? AND activity_id=? "+clause+" ORDER BY recorded_at LIMIT 20000",new String[]{owner,id})){while(c.moveToNext())out.put(new JSONObject(new String(open(c.getBlob(0)),java.nio.charset.StandardCharsets.UTF_8)));}return out;}
    public JSONArray points(String owner,String id)throws Exception{synchronized(LOCK){return points(owner,id,"");}}
    public JSONArray pointsAfter(String owner,String id,long after)throws Exception{synchronized(LOCK){JSONArray out=new JSONArray();try(Cursor c=getReadableDatabase().rawQuery("SELECT payload FROM point WHERE owner=? AND activity_id=? AND recorded_at>? ORDER BY recorded_at LIMIT 20000",new String[]{owner,id,String.valueOf(after)})){while(c.moveToNext())out.put(new JSONObject(new String(open(c.getBlob(0)),java.nio.charset.StandardCharsets.UTF_8)));}return out;}}
    public JSONArray pendingPoints(String owner,String id)throws Exception{synchronized(LOCK){return points(owner,id,"AND uploaded=0");}}
    public JSONObject active(String owner,long now)throws Exception{synchronized(LOCK){try(Cursor c=getReadableDatabase().rawQuery("SELECT activity_id FROM session WHERE owner=? AND status IN ('active','paused','ended') ORDER BY started_at DESC LIMIT 1",new String[]{owner})){if(!c.moveToFirst())return new JSONObject().put("found",false);String id=c.getString(0);JSONObject result=state(owner,id,now);result.put("points",points(owner,id,"")).put("pendingPoints",pendingPoints(owner,id));return result;}}}
    public void acknowledge(String owner,String id,JSONArray timestamps)throws Exception{synchronized(LOCK){SQLiteDatabase db=getWritableDatabase();db.beginTransaction();try{ContentValues v=new ContentValues();v.put("uploaded",1);for(int i=0;i<timestamps.length();i++)db.update("point",v,"owner=? AND activity_id=? AND recorded_at=?",new String[]{owner,id,String.valueOf(timestamps.getLong(i))});db.setTransactionSuccessful();}finally{db.endTransaction();}}}
    public void cancel(String owner,String id){synchronized(LOCK){SQLiteDatabase db=getWritableDatabase();db.delete("point","owner=? AND activity_id=?",new String[]{owner,id});db.delete("session","owner=? AND activity_id=?",new String[]{owner,id});}}
}
