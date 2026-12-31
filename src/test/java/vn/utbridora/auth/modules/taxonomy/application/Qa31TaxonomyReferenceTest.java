package vn.utbridora.auth.modules.taxonomy.application;

import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import vn.utbridora.auth.modules.taxonomy.port.TaxonomyReferencePort.References;
import vn.utbridora.auth.security.AppPrincipal;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class Qa31TaxonomyReferenceTest {
    private final NamedParameterJdbcTemplate jdbc = mock(NamedParameterJdbcTemplate.class);
    private final JdbcTemplate version = mock(JdbcTemplate.class);
    private final TaxonomyAccess access = mock(TaxonomyAccess.class);
    private final TaxonomyReferences reader = new TaxonomyReferences(jdbc, access);
    private final AppPrincipal actor = new AppPrincipal("user","test@example.invalid",null,1,List.of());

    Qa31TaxonomyReferenceTest() {
        when(jdbc.getJdbcTemplate()).thenReturn(version);
        when(version.queryForObject(anyString(), eq(Long.class))).thenReturn(17L);
    }

    @Test
    void TX01_emptySelectionsReadVersionOnly() {
        assertEquals(new References("skills-v17", Set.of(), Set.of()), reader.read(actor, Set.of(), Set.of()));
        verify(access).requireReader(actor);
        verify(jdbc, never()).queryForList(anyString(), anyMap(), eq(String.class));
    }

    @Test
    void TX02_skillOnlyLeavesCategoriesEmpty() {
        skills(List.of("S"));
        assertEquals(new References("skills-v17", Set.of("S"), Set.of()), reader.read(actor, Set.of("S"), Set.of()));
        verify(jdbc, never()).queryForList(contains("skill_categories"), anyMap(), eq(String.class));
    }

    @Test
    void TX03_categoryOnlyLeavesSkillsEmpty() {
        categories(List.of("C"));
        assertEquals(new References("skills-v17", Set.of(), Set.of("C")), reader.read(actor, Set.of(), Set.of("C")));
        verify(jdbc, never()).queryForList(contains("FROM skills "), anyMap(), eq(String.class));
    }

    @Test
    void TX04_projectsIndependentSetsWithoutDuplicates() {
        skills(List.of("S", "S"));
        categories(List.of("C", "C"));
        assertEquals(new References("skills-v17", Set.of("S"), Set.of("C")),
                     reader.read(actor, Set.of("S"), Set.of("C")));
    }

    @Test
    void TX05_readsCurrentVersionOnEveryCall() {
        when(version.queryForObject(anyString(), eq(Long.class))).thenReturn(17L, 18L);
        assertEquals("skills-v17", reader.read(actor, Set.of(), Set.of()).taxonomyVersion());
        assertEquals("skills-v18", reader.read(actor, Set.of(), Set.of()).taxonomyVersion());
        verify(version, times(2)).queryForObject(contains("FOR SHARE"), eq(Long.class));
    }

    private void skills(List<String> rows) {
        when(jdbc.queryForList(contains("FROM skills "), eq(Map.of("codes", Set.of("S"))), eq(String.class))).thenReturn(rows);
    }

    private void categories(List<String> rows) {
        when(jdbc.queryForList(contains("FROM skill_categories "), eq(Map.of("codes", Set.of("C"))), eq(String.class))).thenReturn(rows);
    }
}
