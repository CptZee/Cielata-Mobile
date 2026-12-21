package app.cielata.mobile;

import android.content.*;
import androidx.work.*;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.TimeUnit;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;

public final class LibraryWorker extends Worker {
    private static final String JOB="cielata.library";
    private static SharedPreferences store(Context c){return c.getSharedPreferences(JOB,Context.MODE_PRIVATE);}
    public LibraryWorker(Context c,WorkerParameters args){super(c,args);}
    static boolean enabled(Context c){return store(c).contains("session");}
    static synchronized String session(Context c,String profile){
        SharedPreferences s=store(c);
        if(!profile.equals(s.getString("profile",null)))return null;
        String token=Providers.decrypt("worker:token:"+profile,s.getString("session",""));
        return token.isEmpty()?null:token;
    }
    static synchronized void disable(Context c){
        if(!enabled(c))return;
        store(c).edit().clear().commit();
        WorkManager.getInstance(c).cancelAllWorkByTag(JOB);
    }
    static String status(Context c,String profile){
        SharedPreferences s=store(c);
        if(!profile.equals(s.getString("profile",null)))return "";
        return s.getLong("last",0)+":"+s.getBoolean("wifi",false)+":"+s.getString("state","queued");
    }
    private static Constraints constraints(SharedPreferences s){
        return new Constraints.Builder().setRequiredNetworkType(s.getBoolean("wifi",false)?
            NetworkType.UNMETERED:NetworkType.CONNECTED).build();
    }
    static synchronized boolean enable(Context c,String profile,String token,String snapshot,boolean wifi){
        if(profile.isEmpty()||profile.length()>150||snapshot.length()>2097152)return false;
        String secret=Providers.encrypt("worker:token:"+profile,token);
        String copy=Providers.encrypt("worker:data:"+profile,snapshot);
        if(secret.isEmpty()||copy.isEmpty())return false;
        disable(c);
        SharedPreferences s=store(c);
        String generation=UUID.randomUUID().toString();
        if(!s.edit().putString("session",secret).putString("profile",profile).putString("generation",generation)
            .putString("copy",copy).putBoolean("wifi",wifi).commit())return false;
        WorkManager.getInstance(c).enqueueUniquePeriodicWork(JOB,ExistingPeriodicWorkPolicy.CANCEL_AND_REENQUEUE,
            new PeriodicWorkRequest.Builder(LibraryWorker.class,30,TimeUnit.MINUTES)
                .addTag(JOB).setConstraints(constraints(s)).setInputData(input(generation)).build());
        return true;
    }
    private static Data input(String generation){return new Data.Builder().putString("generation",generation).build();}
    static synchronized boolean queue(Context c,String profile,String snapshot,boolean now){
        SharedPreferences s=store(c);
        if(!profile.equals(s.getString("profile",null))||snapshot.length()>2097152)return false;
        String copy=Providers.encrypt("worker:data:"+profile,snapshot);
        if(copy.isEmpty()||!s.edit().putString("copy",copy).putString("state","queued").commit())return false;
        WorkManager.getInstance(c).enqueueUniqueWork(JOB+".change",now?ExistingWorkPolicy.REPLACE:ExistingWorkPolicy.KEEP,
            new OneTimeWorkRequest.Builder(LibraryWorker.class).addTag(JOB).setConstraints(constraints(s))
                .setInputData(input(s.getString("generation",""))).setInitialDelay(now?0:15,TimeUnit.SECONDS).build());
        return true;
    }
    private boolean valid(){
        String generation=getInputData().getString("generation");
        return !isStopped()&&generation!=null&&generation.equals(store(getApplicationContext()).getString("generation",null));
    }
    private static class Expired extends IOException {}
    private JSONObject exchange(String token,JSONObject data)throws Exception{
        if(!valid())throw new IOException();
        HttpsURLConnection conn=(HttpsURLConnection)new URL(Account.API).openConnection();
        try{
            conn.setInstanceFollowRedirects(false);conn.setUseCaches(false);
            conn.setConnectTimeout(8000);conn.setReadTimeout(16000);
            conn.setRequestProperty("Authorization","Bearer "+token);
            if(data!=null){
                conn.setRequestMethod("PUT");conn.setDoOutput(true);
                conn.setRequestProperty("Idempotency-Key",UUID.randomUUID().toString().replace("-",""));
                conn.setRequestProperty("Content-Type","application/json");
                byte[] bytes=data.toString().getBytes(StandardCharsets.UTF_8);
                if(bytes.length>2097152)throw new IOException();
                conn.setFixedLengthStreamingMode(bytes.length);
                try(OutputStream out=conn.getOutputStream()){if(valid())out.write(bytes);}
            }
            int code=conn.getResponseCode();
            if(code==401)throw new Expired();
            if(code==409&&data!=null)throw new Conflict();
            if(code<200||code>=300)throw new IOException();
            if(data!=null)return null;
            try(InputStream in=conn.getInputStream()){
                ByteArrayOutputStream bytes=new ByteArrayOutputStream();
                byte[] buf=new byte[8192];int n;
                while((n=in.read(buf))!=-1){
                    if(bytes.size()+n>4194304)throw new IOException();
                    bytes.write(buf,0,n);
                }
                return new JSONObject(bytes.toString("UTF-8"));
            }
        }finally{conn.disconnect();}
    }
    static final class Conflict extends IOException {}
    interface Exchange { JSONObject send(JSONObject data)throws Exception; }
    static JSONObject reconcile(JSONObject local,Exchange request)throws Exception{
        for(int attempt=0;;attempt++){
            JSONObject remote=request.send(null);
            JSONObject cloud=remote.getJSONObject("snapshot");
            String before=cloud.toString();
            LibraryMerge.merge(cloud,local);
            if(before.equals(cloud.toString()))return cloud;
            try{
                request.send(new JSONObject().put("snapshot",cloud).put("revision",remote.getLong("revision")));
                return cloud;
            }catch(Conflict e){
                if(attempt>0)throw e;
            }
        }
    }
    @Override public Result doWork(){
        Context c=getApplicationContext();
        SharedPreferences s=store(c);
        if(!valid())return Result.success();
        String profile=s.getString("profile","");
        try{
            String token=session(c,profile);
            if(token==null)throw new Expired();

            String copy=s.getString("copy","");
            JSONObject local=new JSONObject(Providers.decrypt("worker:data:"+profile,copy));
            JSONObject cloud=reconcile(local,data->{
                if(!copy.equals(s.getString("copy","")))throw new IOException();
                return exchange(token,data);
            });
            synchronized(LibraryWorker.class){
                if(valid()){
                    if(!copy.equals(s.getString("copy","")))return Result.retry();
                    String result=Providers.encrypt("worker:result:"+profile,cloud.toString());
                    if(result.isEmpty())throw new IOException();
                    s.edit().putString("result",result).putString("state","synced").putLong("last",System.currentTimeMillis()).commit();
                }
            }
            return Result.success();
        }catch(Expired e){
            synchronized(LibraryWorker.class){if(valid())disable(c);}
            return Result.success();
        }catch(Exception e){
            synchronized(LibraryWorker.class){
                if(!valid())return Result.success();
                String state=e instanceof Conflict?"waiting for another device":"delayed";
                s.edit().putString("state",state).apply();
            }
            return getRunAttemptCount()<4?Result.retry():Result.success();
        }
    }
    static synchronized String result(Context c,String profile){
        SharedPreferences s=store(c);
        if(!profile.equals(s.getString("profile",null)))return "";
        return Providers.decrypt("worker:result:"+profile,s.getString("result",""));
    }
}
