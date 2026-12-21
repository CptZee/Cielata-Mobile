package app.cielata.mobile;

import java.io.*;
import java.net.HttpURLConnection;

// A partial file is reusable only with the same strong validator and exact byte range.
final class VideoTransfer {
    final File part, meta;
    final String id;
    volatile boolean stopped;
    volatile int percent;
    long budget=-1;
    String failure="failed";
    VideoTransfer(File root,String id){
        this.id=id;
        part=new File(root,id+".part");
        meta=new File(root,id+".resume");
    }
    private String tag;
    private long size;
    private String extension;

    long offset(){
        try(DataInputStream in=new DataInputStream(new FileInputStream(meta))){
            tag=in.readUTF();size=in.readLong();extension=in.readUTF();
            long n=part.length();
            if(strong(tag)&&n>0&&n<size){
                percent=(int)(100.0*n/size);
                return n;
            }
        }catch(IOException ignored){}
        return 0;
    }
    static boolean strong(String s){
        return s!=null && s.length()<=1024 && s.matches("\"[!#-~]*\"");
    }
    void copy(HttpURLConnection c)throws IOException{
        long start=offset();
        c.setInstanceFollowRedirects(false);
        c.setUseCaches(false);c.setConnectTimeout(8000);c.setReadTimeout(16000);
        c.setRequestProperty("Accept-Encoding","identity");
        if(start>0){
            c.setRequestProperty("Range","bytes="+start+"-");
            c.setRequestProperty("If-Range",tag);
        }
        int status=c.getResponseCode();
        if(status==401||status==403||status==404||status==410){
            failure="expired";throw new IOException();
        }
        String mime=String.valueOf(c.getContentType()).split(";")[0].trim();
        String ext="video/webm".equalsIgnoreCase(mime)?".webm":
                   "video/mp4".equalsIgnoreCase(mime)?".mp4":null;
        long length=c.getContentLengthLong();
        String validator=c.getHeaderField("ETag");
        if(stopped||ext==null||length<=0)throw new IOException();
        if(status==206 && start>0){
            String range="bytes "+start+"-"+(size-1)+"/"+size;
            if(!tag.equals(validator)||!ext.equals(extension)||length!=size-start||
               !range.equals(c.getHeaderField("Content-Range")))throw new IOException();
        }else if(status==200){
            start=0;size=length;percent=0;
        }else throw new IOException();
        if(budget>=0&&size>budget){failure="limit";throw new IOException();}
        long reusable=start==0?part.length():0;
        if(length-reusable>part.getParentFile().getUsableSpace()-268435456L){
            failure="storage";throw new IOException();
        }
        try(InputStream in=c.getInputStream();FileOutputStream out=new FileOutputStream(part,start>0)){
            if(start==0){
                try(DataOutputStream m=new DataOutputStream(new FileOutputStream(meta))){
                    m.writeUTF(strong(validator)?validator:"");m.writeLong(size);m.writeUTF(ext);
                }
            }
            byte[] buffer=new byte[65536];
            long n=start;
            while(n<size){
                if(stopped)throw new InterruptedIOException();
                int count=in.read(buffer,0,(int)Math.min(buffer.length,size-n));
                if(count<0)throw new EOFException();
                out.write(buffer,0,count);n+=count;percent=(int)(100.0*n/size);
            }
            if(in.read()!=-1)throw new IOException();
        }
        if(stopped||!part.renameTo(new File(part.getParentFile(),id+ext)))throw new IOException();
        meta.delete();
    }
}
