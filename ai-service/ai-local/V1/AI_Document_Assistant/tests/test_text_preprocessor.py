import unittest
import unicodedata
from copy import deepcopy
from pathlib import Path

from app.document_reader import read_document
from app.text_preprocessor import clean_text, preprocess_document


BASE_DIR = Path(__file__).resolve().parent.parent

FILES = [
    BASE_DIR / "data" / "Ho_so_gia_lap_UTBridora.pdf",
    BASE_DIR / "data" / "HS002.docx",
    BASE_DIR / "data" / "HS002.txt",
]


class TestTextPreprocessor(unittest.TestCase):

    def test_01_extra_spaces(self):
        """TC01 - Loại bỏ khoảng trắng dư thừa."""
        self.assertEqual(
            clean_text("  Đào    Vĩnh    Hưng  "),
            "Đào Vĩnh Hưng"
        )

    def test_02_empty_text(self):
        """TC02 - Văn bản rỗng."""
        self.assertEqual(clean_text(""), "")

    def test_03_whitespace_only(self):
        """TC03 - Văn bản chỉ chứa khoảng trắng."""
        self.assertEqual(clean_text("   \n\t  "), "")

    def test_04_unicode_nfc(self):
        """TC04 - Chuẩn hóa Unicode NFC."""
        text = unicodedata.normalize(
            "NFD", "Nguyễn Văn A"
        )

        self.assertEqual(clean_text(text), "Nguyễn Văn A")

    def test_05_line_endings(self):
        """TC05 - Chuẩn hóa xuống dòng."""
        self.assertEqual(
            clean_text("ABC\r\nDEF\rGHI"),
            "ABC\nDEF\nGHI"
        )

    def test_06_multiple_blank_lines(self):
        """TC06 - Xử lý dòng trống liên tiếp."""
        self.assertEqual(
            clean_text("ABC\n\n\n\nDEF"),
            "ABC\n\nDEF"
        )

    def test_07_remove_bom(self):
        """TC07 - Loại bỏ BOM đầu văn bản."""
        self.assertEqual(
            clean_text("\ufeffUT.Bridora"),
            "UT.Bridora"
        )

    def test_08_special_spaces(self):
        """TC08 - Chuẩn hóa khoảng trắng đặc biệt."""
        self.assertEqual(
            clean_text("UT\u00a0Bridora"),
            "UT Bridora"
        )

    def test_09_control_characters(self):
        """TC09 - Xử lý ký tự điều khiển."""
        self.assertEqual(
            clean_text("ABC\x00DEF"),
            "ABC DEF"
        )

    def test_10_invalid_input(self):
        """TC10 - Dữ liệu sai kiểu."""
        with self.assertRaises(TypeError):
            clean_text(None)

        with self.assertRaises(TypeError):
            preprocess_document([])

    def test_11_missing_text(self):
        """TC11 - Tài liệu thiếu trường text."""
        with self.assertRaises(ValueError):
            preprocess_document({})

    def test_12_preserve_business_data(self):
        """TC12 - Bảo toàn thông tin doanh nghiệp."""
        for path in FILES:
            with self.subTest(file=path.name):
                result = preprocess_document(
                    read_document(path)
                )

                text = result["cleaned_text"]

                self.assertIn("0123456789", text)
                self.assertIn("0901234567", text)
                self.assertIn("contact@example.com", text)
                self.assertIn("Nguyễn Văn A", text)
                self.assertIn("Đà Nẵng", text)

    def test_13_preserve_original(self):
        """TC13 - Không thay đổi dữ liệu gốc."""
        for path in FILES:
            with self.subTest(file=path.name):
                document = read_document(path)
                backup = deepcopy(document)

                result = preprocess_document(document)

                self.assertEqual(document, backup)
                self.assertEqual(
                    result["original_text"],
                    backup["text"]
                )

                self.assertEqual(
                    result["metadata"],
                    backup["metadata"]
                )

    def test_14_preserve_source(self):
        """TC14 - Kiểm tra thông tin nguồn."""
        for path in FILES:
            with self.subTest(file=path.name):
                document = read_document(path)
                result = preprocess_document(document)

                self.assertEqual(
                    result["file_name"],
                    document["file_name"]
                )

                for key in ("pages", "blocks"):
                    self.assertEqual(
                        len(result[key]),
                        len(document[key])
                    )

                    for original, processed in zip(
                        document[key], result[key]
                    ):
                        for field, value in original.items():
                            self.assertEqual(
                                processed[field], value
                            )

                        if "text" in original:
                            self.assertEqual(
                                processed["cleaned_text"],
                                clean_text(original["text"])
                            )

    def test_15_idempotency(self):
        """TC15 - Làm sạch nhiều lần cho cùng kết quả."""
        for path in FILES:
            with self.subTest(file=path.name):
                document = read_document(path)

                first = clean_text(document["text"])
                second = clean_text(first)

                self.assertEqual(first, second)


if __name__ == "__main__":
    unittest.main()