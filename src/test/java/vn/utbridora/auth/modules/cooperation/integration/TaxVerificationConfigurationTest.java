package vn.utbridora.auth.modules.cooperation.integration;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import vn.utbridora.auth.modules.cooperation.port.TaxAuthorityLookupPort;

class TaxVerificationConfigurationTest {
    @Test void liveMissingCredentialsNeverFallsBackToMock() {
        var config=new TaxVerificationConfiguration();var port=config.taxAuthorityLookupPort(new TaxVerificationProperties("live",false,null,60,30));
        var result=assertInstanceOf(TaxAuthorityLookupPort.Unavailable.class,port.lookup("0312282561"));assertEquals("LIVE_NOT_CONFIGURED",result.reasonCode());assertNotEquals("mock",result.provider());
    }
    @Test void explicitMockRemainsLabeledMock() {
        var port=new TaxVerificationConfiguration().taxAuthorityLookupPort(new TaxVerificationProperties("mock",false,null,60,30));assertInstanceOf(MockTaxAuthorityAdapter.class,port);
    }
}
