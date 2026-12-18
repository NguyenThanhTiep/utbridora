package vn.utbridora.auth.bootstrap;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;

/** Private hand-off between the Docker import job, backend and readiness probe. */
final class PartnerDemoDockerRuntime {
    private static final Path ROOT=Path.of("/data/partner-demo");
    private PartnerDemoDockerRuntime() {}
    private static boolean enabled(){return "true".equals(System.getenv("PARTNER_DEMO_DOCKER_RUNTIME"));}
    static void imported(String serverUuid)throws IOException {
        if(!enabled())return;
        if(!serverUuid.matches("[0-9a-f-]{36}"))throw new IllegalArgumentException("Invalid demo database identity");
        if(!Files.isDirectory(ROOT)||Files.isSymbolicLink(ROOT))throw new IOException("Private Docker runtime volume required");
        // Replaying the importer must not revoke readiness of a running backend.
        // The backend entrypoint clears its own marker on each backend start.
        Path temporary=Files.createTempFile(ROOT,"scope-",".properties");
        try {
            Files.writeString(temporary,"app.demo.partner.expected-server-uuid="+serverUuid+"\n",StandardCharsets.UTF_8);
            Files.move(temporary,ROOT.resolve("partner-demo.properties"),StandardCopyOption.REPLACE_EXISTING,StandardCopyOption.ATOMIC_MOVE);
        }finally{Files.deleteIfExists(temporary);}
    }
    static void prepared()throws IOException {
        if(enabled())Files.writeString(ROOT.resolve("ready"),PartnerDemoBootstrap.SCOPE+"\n",StandardCharsets.UTF_8);
    }
}
