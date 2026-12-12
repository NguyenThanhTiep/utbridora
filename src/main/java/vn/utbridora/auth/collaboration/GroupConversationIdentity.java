package vn.utbridora.auth.collaboration;

import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;

@Component
public class GroupConversationIdentity {
    private final NamedParameterJdbcTemplate jdbc;
    private final GroupConversationOwner owners;

    public GroupConversationIdentity(NamedParameterJdbcTemplate jdbc, GroupConversationOwner owners) {
        this.jdbc = jdbc;
        this.owners = owners;
    }

    public Map<String, String> labels(Authentication auth, GroupConversationOwner.Access access, Set<String> requested) {
        if (!access.ownerType().equals("GROUP")) {
            return owners.adapter(access.ownerType()).labels(auth, access, requested);
        }

        var currentIds = access.members().stream()
                .map(GroupConversationOwner.Member::userId)
                .filter(requested::contains)
                .toList();
        if (currentIds.isEmpty()) return Map.of();

        return jdbc.query("SELECT id, display_name FROM users WHERE id IN (:ids)", Map.of("ids", currentIds), rows -> {
            var labels = new HashMap<String, String>();
            while (rows.next()) {
                var name = rows.getString("display_name");
                if (name != null && !name.isBlank()) labels.put(rows.getString("id"), name.strip());
            }
            return labels;
        });
    }
}
