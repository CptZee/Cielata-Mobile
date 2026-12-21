package app.cielata.mobile;
import org.json.*;
import java.util.*;

final class LibraryMerge {
    static void merge(JSONObject cloud,JSONObject local)throws JSONException{
        for(String name:new String[]{"titles","saved","watched"}){
            JSONArray dest=cloud.getJSONArray(name),src=local.getJSONArray(name);
            Set<String> seen=new HashSet<>();
            for(JSONArray list:new JSONArray[]{dest,src}){
                for(int i=0;i<list.length();i++){
                    String id=name.equals("titles")?list.getJSONObject(i).getString("id"):list.getString(i);
                    if(seen.add(id)&&list==src)dest.put(list.get(i));
                }
            }
        }
        JSONObject progress=cloud.optJSONObject("progress"),changes=local.getJSONObject("progress");
        if(progress==null)progress=new JSONObject();
        Iterator<String> keys=changes.keys();
        while(keys.hasNext()){
            String id=keys.next();
            JSONObject item=changes.getJSONObject(id);
            if(!progress.has(id)||progress.getJSONObject(id).getLong("updated")<item.getLong("updated"))
                progress.put(id,item);
        }
        if(progress.length()>0)cloud.put("progress",progress);
    }
}
