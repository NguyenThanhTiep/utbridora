package vn.utbridora.auth;

import java.net.http.HttpResponse;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.ApplicationContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import tools.jackson.databind.JsonNode;

@SpringBootTest(
    webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = {
        "app.bootstrap.admin.email=",
        "app.bootstrap.admin.password=",
        "app.t5.placement-delivery.enabled=false",
        "app.t3.week3.http.enabled=true",
        "app.t3.case-closure-delivery.enabled=false"
    }
)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
abstract class Qa08IntegrationFixture {

    @Autowired
    ApplicationContext context;

    @LocalServerPort
    int port;

    T3OperationsIT f;

    @DynamicPropertySource
    static void qa08Database(DynamicPropertyRegistry registry) {
        T3OperationsIT.db(registry);
    }

    @BeforeAll
    void qa08InitializeFixture() {

        f = new T3OperationsIT();

        context.getAutowireCapableBeanFactory()
                .autowireBean(f);

        f.port = port;

        f.hash();
    }

    @BeforeEach
    void qa08PrepareData() {

        f.fixture();
    }

    protected JsonNode expect(
            HttpResponse<String> response,
            int expectedStatus
    ) {

        assertEquals(
                expectedStatus,
                response.statusCode(),
                response.body()
        );

        return f.json.readTree(response.body());
    }

    protected void rejection(
            HttpResponse<String> response,
            int expectedStatus,
            String expectedCode
    ) {

        var data = expect(response, expectedStatus);

        assertEquals(
                expectedCode,
                data.get("errorCode").asString()
        );
    }

    protected List<String> values(
            JsonNode content,
            String field
    ) {

        assertTrue(
                content.isArray(),
                "Expected JSON array"
        );

        List<String> result = new ArrayList<>();

        for (int i = 0; i < content.size(); i++) {

            result.add(
                    content.get(i)
                            .get(field)
                            .asString()
            );
        }

        return result;
    }
}