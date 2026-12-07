package vn.utbridora.auth.modules.cooperation.api;

import java.util.Arrays;
import org.junit.jupiter.api.Test;
import org.springframework.web.bind.annotation.PostMapping;

import static org.junit.jupiter.api.Assertions.assertTrue;

class PlacementEffectiveTimeRouteTest {
    @Test
    void effectiveTimeCommandHasAControllerRoute() {
        assertTrue(Arrays.stream(PlacementController.class.getDeclaredMethods())
                .filter(method -> method.isAnnotationPresent(PostMapping.class))
                .map(method -> method.getAnnotation(PostMapping.class))
                .flatMap(mapping -> Arrays.stream(mapping.value()))
                .anyMatch("/api/v1/placements/{placementId}/effective-time"::equals));
    }
}
