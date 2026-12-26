package vn.utbridora.auth.bootstrap;

import java.lang.reflect.Constructor;
import java.time.Clock;
import java.util.List;
import java.util.Map;
import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.files.FileScanService;
import vn.utbridora.auth.files.FileScanner;
import vn.utbridora.auth.files.FileService;
import vn.utbridora.auth.files.FileStorage;
import vn.utbridora.auth.onboarding.OnboardingIdentity;
import vn.utbridora.auth.onboarding.OrganizationApplications;
import vn.utbridora.auth.onboarding.OrganizationReview;
import vn.utbridora.auth.partner.PartnerConnections;
import vn.utbridora.auth.partner.PartnerProfiles;
import vn.utbridora.auth.tokens.ActivationMailCipher;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;

class BootstrapRecordsUnitTest {

    @Test
    void partnerDemoBootstrapWireAssignsAllDependencies() {
        var bootstrap = new PartnerDemoBootstrap();
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        DataSource ds = mock(DataSource.class);
        AuthorizationPolicy core = mock(AuthorizationPolicy.class);
        OnboardingIdentity identity = mock(OnboardingIdentity.class);
        ActivationMailCipher cipher = mock(ActivationMailCipher.class);
        OrganizationApplications apps = mock(OrganizationApplications.class);
        OrganizationReview review = mock(OrganizationReview.class);
        PartnerProfiles profiles = mock(PartnerProfiles.class);
        PartnerConnections connections = mock(PartnerConnections.class);
        FileService files = mock(FileService.class);
        FileScanService scans = mock(FileScanService.class);
        FileStorage storage = mock(FileStorage.class);
        FileScanner scanner = mock(FileScanner.class);
        Clock clock = Clock.systemUTC();

        bootstrap.wire(jdbc, ds, core, identity, cipher, apps, review, profiles, connections, files, scans, storage, scanner, clock);
        assertSame(jdbc, bootstrap.jdbc);
        assertSame(clock, bootstrap.clock);
        assertSame(connections, bootstrap.connections);
    }

    @Test
    void partnerDemoMediaUploadEqualsHashCodeAndToString() {
        var u1 = new PartnerDemoMedia.Upload("a.png", "image/png", new byte[]{1, 2, 3});
        var u2 = new PartnerDemoMedia.Upload("a.png", "image/png", new byte[]{1, 2, 3});
        assertEquals(u1, u2);
        assertEquals(u1.hashCode(), u2.hashCode());
        assertTrue(u1.toString().contains("3B"));
        assertNotEquals(u1, "other");
        assertNotEquals(u1, new PartnerDemoMedia.Upload("b.png", "image/png", new byte[]{1, 2, 3}));
        assertNotEquals(u1, new PartnerDemoMedia.Upload("a.png", "image/jpeg", new byte[]{1, 2, 3}));
        assertNotEquals(u1, new PartnerDemoMedia.Upload("a.png", "image/png", new byte[]{9}));
    }

    @Test
    void syntheticDatasetImporterPreparedEqualsHashCodeAndToString() throws Exception {
        Class<?> preparedClass = Class.forName("vn.utbridora.auth.bootstrap.SyntheticDatasetImporter$Prepared");
        Constructor<?> ctor = preparedClass.getDeclaredConstructors()[0];
        ctor.setAccessible(true);
        JsonNode n1 = JsonMapper.builder().build().readTree("{\"a\":1}");
        JsonNode n2 = JsonMapper.builder().build().readTree("{\"a\":2}");
        Map<String, Object> t1 = Map.of("users", List.of());
        Map<String, Object> t2 = Map.of("orgs", List.of());

        Object p1 = ctor.newInstance(new byte[]{1, 2}, n1, t1);
        Object pSame = ctor.newInstance(new byte[]{1, 2}, n1, t1);
        assertEquals(p1, pSame);
        assertEquals(p1.hashCode(), pSame.hashCode());
        assertTrue(p1.toString().contains("2B"));
        assertTrue(ctor.newInstance(null, n1, t1).toString().contains("0B"));
        assertNotEquals(p1, "x");
        assertNotEquals(p1, ctor.newInstance(new byte[]{3}, n1, t1));
        assertNotEquals(p1, ctor.newInstance(new byte[]{1, 2}, n2, t1));
        assertNotEquals(p1, ctor.newInstance(new byte[]{1, 2}, n1, t2));
    }
}
