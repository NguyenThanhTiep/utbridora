package vn.utbridora.auth.files;

import static org.junit.jupiter.api.Assertions.*;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Set;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.junit.jupiter.api.Test;
import vn.utbridora.auth.onboarding.ImportRowValidator;
import vn.utbridora.auth.operations.OperationFailure;

class ImportXlsxSafetyBugQaTest {

    private static byte[] buildZip(List<String[]> entries) throws Exception {
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        try (ZipOutputStream zos = new ZipOutputStream(baos, StandardCharsets.UTF_8)) {
            for (String[] pair : entries) {
                zos.putNextEntry(new ZipEntry(pair[0]));
                zos.write(pair[1].getBytes(StandardCharsets.UTF_8));
                zos.closeEntry();
            }
        }
        return baos.toByteArray();
    }

    @Test
    void importRowValidatorRejectsFormulaCellsInOptionalCohortAndClassCodeColumns() {
        List<String> headers = List.of("studentCode", "email", "fullName", "majorCode", "termCode", "cohortCode", "classCode");
        TabularFileReader.Row row = new TabularFileReader.Row(2, List.of(
                TabularFileReader.Cell.text("SV001"),
                TabularFileReader.Cell.text("sv001@ut.edu.vn"),
                TabularFileReader.Cell.text("Nguyen Van A"),
                TabularFileReader.Cell.text("IT"),
                TabularFileReader.Cell.text("2026-2027-HK1"),
                new TabularFileReader.Cell("=CMD|' /C calc'!A0", TabularFileReader.Kind.FORMULA),
                new TabularFileReader.Cell("=HYPERLINK(\"http://evil\")", TabularFileReader.Kind.FORMULA)));

        var results = ImportRowValidator.validate(
                new TabularFileReader.Table(headers, List.of(row)),
                "sch-1", "2026-2027-HK1", Set.of("IT"));

        assertEquals("INVALID", results.getFirst().validationState(),
                "Formula cells in cohortCode/classCode must invalidate the import row instead of silently passing as VALID");
        assertFalse(results.getFirst().errorCodes().isEmpty());
    }

    @Test
    void importRowValidatorRejectsIsoControlCharactersInEmail() {
        List<String> headers = List.of("studentCode", "email", "fullName", "majorCode", "termCode");
        TabularFileReader.Row row = new TabularFileReader.Row(2, List.of(
                TabularFileReader.Cell.text("SV002"),
                TabularFileReader.Cell.text("sv002\u0000@ut.edu.vn"),
                TabularFileReader.Cell.text("Nguyen Van B"),
                TabularFileReader.Cell.text("IT"),
                TabularFileReader.Cell.text("2026-2027-HK1")));

        var results = ImportRowValidator.validate(
                new TabularFileReader.Table(headers, List.of(row)),
                "sch-1", "2026-2027-HK1", Set.of("IT"));

        assertEquals("INVALID", results.getFirst().validationState(),
                "Email containing ISO control characters (e.g. NUL U+0000) must be rejected as EMAIL_INVALID");
        assertTrue(results.getFirst().errorCodes().contains("EMAIL_INVALID"));
    }

    @Test
    void tabularFileReaderRejectsMalformedNestedSharedStringWithoutThrowingNpe() throws Exception {
        byte[] xlsx = buildZip(List.of(
                new String[]{"[Content_Types].xml", "<Types/>"},
                new String[]{"_rels/.rels", "<Relationships/>"},
                new String[]{"xl/workbook.xml", "<workbook><sheets><sheet name=\"S1\" sheetId=\"1\"/></sheets></workbook>"},
                new String[]{"xl/sharedStrings.xml", "<sst><si><t>a</t><si><t>b</t></si></si></sst>"},
                new String[]{"xl/worksheets/sheet1.xml", "<worksheet><sheetData><row r=\"1\"><c r=\"A1\" t=\"s\"><v>0</v></c></row><row r=\"2\"><c r=\"A2\" t=\"s\"><v>0</v></c></row></sheetData></worksheet>"}));

        OperationFailure ex = assertThrows(OperationFailure.class,
                () -> TabularFileReader.read(xlsx, "roster.xlsx", FileSafetyValidator.XLSX, 100),
                "Malformed nested <si> in sharedStrings.xml must throw OperationFailure(422), not NullPointerException");
        assertEquals(422, ex.status);
    }

    @Test
    void fileSafetyValidatorInspectsUppercaseRelsAndXmlEntriesAgainstXxeDtdPayloads() throws Exception {
        String xxePayload = "<?xml version=\"1.0\"?><!DOCTYPE foo [<!ENTITY xxe SYSTEM \"file:///etc/passwd\">]><Relationships/>";
        byte[] xlsxWithUppercaseRels = buildZip(List.of(
                new String[]{"[Content_Types].xml", "<Types/>"},
                new String[]{"_rels/.rels", "<Relationships/>"},
                new String[]{"xl/workbook.xml", "<workbook><sheets><sheet name=\"S1\" sheetId=\"1\"/></sheets></workbook>"},
                new String[]{"xl/worksheets/sheet1.xml", "<worksheet><sheetData><row r=\"1\"><c r=\"A1\"/></row></sheetData></worksheet>"},
                new String[]{"xl/_rels/WORKBOOK.XML.RELS", xxePayload}));

        OperationFailure ex = assertThrows(OperationFailure.class,
                () -> FileSafetyValidator.archive(xlsxWithUppercaseRels, true, FileContracts.FilePurpose.ROSTER_IMPORT, 1000),
                "Uppercase .RELS/.XML archive entry containing DTD/XXE must be inspected and rejected with 422");
        assertEquals(422, ex.status);
    }
}
