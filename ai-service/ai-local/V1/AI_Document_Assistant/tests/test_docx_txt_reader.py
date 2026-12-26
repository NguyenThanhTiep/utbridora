import unittest
import tempfile
from pathlib import Path

from app.docx_reader import read_docx
from app.txt_reader import read_txt


BASE_DIR = Path(__file__).resolve().parent.parent

SAMPLE_DOCX = BASE_DIR / "data" / "HS002.docx"
SAMPLE_TXT = BASE_DIR / "data" / "HS002.txt"


class TestDocumentReaders(unittest.TestCase):

    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.temp_path = Path(self.temp_dir.name)

    def tearDown(self):
        self.temp_dir.cleanup()

    def test_01_valid_docx(self):
        """TC01 - Đọc DOCX hợp lệ."""
        result = read_docx(SAMPLE_DOCX)

        self.assertEqual(result["file_type"], "DOCX")
        self.assertEqual(result["total_paragraphs"], 6)
        self.assertEqual(result["total_tables"], 2)
        self.assertEqual(result["total_blocks"], 8)

    def test_02_docx_vietnamese(self):
        """TC02 - Kiểm tra tiếng Việt trong DOCX."""
        result = read_docx(SAMPLE_DOCX)

        self.assertIn("Nguyễn Văn A", result["text"])
        self.assertIn("Đà Nẵng", result["text"])

    def test_03_docx_table(self):
        """TC03 - Kiểm tra dữ liệu bảng Word."""
        result = read_docx(SAMPLE_DOCX)

        self.assertIn("0123456789", result["text"])
        self.assertIn("0901234567", result["text"])
        self.assertIn("FILE-001", result["text"])

    def test_04_docx_missing(self):
        """TC04 - DOCX không tồn tại."""
        with self.assertRaises(FileNotFoundError):
            read_docx(self.temp_path / "missing.docx")

    def test_05_docx_wrong_extension(self):
        """TC05 - DOCX sai phần mở rộng."""
        with self.assertRaises(ValueError):
            read_docx(SAMPLE_TXT)

    def test_06_docx_corrupted(self):
        """TC06 - DOCX bị hỏng."""
        path = self.temp_path / "broken.docx"
        path.write_bytes(b"Invalid DOCX data")

        with self.assertRaises(ValueError):
            read_docx(path)

    def test_07_valid_txt(self):
        """TC07 - Đọc TXT hợp lệ."""
        result = read_txt(SAMPLE_TXT)

        self.assertEqual(result["file_type"], "TXT")
        self.assertEqual(result["total_lines"], 15)
        self.assertEqual(result["non_empty_lines"], 15)
        self.assertTrue(result["has_text"])

    def test_08_txt_vietnamese(self):
        """TC08 - Kiểm tra tiếng Việt trong TXT."""
        result = read_txt(SAMPLE_TXT)

        self.assertIn("Nguyễn Văn A", result["text"])
        self.assertIn("Đà Nẵng", result["text"])

    def test_09_txt_missing(self):
        """TC09 - TXT không tồn tại."""
        with self.assertRaises(FileNotFoundError):
            read_txt(self.temp_path / "missing.txt")

    def test_10_txt_wrong_extension(self):
        """TC10 - TXT sai phần mở rộng."""
        with self.assertRaises(ValueError):
            read_txt(SAMPLE_DOCX)

    def test_11_txt_invalid_encoding(self):
        """TC11 - TXT có mã hóa không hợp lệ."""
        path = self.temp_path / "invalid.txt"
        path.write_bytes(b"\xff\xfe\xfa")

        with self.assertRaises(ValueError):
            read_txt(path)

    def test_12_txt_binary(self):
        """TC12 - TXT chứa ký tự NULL."""
        path = self.temp_path / "binary.txt"
        path.write_bytes(b"ABC\x00XYZ")

        with self.assertRaises(ValueError):
            read_txt(path)

    def test_13_txt_utf8_bom(self):
        """TC13 - Đọc TXT UTF-8 BOM."""
        path = self.temp_path / "bom.txt"

        path.write_text(
            "Đào Vĩnh Hưng",
            encoding="utf-8-sig"
        )

        result = read_txt(path)

        self.assertEqual(result["text"], "Đào Vĩnh Hưng")

    def test_14_leading_zero(self):
        """TC14 - Bảo toàn số 0 đầu chuỗi."""
        for result in (read_docx(SAMPLE_DOCX), read_txt(SAMPLE_TXT)):
            self.assertIn("0123456789", result["text"])
            self.assertIn("0901234567", result["text"])

    def test_15_document_consistency(self):
        """TC15 - Đối chiếu nội dung DOCX và TXT."""
        docx = read_docx(SAMPLE_DOCX)
        txt = read_txt(SAMPLE_TXT)

        def normalize(text):
            return [
                line.strip()
                for line in text.splitlines()
                if line.strip()
            ]

        self.assertEqual(
            normalize(docx["text"]),
            normalize(txt["text"])
        )


if __name__ == "__main__":
    unittest.main()