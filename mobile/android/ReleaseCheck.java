package app.cielata.mobile;

import java.io.*;
import java.net.URL;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;

final class ReleaseCheck {
    private static final String ENDPOINT="https://api.github.com/repos/CptZee/Cielata-Mobile/releases/latest";
    static final String PAGE="https://github.com/CptZee/Cielata-Mobile/releases/tag/";
    private static final String VERSION="(?:0|[1-9][0-9]{0,7})";
    static boolean valid(String value){
        return value!=null&&value.matches(VERSION+"\\."+VERSION+"\\."+VERSION);
    }
    private static String baseVersion(String installed){
        return installed==null?null:installed.replaceFirst("-rc\\.[1-9][0-9]{0,7}$","");
    }
    static boolean newer(String next,String current){
        String base=baseVersion(current);
        if(!valid(next)||!valid(base))return false;
        String[] a=next.split("\\."),b=base.split("\\.");
        for(int i=0;i<3;i++){
            int difference=Integer.parseInt(a[i])-Integer.parseInt(b[i]);
            if(difference!=0)return difference>0;
        }
        return !current.equals(base);
    }
    static String parse(JSONObject release,String current)throws Exception{
        String tag=release.getString("tag_name");
        if(release.getBoolean("draft")||release.getBoolean("prerelease")||
           !tag.startsWith("v")||!valid(tag.substring(1))||!valid(baseVersion(current)))throw new IOException();
        JSONArray assets=release.getJSONArray("assets");
        boolean apk=false,checksum=false;
        for(int i=0;i<assets.length();i++){
            JSONObject file=assets.getJSONObject(i);
            if(!"uploaded".equals(file.optString("state"))||file.optLong("size")<=0)continue;
            apk|="Cielata-Android.apk".equals(file.optString("name"));
            checksum|="SHA256SUMS.txt".equals(file.optString("name"));
        }
        if(!apk||!checksum)throw new IOException();
        return newer(tag.substring(1),current)?tag.substring(1):"current";
    }
    static String check(String current)throws Exception{
        HttpsURLConnection c=(HttpsURLConnection)new URL(ENDPOINT).openConnection();
        try{
            c.setInstanceFollowRedirects(false);c.setUseCaches(false);
            c.setConnectTimeout(8000);c.setReadTimeout(12000);
            c.setRequestProperty("User-Agent","Cielata-Mobile");
            c.setRequestProperty("Accept","application/vnd.github+json");
            if(c.getResponseCode()!=200)throw new IOException();
            try(InputStream in=c.getInputStream()){
                ByteArrayOutputStream bytes=new ByteArrayOutputStream();
                byte[] buf=new byte[8192];int n;
                while((n=in.read(buf))!=-1){
                    if(bytes.size()+n>524288)throw new IOException();
                    bytes.write(buf,0,n);
                }
                return parse(new JSONObject(bytes.toString("UTF-8")),current);
            }
        }finally{c.disconnect();}
    }
}
