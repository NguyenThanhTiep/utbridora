package vn.utbridora.auth.modules.taxonomy.application;

import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.modules.taxonomy.api.TaxonomyContracts.UpdateCategoryStatus;
import vn.utbridora.auth.modules.taxonomy.repository.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

class SkillTaxonomyAuthOrderRegressionTest {

    @Test
    void updateCategoryStatusChecksAuthenticationBeforeCategoryLookup() {
        SkillCategoryRepository categories = mock(SkillCategoryRepository.class);
        when(categories.findByCategoryCode(anyString())).thenReturn(Optional.empty());
        TaxonomyAccess access = mock(TaxonomyAccess.class);
        doThrow(new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Unauthorized"))
            .when(access).requireReader(null);

        SkillTaxonomyService service = new SkillTaxonomyService(
            categories,
            mock(SkillRepository.class),
            mock(SkillAliasRepository.class),
            mock(TaxonomyCatalogStateRepository.class),
            mock(AuditService.class),
            access
        );

        ResponseStatusException err = assertThrows(ResponseStatusException.class,
            () -> service.updateCategoryStatus(null, "MISSING_CAT", new UpdateCategoryStatus(1L, "DEPRECATED")));
        assertEquals(HttpStatus.UNAUTHORIZED, err.getStatusCode());
        verifyNoInteractions(categories);
    }
}
