package dev.g7;

import java.nio.file.*;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import tools.jackson.databind.json.JsonMapper;

/** Explicit local setup command. No secrets or verifiers are printed. */
public final class G7MaterialTool {
    public static void main(String[] args) throws Exception {
        Path root = Path.of(args[0]).toRealPath();
        Path input = root.resolve("credentials.json"), output = root.resolve("verifiers.properties");
        if (Files.isSymbolicLink(input) || Files.exists(output)) throw new IllegalStateException("Protected fresh input required");
        var json = JsonMapper.builder().build().readTree(Files.readAllBytes(input));
        var encoder = new BCryptPasswordEncoder(12);
        var result = new StringBuilder();
        for (String field : new String[]{"studentPassword", "mentorPassword", "gatewayToken", "builderToken", "operatorPassword"}) {
            String password = json.path(field).asString();
            if (password == null || password.length() < 24) throw new IllegalStateException("Invalid setup material");
            result.append(field).append('=').append(encoder.encode(password)).append('\n');
        }
        Files.writeString(output, result, StandardOpenOption.CREATE_NEW);
        System.out.println("G7 BCrypt verifiers written to protected material directory");
    }
}
