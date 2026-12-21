package app.cielata.mobile;
import java.net.InetAddress;
import java.io.IOException;
class EndpointTest {
    public static void main(String[] args) throws Exception {
        Endpoint.parse("https://provider.example/config/manifest.json",false);
        Endpoint.parse("https://provider.example/stream/series/tt1:1:1.json",false);
        Endpoint.parse("https://video.example/sample.mp4?key=sample",true);
        for(String url:new String[]{"http://provider.example/manifest.json","https://user@provider.example/manifest.json",
                "https://localhost/manifest.json","https://provider.example:8443/manifest.json",
                "https://127.0.0.1/manifest.json","https://example.local/manifest.json","https://provider.example/bad"}){
            try {Endpoint.parse(url,false);throw new AssertionError(url);}catch(IOException expected){}
        }
        for(String address:new String[]{"127.0.0.1","192.168.0.1","169.254.1.1","172.20.1.1","10.1.1.1","::1","fc00::1"}){
            try{Endpoint.check(InetAddress.getByName(address));throw new AssertionError(address);}catch(IOException expected){}
        }
        java.util.List<String> prompts=new java.util.ArrayList<>();
        AdaptiveHosts hosts=new AdaptiveHosts("video.example",(host,answer)->{
            prompts.add(host);answer.complete(host.equals("cdn.example"));
        });
        hosts.check("https://video.example/master.m3u8");
        hosts.check("https://CDN.example/first.ts?private=1");
        hosts.check("https://cdn.example/second.ts");
        for(String raw:new String[]{"https://other.example/audio","https://other.example/retry",
                "http://cdn.example/insecure","https://cdn.example:8000/port","https://127.0.0.1/file"}){
            try{hosts.check(raw);throw new AssertionError("Unapproved request");}catch(IOException expected){}
        }
        if(!prompts.equals(java.util.Arrays.asList("cdn.example","other.example")))throw new AssertionError(prompts);
        hosts.close();
        try{hosts.check("https://cdn.example/third");throw new AssertionError("Expired approval");}catch(IOException expected){}
        java.util.concurrent.CountDownLatch waiting=new java.util.concurrent.CountDownLatch(1);
        AdaptiveHosts next=new AdaptiveHosts("video.example",(host,answer)->waiting.countDown());
        java.util.concurrent.CompletableFuture<Boolean> load=java.util.concurrent.CompletableFuture.supplyAsync(()->{
            try{next.check("https://cdn.example/audio");return true;}catch(IOException expected){return false;}
        });
        if(!waiting.await(2,java.util.concurrent.TimeUnit.SECONDS))throw new AssertionError("Approval reused");
        next.close();
        if(load.get(2,java.util.concurrent.TimeUnit.SECONDS))throw new AssertionError("Cancelled load");
        System.out.println("Endpoint checks, media host approval, denial and session cancellation passed");
    }
}
