package vn.utbridora.auth.files;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.junit.jupiter.api.Test;
import vn.utbridora.auth.files.FileContracts.FilePurpose;
import vn.utbridora.auth.operations.OperationFailure;

import static org.junit.jupiter.api.Assertions.*;

class FileSafetyValidatorCaseRegressionTest {

    private static byte[] zipWithEntry(String name, String content) throws IOException {
        var out = new ByteArrayOutputStream();
        try (var zip = new ZipOutputStream(out, StandardCharsets.UTF_8)) {
            zip.putNextEntry(new ZipEntry("[Content_Types].xml"));
            zip.write("<Types/>".getBytes(StandardCharsets.UTF_8));
            zip.closeEntry();
            zip.putNextEntry(new ZipEntry("_rels/.rels"));
            zip.write("<Relationships/>".getBytes(StandardCharsets.UTF_8));
            zip.closeEntry();
            zip.putNextEntry(new ZipEntry("xl/workbook.xml"));
            zip.write("<workbook/>".getBytes(StandardCharsets.UTF_8));
            zip.closeEntry();
            zip.putNextEntry(new ZipEntry("xl/worksheets/sheet1.xml"));
            zip.write("<worksheet/>".getBytes(StandardCharsets.UTF_8));
            zip.closeEntry();
            zip.putNextEntry(new ZipEntry(name));
            zip.write(content.getBytes(StandardCharsets.UTF_8));
            zip.closeEntry();
        }
        return out.toByteArray();
    }

    @Test
    void archiveRejectsUppercaseXmlAndRelsEntriesContainingDtd() throws IOException {
        String xxe = "<?xml version=\"1.0\"?><!DOCTYPE root [<!ENTITY x \"bad\">]><root>&x;</root>";

        byte[] upperXml = zipWithEntry("xl/CUSTOM.XML", xxe);
        OperationFailure xmlErr = assertThrows(OperationFailure.class,
            () -> FileSafetyValidator.archive(upperXml, true, FilePurpose.PLACEMENT_IMPORT));
        assertEquals(422, xmlErr.status);

        byte[] upperRels = zipWithEntry("xl/_rels/SHEET1.XML.RELS", xxe);
        OperationFailure relsErr = assertThrows(OperationFailure.class,
            () -> FileSafetyValidator.archive(upperRels, true, FilePurpose.PLACEMENT_IMPORT));
        assertEquals(422, relsErr.status);
    }
}
