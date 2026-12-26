import unittest
import tempfile
from pathlib import Path

import pymupdf

from app.pdf_reader import read_pdf


BASE_DIR = Path(__file__).resolve().parent.parent

SAMPLE_PDF = (
    BASE_DIR / "data" / "Ho_so_gia_lap_UTBridora.pdf"
)


class TestPDFReader(unittest.TestCase):

    def setUp(self):
        """Tạo thư mục tạm cho từng bài kiểm thử."""
        self.temp_dir = tempfile.TemporaryDirectory()
        self.temp_path = Path(self.temp_dir.name)

    def tearDown(self):
        """Dọn dữ liệu kiểm thử tạm thời."""
        self.temp_dir.cleanup()

    def test_01_valid_pdf(self):
        """TC01 - Đọc PDF hợp lệ."""
        result = read_pdf(SAMPLE_PDF)

        self.assertEqual(result["total_pages"], 2)
        self.assertGreater(result["total_characters"], 0)
        self.assertEqual(result["pages_without_text"], [])

    def test_02_vietnamese_text(self):
        """TC02 - Kiểm tra tiếng Việt có dấu."""
        result = read_pdf(SAMPLE_PDF)

        text = "\n".join(
            page["text"] for page in result["pages"]
        )

        self.assertIn("Nguyễn Văn A", text)
        self.assertIn("Đà Nẵng", text)
        self.assertIn("Chờ xét duyệt", text)

    def test_03_missing_file(self):
        """TC03 - File không tồn tại."""
        path = self.temp_path / "missing.pdf"

        with self.assertRaises(FileNotFoundError):
            read_pdf(path)

    def test_04_wrong_extension(self):
        """TC04 - File sai phần mở rộng."""
        path = self.temp_path / "document.txt"

        path.write_text(
            "Tài liệu kiểm thử",
            encoding="utf-8"
        )

        with self.assertRaises(ValueError):
            read_pdf(path)

    def test_05_corrupted_pdf(self):
        """TC05 - File PDF bị hỏng."""
        path = self.temp_path / "corrupted.pdf"

        path.write_bytes(b"This is not a valid PDF file")

        with self.assertRaises(ValueError):
            read_pdf(path)

    def test_06_blank_page(self):
        """TC06 - PDF có trang trắng."""
        path = self.temp_path / "blank.pdf"

        with pymupdf.open() as document:
            document.new_page()
            document.save(str(path))

        result = read_pdf(path)

        self.assertEqual(result["total_pages"], 1)
        self.assertEqual(result["total_characters"], 0)
        self.assertEqual(result["pages_without_text"], [1])

    def test_07_scanned_pdf(self):
        """TC07 - PDF chỉ chứa hình ảnh."""
        path = self.temp_path / "scan.pdf"

        with pymupdf.open(str(SAMPLE_PDF)) as source:
            image = source[0].get_pixmap()
            image_bytes = image.tobytes("png")

        with pymupdf.open() as document:
            page = document.new_page(
                width=image.width,
                height=image.height
            )
            page.insert_image(
                page.rect,
                stream=image_bytes
            )
            document.save(str(path))

        result = read_pdf(path)

        self.assertEqual(result["total_pages"], 1)
        self.assertEqual(result["pages_without_text"], [1])
        self.assertFalse(result["pages"][0]["has_text"])

    def test_08_leading_zero(self):
        """TC08 - Bảo toàn số 0 đầu chuỗi."""
        result = read_pdf(SAMPLE_PDF)

        text = "\n".join(
            page["text"] for page in result["pages"]
        )

        self.assertIn("0123456789", text)
        self.assertIn("0901234567", text)


if __name__ == "__main__":
    unittest.main(verbosity=2)