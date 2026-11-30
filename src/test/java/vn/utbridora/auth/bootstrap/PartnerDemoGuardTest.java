package vn.utbridora.auth.bootstrap;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import static org.mockito.Mockito.*;
import static org.junit.jupiter.api.Assertions.*;
class PartnerDemoGuardTest {
 @Test void missingServerPinFailsBeforeDatabaseWrites(){var p=new PartnerDemoBootstrap();p.jdbc=mock(JdbcTemplate.class);p.expectedServer="";assertThrows(IllegalStateException.class,p::requireScope);verifyNoInteractions(p.jdbc);}
 @Test void foreignServerFailsBeforeScopeOrBusinessWrites(){var p=new PartnerDemoBootstrap();p.jdbc=mock(JdbcTemplate.class);p.expectedServer="expected";when(p.jdbc.queryForObject("SELECT @@server_uuid",String.class)).thenReturn("another");assertThrows(IllegalStateException.class,p::requireScope);verify(p.jdbc).queryForObject("SELECT @@server_uuid",String.class);verifyNoMoreInteractions(p.jdbc);}
 @Test void artworksAreOriginalBoundedPngNotFetchedBrandAssets()throws Exception{for(boolean logo:new boolean[]{true,false}){var b=PartnerDemoMedia.png(0,logo);assertTrue(b.length<2*1024*1024);var image=javax.imageio.ImageIO.read(new java.io.ByteArrayInputStream(b));assertEquals(logo?256:1200,image.getWidth());assertEquals(logo?256:400,image.getHeight());}}
}
