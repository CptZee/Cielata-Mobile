package app.cielata.mobile;
import java.net.*;
import java.io.*;
import java.nio.file.*;
import java.util.Arrays;

public class VideoTransferTest {
    static class Reply extends HttpURLConnection {
        byte[] body;
        String tag="\"one\"",range="bytes 3-5/6";
        Reply(int status,String data)throws Exception{
            super(new URL("https://fixture.invalid"));responseCode=status;body=data.getBytes("UTF-8");
        }
        public void connect(){}
        public boolean usingProxy(){return false;}
        public void disconnect(){}
        public int getResponseCode(){return responseCode;}
        public long getContentLengthLong(){return responseCode==200?6:3;}
        public String getContentType(){return "video/mp4";}
        public String getHeaderField(String key){return key.equals("ETag")?tag:range;}
        public InputStream getInputStream(){return new ByteArrayInputStream(body);}
    }
    static void reject(VideoTransfer t,Reply r)throws Exception{
        try{t.copy(r);throw new AssertionError("accepted invalid response");}
        catch(IOException expected){}
    }
    public static void main(String[] args)throws Exception{
        File root=Files.createTempDirectory(Paths.get("target/mobile"),"transfer").toFile();
        VideoTransfer limited=new VideoTransfer(root,"limited");
        limited.budget=5;
        reject(limited,new Reply(200,"abcdef"));
        if(!limited.failure.equals("limit")||limited.part.exists())throw new AssertionError("budget");
        reject(limited,new Reply(403,""));
        if(!limited.failure.equals("expired"))throw new AssertionError("expired link");
        for(String mode:new String[]{"resume","restart","weak"}){
            VideoTransfer task=new VideoTransfer(root,mode);
            Reply first=new Reply(200,"abc");
            if(mode.equals("weak"))first.tag="W/\"one\"";
            reject(task,first);
            task=new VideoTransfer(root,mode);
            if(task.offset()!=(mode.equals("weak")?0:3))throw new AssertionError("offset");
            if(task.percent!=(mode.equals("weak")?0:50))throw new AssertionError("restored progress");
            Reply bad=new Reply(206,"def");bad.range="bytes 0-2/6";reject(task,bad);
            bad.range="bytes 3-5/6";bad.tag="\"two\"";reject(task,bad);
            task.budget=4;
            reject(task,new Reply(200,"abcdef"));
            if(!task.failure.equals("limit")||task.part.length()!=3)throw new AssertionError("kept partial");
            task.budget=6;
            boolean resume=mode.equals("resume");
            Reply good=resume?new Reply(206,"def"):new Reply(200,"uvwxyz");
            task.copy(good);
            if(resume&&(!"bytes=3-".equals(good.getRequestProperty("Range"))||
                        !"\"one\"".equals(good.getRequestProperty("If-Range"))))throw new AssertionError("headers");
            byte[] actual=Files.readAllBytes(new File(root,mode+".mp4").toPath());
            if(!Arrays.equals(actual,(resume?"abcdef":"uvwxyz").getBytes("UTF-8"))||
               task.part.exists()||task.meta.exists())throw new AssertionError("content");
        }
        System.out.println("Interrupted downloads, validators, byte ranges and full restarts passed");
    }
}
