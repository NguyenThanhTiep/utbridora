package dev.g7;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import tools.jackson.databind.json.JsonMapper;

/** Binary-safe table/row digests only. No SQL values, session contents or password verifiers are emitted. */
public final class G7Fingerprint {
    public static void main(String[] args) throws Exception {
        String side=args[0];
        OwnedDataSource.configureTls(side);
        var tables=new TreeMap<String,Object>();
        try(var connection=new OwnedDataSource(side,"observer").getConnection()) {
            var names=new ArrayList<String>();
            try(var list=connection.getMetaData().getTables(connection.getCatalog(),null,"%",new String[]{"TABLE"})) {
                while(list.next()) names.add(list.getString("TABLE_NAME"));
            }
            Collections.sort(names);
            for(String table:names) {
                if(!table.matches("[A-Za-z0-9_]+")) throw new IllegalStateException("Unexpected table identifier");
                var rows=new ArrayList<String>();
                try(var query=connection.createStatement();var result=query.executeQuery("SELECT * FROM `"+table+"`")) {
                    var metadata=result.getMetaData();
                    while(result.next()) {
                        var hash=MessageDigest.getInstance("SHA-256");
                        for(int column=1;column<=metadata.getColumnCount();column++) {
                            hash.update(metadata.getColumnName(column).getBytes(StandardCharsets.UTF_8));
                            hash.update(ByteBuffer.allocate(4).putInt(metadata.getColumnType(column)).array());
                            byte[] bytes=result.getBytes(column);
                            hash.update(ByteBuffer.allocate(4).putInt(bytes==null?-1:bytes.length).array());
                            if(bytes!=null) hash.update(bytes);
                        }
                        rows.add(HexFormat.of().formatHex(hash.digest()));
                    }
                }
                Collections.sort(rows);
                var tableHash=MessageDigest.getInstance("SHA-256");
                for(String row:rows) tableHash.update(HexFormat.of().parseHex(row));
                tables.put(table,Map.of("count",rows.size(),"sha256",HexFormat.of().formatHex(tableHash.digest()),"rowDigests",rows));
            }
            System.out.println(JsonMapper.builder().build().writeValueAsString(Map.of("side",side,"schema",connection.getCatalog(),"tables",tables)));
        }
    }
}
