import unittest
import tempfile
from pathlib import Path

from app.document_reader import (
    read_document,
    SUPPORTED_EXTENSIONS,
)


BASE_DIR = Path(__file__).resolve().parent.parent

PDF_FILE = BASE_DIR / "data" / "Ho_so_gia_lap_UTBridora.pdf"
DOCX_FILE = BASE_DIR / "data" / "HS002.docx"
TXT_FILE = BASE_DIR / "data" / "HS002.txt"


class TestDocumentReader(unittest.TestCase):

    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.temp_path = Path(self.temp_dir.name)

    def tearDown(self):
        self.temp_dir.cleanup()

    def test_01_supported_formats(self):
        """TC01 - Kiểm tra định dạng hỗ trợ."""
        self.assertEqual(
            set(SUPPORTED_EXTENSIONS),
            {".pdf", ".docx", ".txt"}
        )

    def test_02_read_pdf(self):
        """TC02 - Tự động nhận diện PDF."""
        result = read_document(PDF_FILE)

        self.assertEqual(result["file_type"], "PDF")
        self.assertEqual(result["metadata"]["total_pages"], 2)
        self.assertEqual(len(result["pages"]), 2)
        self.assertTrue(result["has_text"])

    def test_03_read_docx(self):
        """TC03 - Tự động nhận diện DOCX."""
        result = read_document(DOCX_FILE)

        self.assertEqual(result["file_type"], "DOCX")
        self.assertEqual(result["metadata"]["total_tables"], 2)
        self.assertEqual(len(result["blocks"]), 8)

    def test_04_read_txt(self):
        """TC04 - Tự động nhận diện TXT."""
        result = read_document(TXT_FILE)

        self.assertEqual(result["file_type"], "TXT")
        self.assertEqual(result["metadata"]["total_lines"], 15)
        self.assertEqual(len(result["blocks"]), 15)

    def test_05_missing_file(self):
        """TC05 - File không tồn tại."""
        with self.assertRaises(FileNotFoundError):
            read_document(self.temp_path / "missing.pdf")

    def test_06_unsupported_format(self):
        """TC06 - Định dạng không hỗ trợ."""
        path = self.temp_path / "sample.xlsx"
        path.write_bytes(b"Test data")

        with self.assertRaises(ValueError):
            read_document(path)

    def test_07_uppercase_extension(self):
        """TC07 - Phần mở rộng viết hoa."""
        path = self.temp_path / "sample.TXT"
        path.write_text("UT.Bridora", encoding="utf-8")

        result = read_document(path)

        self.assertEqual(result["file_type"], "TXT")
        self.assertEqual(result["text"], "UT.Bridora")

    def test_08_standard_structure(self):
        """TC08 - Kiểm tra cấu trúc đầu ra chung."""
        required_keys = {
            "file_name",
            "file_type",
            "file_size_bytes",
            "total_characters",
            "has_text",
            "text",
            "metadata",
            "pages",
            "blocks",
        }

        for path in (PDF_FILE, DOCX_FILE, TXT_FILE):
            with self.subTest(file=path.name):
                result = read_document(path)

                self.assertTrue(
                    required_keys.issubset(result.keys())
                )

                self.assertEqual(
                    result["total_characters"],
                    len(result["text"])
                )

                self.assertEqual(
                    result["file_size_bytes"],
                    path.stat().st_size
                )

    def test_09_vietnamese_text(self):
        """TC09 - Bảo toàn tiếng Việt."""
        for path in (PDF_FILE, DOCX_FILE, TXT_FILE):
            with self.subTest(file=path.name):
                result = read_document(path)

                self.assertIn("Nguyễn Văn A", result["text"])
                self.assertIn("Đà Nẵng", result["text"])

    def test_10_business_information(self):
        """TC10 - Bảo toàn thông tin doanh nghiệp."""
        for path in (PDF_FILE, DOCX_FILE, TXT_FILE):
            with self.subTest(file=path.name):
                result = read_document(path)

                self.assertIn("0123456789", result["text"])
                self.assertIn("0901234567", result["text"])
                self.assertIn("contact@example.com", result["text"])


if __name__ == "__main__":
    unittest.main()