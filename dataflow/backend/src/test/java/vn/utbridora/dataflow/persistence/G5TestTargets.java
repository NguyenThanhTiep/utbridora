package vn.utbridora.dataflow.persistence;

import java.nio.file.Path;
import javax.sql.DataSource;
import java.util.function.BiFunction;

/** Explicit test-only dispatcher. Original G5/G4 target constructors keep their original guards. */
public final class G5TestTargets {
    private G5TestTargets() {}
    public static final class Target {
        public final Path root;
        public final G5TestTarget.Role role;
        private final BiFunction<String,String,DataSource> sources;
        Target(Path root,G5TestTarget.Role role,BiFunction<String,String,DataSource> sources){this.root=root;this.role=role;this.sources=sources;}
        public DataSource source(String account,String password){return sources.apply(account,password);}
    }
    public static Target environment(G5TestTarget.Role role)throws Exception {
        if(System.getenv("DF_G5_R1_RESOURCE_APPROVED")!=null){
            var target=G5R1TestTarget.environment(G5R1TestTarget.Role.valueOf(role.name()));
            return new Target(target.root,role,target::source);
        }
        var target=G5TestTarget.environment(role);
        return new Target(target.root,role,target::source);
    }
}
