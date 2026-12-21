package app.cielata.mobile;

import java.io.IOException;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.*;

// One instance per player. Only Media3 loader threads wait for consent.
final class AdaptiveHosts {
    interface Prompt { void ask(String host,CompletableFuture<Boolean> answer); }
    private final String origin;
    private final Prompt prompt;
    private final Map<String,Boolean> decisions=new HashMap<>();
    private volatile CompletableFuture<Boolean> pending;
    private volatile boolean closed;

    AdaptiveHosts(String origin,Prompt prompt){
        this.origin=origin;
        this.prompt=prompt;
    }

    void check(String raw)throws IOException{
        String host;
        try{host=Endpoint.parse(raw,true).getHost().toLowerCase(Locale.ROOT);}
        catch(Exception e){throw new IOException("Invalid media address");}
        if(!origin.equalsIgnoreCase(host)&&!approved(host))throw new IOException("Media host not approved");
        if(closed)throw new IOException("Playback ended");
    }

    // Serialize prompts for parallel audio, video and subtitle loaders.
    private synchronized boolean approved(String host){
        if(closed)return false;
        Boolean cached=decisions.get(host);
        if(cached!=null)return cached;
        if(decisions.size()>=8)return false;
        CompletableFuture<Boolean> answer=new CompletableFuture<>();
        pending=answer;
        boolean allow=false;
        try{
            if(!closed){
                prompt.ask(host,answer);
                allow=answer.get(45,TimeUnit.SECONDS);
            }
        }catch(InterruptedException e){Thread.currentThread().interrupt();}
        catch(ExecutionException|TimeoutException ignored){}
        finally{
            answer.complete(false);
            pending=null;
        }
        decisions.put(host,allow);
        return allow;
    }

    void close(){
        closed=true;
        cancelPrompt();
    }
    void cancelPrompt(){
        CompletableFuture<Boolean> answer=pending;
        if(answer!=null)answer.complete(false);
    }
}
