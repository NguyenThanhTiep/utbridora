package vn.utbridora.auth.qa;

import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;
import vn.utbridora.auth.files.TabularFileReader;
import vn.utbridora.auth.files.TabularFileReader.Table;
import vn.utbridora.auth.operations.OperationFailure;

import static org.junit.jupiter.api.Assertions.*;

class TabularFileReaderQaTest {

    @Test
    void readCsvHandlesUtf8BomQuotedCommasEscapedQuotesCrlfAndTrailingBlankLines() {
        String csv = "\ufeffstudentCode, fullName ,note\r\n"
            + "SV01,\"Nguyễn, \"\"An\"\"\",Ghi chú 1\r\n"
            + "SV02,Trần Bình,Ghi chú 2\r\n"
            + ",,\r\n";
        Table table = TabularFileReader.read(csv.getBytes(StandardCharsets.UTF_8), "roster.CSV", "text/csv", 10);

        assertEquals(java.util.List.of("studentCode", "fullName", "note"), table.headers());
        assertEquals(2, table.rows().size());
        assertEquals(2, table.rows().get(0).rowNo());
        assertEquals("Nguyễn, \"An\"", table.rows().get(0).cells().get(1).value());
        assertEquals(3, table.rows().get(1).rowNo());
        assertEquals("Trần Bình", table.rows().get(1).cells().get(1).value());
    }

    @Test
    void readRejectsEmptyOversizedAndUnsupportedFileFormats() {
        OperationFailure empty = assertThrows(OperationFailure.class,
            () -> TabularFileReader.read(new byte[0], "roster.csv", "text/csv", 10));
        assertEquals(422, empty.status);
        assertEquals("FILE_STRUCTURE_INVALID", empty.code);

        int fiveMiB = 5 * 1024 * 1024;
        StringBuilder exactCsv = new StringBuilder(fiveMiB);
        exactCsv.append("a,b\n");
        String fillerRow = "1," + "x".repeat(10237) + "\n"; // 10,240 bytes per row
        int fullRows = (fiveMiB - exactCsv.length()) / fillerRow.length();
        for (int i = 0; i < fullRows; i++) {
            exactCsv.append(fillerRow);
        }
        int remaining = fiveMiB - exactCsv.length();
        exactCsv.append("1,").append("y".repeat(remaining - 3)).append("\n");
        byte[] exactFiveMiB = exactCsv.toString().getBytes(StandardCharsets.UTF_8);
        assertEquals(fiveMiB, exactFiveMiB.length);
        Table exactSizeTable = TabularFileReader.read(exactFiveMiB, "exact-5mib.csv", "text/csv", fullRows + 5);
        assertEquals(java.util.List.of("a", "b"), exactSizeTable.headers());
        assertEquals(fullRows + 1, exactSizeTable.rows().size());

        byte[] tooBig = new byte[fiveMiB + 1];
        OperationFailure big = assertThrows(OperationFailure.class,
            () -> TabularFileReader.read(tooBig, "roster.csv", "text/csv", 10));
        assertEquals(413, big.status);
        assertEquals("FILE_TOO_LARGE", big.code);

        OperationFailure wrongMime = assertThrows(OperationFailure.class,
            () -> TabularFileReader.read("a,b\n1,2\n".getBytes(StandardCharsets.UTF_8), "roster.csv", "text/plain", 10));
        assertEquals(422, wrongMime.status);
        assertEquals("UNSUPPORTED_FILE_FORMAT", wrongMime.code);
    }

    @Test
    void readEnforcesMaximumRowsAndHeaderOnlyFailure() {
        String exactTwoRows = "a,b\n1,x\n2,y\n";
        Table exactLimit = TabularFileReader.read(exactTwoRows.getBytes(StandardCharsets.UTF_8), "roster.csv", "text/csv", 2);
        assertEquals(2, exactLimit.rows().size());
        assertEquals("2", exactLimit.rows().get(1).cells().get(0).value());

        String threeRows = "a,b\n1,x\n2,y\n3,z\n";
        OperationFailure limit = assertThrows(OperationFailure.class,
            () -> TabularFileReader.read(threeRows.getBytes(StandardCharsets.UTF_8), "roster.csv", "text/csv", 2));
        assertEquals(422, limit.status);
        assertEquals("IMPORT_ROW_LIMIT_EXCEEDED", limit.code);

        String headerOnly = "a,b\n";
        OperationFailure noRows = assertThrows(OperationFailure.class,
            () -> TabularFileReader.read(headerOnly.getBytes(StandardCharsets.UTF_8), "roster.csv", "text/csv", 10));
        assertEquals(422, noRows.status);
        assertEquals("FILE_STRUCTURE_INVALID", noRows.code);
    }

    @Test
    void readRejectsMalformedUtf8NulBytesUnclosedQuotesAndDuplicateHeaders() {
        byte[] invalidUtf8 = new byte[] { (byte) 0xFF, (byte) 0xFE, 'a', '\n', '1' };
        assertEquals("FILE_STRUCTURE_INVALID", assertThrows(OperationFailure.class,
            () -> TabularFileReader.read(invalidUtf8, "roster.csv", "text/csv", 10)).code);

        String withNul = "a,b\n1,x\0y\n";
        assertEquals("FILE_STRUCTURE_INVALID", assertThrows(OperationFailure.class,
            () -> TabularFileReader.read(withNul.getBytes(StandardCharsets.UTF_8), "roster.csv", "text/csv", 10)).code);

        String unclosedQuote = "a,b\n1,\"unclosed\n";
        assertEquals("FILE_STRUCTURE_INVALID", assertThrows(OperationFailure.class,
            () -> TabularFileReader.read(unclosedQuote.getBytes(StandardCharsets.UTF_8), "roster.csv", "text/csv", 10)).code);

        String dupHeader = "studentCode, studentCode \nSV1,SV2\n";
        assertEquals("FILE_STRUCTURE_INVALID", assertThrows(OperationFailure.class,
            () -> TabularFileReader.read(dupHeader.getBytes(StandardCharsets.UTF_8), "roster.csv", "text/csv", 10)).code);
    }

    @Test
    void readRejectsBlankHeaderRowWidthMismatchAndOver32Columns() {
        String blankHeader = "studentCode,\nSV1,x\n";
        assertEquals("FILE_STRUCTURE_INVALID", assertThrows(OperationFailure.class,
            () -> TabularFileReader.read(blankHeader.getBytes(StandardCharsets.UTF_8), "roster.csv", "text/csv", 10)).code);

        String widthMismatch = "a,b\n1,2,3\n";
        assertEquals("FILE_STRUCTURE_INVALID", assertThrows(OperationFailure.class,
            () -> TabularFileReader.read(widthMismatch.getBytes(StandardCharsets.UTF_8), "roster.csv", "text/csv", 10)).code);

        StringBuilder cols32 = new StringBuilder();
        StringBuilder vals32 = new StringBuilder();
        for (int i = 1; i <= 32; i++) {
            if (i > 1) { cols32.append(','); vals32.append(','); }
            cols32.append('c').append(i);
            vals32.append('v').append(i);
        }
        String exactMaxCols = cols32 + "\n" + vals32 + "\n";
        Table maxColTable = TabularFileReader.read(exactMaxCols.getBytes(StandardCharsets.UTF_8), "roster.csv", "text/csv", 10);
        assertEquals(32, maxColTable.headers().size());
        assertEquals(1, maxColTable.rows().size());
        assertEquals("v32", maxColTable.rows().get(0).cells().get(31).value());

        StringBuilder cols = new StringBuilder();
        StringBuilder vals = new StringBuilder();
        for (int i = 1; i <= 33; i++) {
            if (i > 1) { cols.append(','); vals.append(','); }
            cols.append('c').append(i);
            vals.append('v').append(i);
        }
        String tooManyCols = cols + "\n" + vals + "\n";
        OperationFailure overCols = assertThrows(OperationFailure.class,
            () -> TabularFileReader.read(tooManyCols.getBytes(StandardCharsets.UTF_8), "roster.csv", "text/csv", 10));
        assertEquals(422, overCols.status);
        assertEquals("FILE_STRUCTURE_INVALID", overCols.code);
    }
}
