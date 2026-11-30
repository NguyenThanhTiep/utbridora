package vn.utbridora.auth.bootstrap;

import org.flywaydb.core.Flyway;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.transaction.support.TransactionTemplate;

/** Explicit one-shot job for a new, isolated schema. Never boots SMTP/HTTP/workers. */
public final class DatasetImportCli {
    private DatasetImportCli() {}
    public static void main(String[] args)throws Exception {
        var binding=new SyntheticDatasetImporter.EmailBinding(System.getenv().getOrDefault("DATASET_EMAIL_MODE","test"),System.getenv().getOrDefault("DATASET_GMAIL_BASE",""));
        if(args.length==1 && args[0].equals("--preflight")){
            SyntheticDatasetImporter.preflight(required("DEMO_PASSWORD"),binding);
            System.out.println("DATASET_PREFLIGHT_PASS accounts=2080 databaseConnections=0 mailSent=0");return;
        }
        boolean partnerDemo=args.length==1&&args[0].equals("--partner-demo");
        if((args.length!=0&&!partnerDemo) || !"EMPTY_SCHEMA_ONLY_20261128".equals(System.getenv("DATASET_IMPORT_APPROVAL")))throw new IllegalStateException("Explicit empty-schema import scope required");
        SyntheticDatasetImporter.preflight(required("DEMO_PASSWORD"),binding);
        String url=required("DB_URL");
        if(!url.matches("jdbc:mysql://[^/]+/utbridora(?:\\?.*)?"))throw new IllegalArgumentException("Explicit MySQL utbridora target required");
        var ds=new DriverManagerDataSource(url,required("DB_USER"),required("DB_PASSWORD"));var jdbc=new JdbcTemplate(ds);
        // Preflight before Flyway: do not migrate a populated developer/production target.
        int tables=jdbc.queryForObject("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE()",Integer.class);
        if(partnerDemo&&tables!=0&&jdbc.queryForObject("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='partner_demo_scope'",Integer.class)!=1)throw new IllegalStateException("Partner demo cannot adopt an existing database; no write performed");
        // Only a completely empty schema may be migrated by this standalone job.
        // Existing V44 schemas are checked by the loader without running migrations.
        if(tables==0)Flyway.configure().dataSource(ds).locations(migrationLocations(System.getenv().getOrDefault("SPRING_FLYWAY_LOCATIONS","classpath:db/migration"))).cleanDisabled(true).load().migrate();
        var tx=new TransactionTemplate(new DataSourceTransactionManager(ds));
        var result=new SyntheticDatasetImporter(jdbc,tx,ds,new BCryptPasswordEncoder()).load(required("DEMO_PASSWORD"),binding);
        if(result.status().equals("EXISTING_DATABASE_PRESERVED"))throw new IllegalStateException("Target contains existing data; no replacement performed. Use the reviewed backup-and-cutover wrapper");
        if(partnerDemo){
            if(tables==0){jdbc.execute("CREATE TABLE partner_demo_scope(id INT PRIMARY KEY,scope_id VARCHAR(64) NOT NULL,server_uuid VARCHAR(64) NOT NULL,created_at DATETIME(6) NOT NULL)");jdbc.update("INSERT INTO partner_demo_scope VALUES(1,'PARTNER_DEMO_20261130',@@server_uuid,UTC_TIMESTAMP(6))");}
            if(jdbc.queryForObject("SELECT COUNT(*) FROM partner_demo_scope WHERE id=1 AND scope_id='PARTNER_DEMO_20261130' AND server_uuid=@@server_uuid",Integer.class)!=1)throw new IllegalStateException("Partner demo scope does not match server");
            PartnerDemoDockerRuntime.imported(jdbc.queryForObject("SELECT @@server_uuid",String.class));
        }
        System.out.println("DATASET_IMPORT_RESULT status="+result.status()+" accounts="+result.accounts()+" rows="+result.rows()+" mailSent=0");
    }
    static String[] migrationLocations(String configured){
        String[] locations=configured.split(",",-1);
        for(int i=0;i<locations.length;i++){
            locations[i]=locations[i].trim();
            if(!locations[i].matches("classpath:db/[A-Za-z0-9_/-]+") || locations[i].contains(".."))
                throw new IllegalArgumentException("Importer requires bundled classpath database migrations");
        }
        return locations;
    }
    private static String required(String key){String s=System.getenv(key);if(s==null || s.isBlank())throw new IllegalArgumentException("Missing "+key);return s;}
}
