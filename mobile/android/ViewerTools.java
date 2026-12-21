package app.cielata.mobile;

import android.app.*;
import android.os.Build;
import android.webkit.*;
import com.google.mlkit.nl.translate.*;
import com.google.mlkit.common.model.DownloadConditions;
import org.json.*;

final class ViewerTools {
    private final MainActivity activity;
    private final WebView web;
    private Translator current;
    private String pending;
    private long when;
    ViewerTools(MainActivity a,WebView w){activity=a;web=w;}
    @JavascriptInterface public void remind(String key,long date){
        if(!key.matches("[a-f0-9-]{36}")||date<0)return;
        activity.runOnUiThread(()->{
            if(activity.isDestroyed())return;
            if(date==0){ReleaseReminder.schedule(activity,key,0);return;}
            if(Build.VERSION.SDK_INT>=33&&activity.checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=0){
                pending=key;when=date;
                activity.requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},94);
            }else schedule(key,date);
        });
    }
    void permission(){
        if(pending!=null){schedule(pending,when);pending=null;}
    }
    private void schedule(String key,long date){
        if(!ReleaseReminder.allowed(activity)){notifyResult(key,"false");return;}
        try{
            com.google.common.util.concurrent.ListenableFuture<?> queued=ReleaseReminder.schedule(activity,key,date).getResult();
            queued.addListener(()->{
                try{queued.get();notifyResult(key,"true");}
                catch(Exception e){notifyResult(key,"null");}
            },activity::runOnUiThread);
        }catch(RuntimeException e){notifyResult(key,"null");}
    }
    private void notifyResult(String key,String result){
        if(!activity.isDestroyed())web.evaluateJavascript("window.reminderResult('"+key+"',"+result+")",null);
    }
    @JavascriptInterface public void cancelTranslation(){activity.runOnUiThread(this::stop);}
    void stop(){if(current!=null){current.close();current=null;}}
    private void send(int id,JSONArray result){
        if(!activity.isDestroyed())web.evaluateJavascript("window.translationResult("+id+","+
            (result==null?"null":JSONObject.quote(result.toString()).replace("\u2028","\\u2028").replace("\u2029","\\u2029"))+")",null);
    }
    @JavascriptInterface public void translate(int id,String from,String to,String input){
        activity.runOnUiThread(()->{
            stop();
            try{
                if(input.length()>500000||from.equals(to)||TranslateLanguage.fromLanguageTag(from)==null||
                   TranslateLanguage.fromLanguageTag(to)==null)throw new IllegalArgumentException();
                JSONArray lines=new JSONArray(input);
                if(lines.length()>5000)throw new IllegalArgumentException();
                Translator client=Translation.getClient(new TranslatorOptions.Builder().setSourceLanguage(from).setTargetLanguage(to).build());
                current=client;
                client.downloadModelIfNeeded(new DownloadConditions.Builder().requireWifi().build())
                    .addOnSuccessListener(v->step(id,client,lines,new JSONArray()))
                    .addOnFailureListener(e->{if(client==current){stop();send(id,null);}});
            }catch(Exception e){stop();send(id,null);}
        });
    }
    private void step(int id,Translator client,JSONArray lines,JSONArray output){
        if(current!=client)return;
        if(output.length()==lines.length()){stop();send(id,output);return;}
        client.translate(lines.optString(output.length()))
            .addOnSuccessListener(text->{output.put(text);step(id,client,lines,output);})
            .addOnFailureListener(e->{if(client==current){stop();send(id,null);}});
    }
}
