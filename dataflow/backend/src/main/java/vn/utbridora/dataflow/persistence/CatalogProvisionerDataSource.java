package vn.utbridora.dataflow.persistence;

import org.springframework.jdbc.datasource.DriverManagerDataSource;
import java.sql.*;import java.util.*;

/** Provisioner account on the unchanged production target allowlist. No migration/bootstrap capability. */
public final class CatalogProvisionerDataSource extends DriverManagerDataSource {
    private final DataflowDatabaseTarget target;private final String password;
    public CatalogProvisionerDataSource(DataflowDatabaseTarget target,String password){this.target=Objects.requireNonNull(target);if(password==null||password.isBlank())throw new IllegalArgumentException("Explicit provisioner credential required");this.password=password;super.setUrl(target.jdbcUrl());super.setUsername("df_provisioner");super.setPassword(password);}
    @Override protected Connection getConnectionFromDriver(Properties properties)throws SQLException{
        if(properties.size()!=2||!"df_provisioner".equals(properties.getProperty("user"))||!password.equals(properties.getProperty("password"))||!target.jdbcUrl().equals(getUrl())||!"df_provisioner".equals(getUsername())||!password.equals(getPassword()))throw rejected();
        Connection connection=null;try{
            connection=super.getConnectionFromDriver(properties);
            try(var query=connection.prepareStatement("SELECT @@server_uuid,DATABASE(),CURRENT_USER(),@@port");var row=query.executeQuery()){
                if(!row.next()||!target.serverUuid().toString().equals(row.getString(1))||!target.schema().equals(row.getString(2))||!"df_provisioner@%".equals(row.getString(3))||row.getInt(4)!=3306)throw rejected();
            }
            try(var query=connection.prepareStatement("SHOW SESSION STATUS LIKE 'Ssl_cipher'");var row=query.executeQuery()){if(!row.next()||row.getString(2)==null||row.getString(2).isBlank())throw rejected();}
            return connection;
        }catch(SQLException failure){if(connection!=null)try{connection.close();}catch(SQLException close){failure.addSuppressed(close);}throw rejected();}
    }
    private static SQLException rejected(){return new SQLNonTransientConnectionException("Provisioner target, credential or TLS unavailable","08004");}
}
