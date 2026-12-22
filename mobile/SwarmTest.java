package app.cielata.mobile;
import org.libtorrent4j.*;
import org.libtorrent4j.swig.settings_pack;
import java.io.*;
import java.nio.file.*;
import java.util.*;
import java.security.*;

public class SwarmTest {
 public static void main(String[] args)throws Exception{
    File root=Files.createTempDirectory("cielata-test").toFile();
    Swarm s=new Swarm(root,"fixture");
    try{
      s.dir.mkdir();
      byte[] data=new byte[110000];
      new Random(17).nextBytes(data);
      Files.write(new File(s.dir,"sample.mp4").toPath(),data);
      ByteArrayOutputStream out=new ByteArrayOutputStream();
      out.write("d4:infod6:lengthi110000e4:name10:sample.mp412:piece lengthi16384e6:pieces140:".getBytes("US-ASCII"));
      for(int i=0;i<data.length;i+=16384)out.write(MessageDigest.getInstance("SHA-1").digest(Arrays.copyOfRange(data,i,Math.min(data.length,i+16384))));
      out.write("ee".getBytes("US-ASCII"));
      String hash=Swarm.publicInfo(out.toByteArray()).infoHash().toHex();
      Swarm local=new Swarm(root,"metadata");
      try{
        ByteArrayOutputStream tagged=new ByteArrayOutputStream();
        tagged.write("d8:announce23:https://example.org/abc".getBytes("US-ASCII"));
        tagged.write(out.toByteArray(),1,out.size()-1);
        if(!hash.equals(local.loadFile(tagged.toByteArray())))throw new AssertionError("Info hash changed");
        local.connect(hash,1);
        if(!local.handle.trackers().isEmpty()||!local.choices().containsKey(0))throw new AssertionError("Offline metadata");
        System.out.println("File metadata available without peers, trackers stripped");
      }finally{local.shutdown();}
      s.info=new TorrentInfo(out.toByteArray());
      SettingsPack sp=new SettingsPack();
      sp.setEnableDht(false);sp.setEnableLsd(false);sp.listenInterfaces("127.0.0.1:0");
      sp.setBoolean(settings_pack.bool_types.enable_upnp.swigValue(),false);
      sp.setBoolean(settings_pack.bool_types.enable_natpmp.swigValue(),false);
      s.manager=new SessionManager();s.manager.start(new SessionParams(sp));
      s.manager.download(s.info,s.dir);
      for(int i=0;i<100;i++){
        s.handle=s.manager.find(Sha1Hash.parseHex(hash));
        if(s.handle!=null&&s.handle.havePiece(6))break;
        Thread.sleep(100);
      }
      if(s.handle==null||!s.handle.havePiece(6))throw new AssertionError("Local piece verification");
      Swarm client=new Swarm(root,"peer");
      try{
        // Piece verification and listener startup complete independently.
        int port=0;
        for(int i=0;i<100&&port==0;i++){
          port=s.manager.swig().listen_port();
          if(port==0)Thread.sleep(100);
        }
        if(port<=0)throw new AssertionError("No loopback listener after 10 seconds, port="+port);
        client.connect(hash,port);
        client.select(0);
        try(InputStream stream=client.stream(0,data.length-1)){
          if(!Arrays.equals(data,stream.readAllBytes()))throw new AssertionError("Peer data");
        }
        System.out.println("Loopback magnet metadata and peer transfer passed");
      }finally{client.shutdown();}
      s.select(0);
      for(int start:new int[]{90000,12,0,16384}){
        try(InputStream input=s.stream(start,100001)){
          if(!Arrays.equals(input.readAllBytes(),Arrays.copyOfRange(data,start,100002)))throw new AssertionError("Seek");
        }
      }
      s.stopped=true;
      try{ s.stream(0,2).read();throw new AssertionError("Stopped"); }catch(IOException expected){}
      System.out.println("Local libtorrent metadata, piece verification, seek ranges and cancellation passed");
    }finally{s.shutdown();root.delete();}
 }
}