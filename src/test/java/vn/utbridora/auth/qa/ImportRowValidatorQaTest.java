package vn.utbridora.auth.qa;

import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import vn.utbridora.auth.files.TabularFileReader.Cell;
import vn.utbridora.auth.files.TabularFileReader.Kind;
import vn.utbridora.auth.files.TabularFileReader.Row;
import vn.utbridora.auth.files.TabularFileReader.Table;
import vn.utbridora.auth.onboarding.ImportRowValidator;
import vn.utbridora.auth.onboarding.ImportRowValidator.Validated;
import vn.utbridora.auth.operations.OperationFailure;

import static org.junit.jupiter.api.Assertions.*;

class ImportRowValidatorQaTest {

    private static final String SCHOOL = "11111111-1111-4111-8111-111111111111";
    private static final String TERM = "2026-HK1";
    private static final Set<String> MAJORS = Set.of("SE", "CS");
    private static final List<String> BASE_HEADERS = List.of("studentCode", "email", "fullName", "majorCode", "termCode");

    @Test
    void validateRejectsMissingRequiredForbiddenAndUnknownColumnsWith422() {
        Table missing = new Table(List.of("studentCode", "email", "fullName"), List.of());
        OperationFailure missingErr = assertThrows(OperationFailure.class,
            () -> ImportRowValidator.validate(missing, SCHOOL, TERM, MAJORS));
        assertEquals(422, missingErr.status);
        assertEquals("FILE_STRUCTURE_INVALID", missingErr.code);
        assertEquals(2, missingErr.fieldErrors.size());

        Table forbidden = new Table(List.of("studentCode", "email", "fullName", "majorCode", "termCode", "schoolApproved"), List.of());
        OperationFailure forbiddenErr = assertThrows(OperationFailure.class,
            () -> ImportRowValidator.validate(forbidden, SCHOOL, TERM, MAJORS));
        assertEquals(422, forbiddenErr.status);
        assertEquals("FORBIDDEN_COLUMN", ((java.util.Map<?, ?>) forbiddenErr.fieldErrors.getFirst()).get("code"));

        Table unknown = new Table(List.of("studentCode", "email", "fullName", "majorCode", "termCode", "extraCol"), List.of());
        OperationFailure unknownErr = assertThrows(OperationFailure.class,
            () -> ImportRowValidator.validate(unknown, SCHOOL, TERM, MAJORS));
        assertEquals("UNKNOWN_COLUMN", ((java.util.Map<?, ?>) unknownErr.fieldErrors.getFirst()).get("code"));
    }

    @Test
    void validateRejectsForeignSchoolOrgIdColumnWith403AccessDenied() {
        List<String> headers = List.of("studentCode", "email", "fullName", "majorCode", "termCode", "schoolOrgId");
        Row row = new Row(2, List.of(
            Cell.text("SV001"), Cell.text("sv001@ut.edu.vn"), Cell.text("Nguyễn Văn An"),
            Cell.text("SE"), Cell.text(TERM), Cell.text("99999999-9999-4999-8999-999999999999")
        ));
        OperationFailure denied = assertThrows(OperationFailure.class,
            () -> ImportRowValidator.validate(new Table(headers, List.of(row)), SCHOOL, TERM, MAJORS));
        assertEquals(403, denied.status);
        assertEquals("ACCESS_DENIED", denied.code);
    }

    @Test
    void validateAcceptsCleanRowsNormalizesEmailAndPreservesOptionalFields() {
        List<String> headers = List.of("studentCode", "email", "fullName", "majorCode", "termCode", "cohortCode", "classCode", "schoolOrgId");
        Row row = new Row(2, List.of(
            Cell.text("  SV2026001 "), Cell.text("  Student.One@UT.EDU.VN "), Cell.text("  Trần Minh Khoa  "),
            Cell.text("SE"), Cell.text(TERM), Cell.text("K23"), Cell.text("CN23A"), Cell.text(SCHOOL)
        ));
        List<Validated> results = ImportRowValidator.validate(new Table(headers, List.of(row)), SCHOOL, TERM, MAJORS);

        assertEquals(1, results.size());
        Validated v = results.getFirst();
        assertEquals("VALID", v.validationState());
        assertTrue(v.errorCodes().isEmpty());
        assertEquals("SV2026001", v.sourceData().studentCode());
        assertEquals("student.one@ut.edu.vn", v.sourceData().email());
        assertEquals("Trần Minh Khoa", v.sourceData().fullName());
        assertEquals("K23", v.sourceData().cohortCode());
        assertEquals("CN23A", v.sourceData().classCode());
    }

    @Test
    void validateFlagsNumericFormulaInvalidFieldsAndControlCharactersPerRow() {
        Row badTypes = new Row(2, List.of(
            new Cell("123456", Kind.NUMBER),
            new Cell("=HYPERLINK()", Kind.FORMULA),
            Cell.text("A"),
            Cell.text("UNKNOWN"),
            Cell.text("2025-HK2")
        ));
        Row badOptional = new Row(3, List.of(
            Cell.text("SV\u0007002"),
            Cell.text("bad-email"),
            Cell.text("Hợp Lệ Tên"),
            Cell.text("SE"),
            Cell.text(TERM),
            new Cell("2023", Kind.NUMBER)
        ));

        Validated r1 = ImportRowValidator.validate(new Table(BASE_HEADERS, List.of(badTypes)), SCHOOL, TERM, MAJORS).getFirst();
        assertEquals("INVALID", r1.validationState());
        assertTrue(r1.errorCodes().containsAll(List.of(
            "STUDENT_CODE_MUST_BE_TEXT", "EMAIL_INVALID", "FULL_NAME_INVALID", "MAJOR_INVALID", "TERM_CODE_INVALID")));

        List<String> headersWithCohort = List.of("studentCode", "email", "fullName", "majorCode", "termCode", "cohortCode");
        Validated r2 = ImportRowValidator.validate(new Table(headersWithCohort, List.of(badOptional)), SCHOOL, TERM, MAJORS).getFirst();
        assertEquals("INVALID", r2.validationState());
        assertTrue(r2.errorCodes().containsAll(List.of("STUDENT_CODE_INVALID", "EMAIL_INVALID", "PERMANENT_VALIDATION")));
    }

    @Test
    void validateMarksDuplicateStudentCodesAndCaseInsensitiveDuplicateEmailsInFile() {
        Row row1 = new Row(2, List.of(Cell.text("SV001"), Cell.text("dup@ut.edu.vn"), Cell.text("Sinh Viên Một"), Cell.text("SE"), Cell.text(TERM)));
        Row row2 = new Row(3, List.of(Cell.text("SV001"), Cell.text("other@ut.edu.vn"), Cell.text("Sinh Viên Hai"), Cell.text("SE"), Cell.text(TERM)));
        Row row3 = new Row(4, List.of(Cell.text("SV003"), Cell.text("DUP@UT.EDU.VN"), Cell.text("Sinh Viên Ba"), Cell.text("CS"), Cell.text(TERM)));
        Row row4 = new Row(5, List.of(Cell.text("SV004"), Cell.text("unique@ut.edu.vn"), Cell.text("Sinh Viên Bốn"), Cell.text("CS"), Cell.text(TERM)));

        List<Validated> results = ImportRowValidator.validate(new Table(BASE_HEADERS, List.of(row1, row2, row3, row4)), SCHOOL, TERM, MAJORS);
        assertEquals("INVALID", results.get(0).validationState());
        assertTrue(results.get(0).errorCodes().contains("DUPLICATE_IN_FILE"));
        assertEquals("INVALID", results.get(1).validationState());
        assertTrue(results.get(1).errorCodes().contains("DUPLICATE_IN_FILE"));
        assertEquals("INVALID", results.get(2).validationState());
        assertTrue(results.get(2).errorCodes().contains("DUPLICATE_IN_FILE"));
        assertEquals("VALID", results.get(3).validationState());
    }
}
