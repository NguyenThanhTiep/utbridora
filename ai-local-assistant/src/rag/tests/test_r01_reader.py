import os
import tempfile
import unittest
from pathlib import Path

import pymupdf

from app.document_reader import read_document
from app.docx_reader import read_docx
from app.pdf_reader import read_pdf
from app.txt_reader import read_txt


PDF_EXPECTED_PAGES = (
    "UT.BRIDORA / LAI-R01 MẪU GIẢ LẬP "
    "Tuyển thực tập sinh Java Backend Đợt tuyển dụng giả lập • Học kỳ hè 2027 "
    "01 Chỉ tiêu Nhóm Mây Xanh tuyển 05 thực tập sinh Java Backend. "
    "Sinh viên làm việc theo cặp và có người hướng dẫn. 02 Thời lượng "
    "Chương trình kéo dài 10 tuần. Mỗi tuần có ba buổi thực hành tại phòng dự án. "
    "03 Nội dung thực tập Sinh viên xây dựng API tra cứu lịch thực tập bằng Spring Boot. "
    "Cuối đợt, từng nhóm trình bày sản phẩm và bộ kiểm thử. "
    "Chỉ dùng kiểm thử Reader • Không tiếp nhận hồ sơ thật 1 / 2",
    "UT.BRIDORA / LAI-R01 MẪU GIẢ LẬP Hướng dẫn đăng ký "
    "Ứng viên đọc kỹ thời hạn và kiểm tra hồ sơ trước khi nộp. "
    "04 Thời hạn Hạn nộp hồ sơ là ngày 14/05/2027. "
    "Hồ sơ nộp sau hạn sẽ được chuyển sang đợt tiếp theo. "
    "05 Thành phần hồ sơ Hồ sơ gồm CV và bản mô tả một dự án cá nhân. "
    "Gộp hai phần vào một tệp PDF có lớp chữ. 06 Xác nhận "
    "Mã tra cứu của đợt tuyển là MX-JAVA-07. "
    "Dùng mã này để đối chiếu thông báo khi kiểm tra trạng thái. "
    "Chỉ dùng kiểm thử Reader • Không tiếp nhận hồ sơ thật 2 / 2",
)

DOCX_EXPECTED_PARAGRAPHS = (
    "UT.BRIDORA    /    LAI-R01     •     DỮ LIỆU GIẢ LẬP",
    "Phiếu nhu cầu tiếp nhận thực tập sinh",
    "Mục 1 - Đơn vị tiếp nhận",
    "Đơn vị tiếp nhận là Xưởng phần mềm Sao Lam.",
    "Đợt thực tập tập trung vào kiểm thử và phát triển giao diện.",
    "Mục 2 - Nhu cầu theo vị trí",
    "Mục 3 - Hướng dẫn đánh giá",
    "Nhóm hướng dẫn nhận báo cáo vào thứ Sáu hằng tuần.",
    "Mỗi báo cáo gồm kết quả đã đạt, lỗi còn tồn tại và kế hoạch tuần sau.",
    "Chỉ dùng kiểm thử nội bộ. Không sử dụng để tuyển dụng.",
)
DOCX_EXPECTED_ROWS = (
    ("Vị trí", "Chỉ tiêu", "Kỹ năng chính"),
    ("Kiểm thử phần mềm", "03 sinh viên", "Viết ca kiểm thử"),
    ("Lập trình giao diện", "02 sinh viên", "React và TypeScript"),
)
TXT_EXPECTED_LINES = (
    "FAQ THỰC TẬP • UT.BRIDORA • DỮ LIỆU GIẢ LẬP",
    "",
    "1. Nộp nhật ký ở đâu?",
    "Sinh viên nộp nhật ký tại mục Hồ sơ thực tập.",
    "",
    "2. Khi nào cần báo vắng?",
    "Sinh viên báo vắng trước buổi thực tập ít nhất 24 giờ.",
    "",
    "3. Đặt tên báo cáo như thế nào?",
    "Tên tệp theo mẫu Nhom_MaDuAn_Tuan.pdf.",
    "",
    "4. Cần làm gì khi đổi nhóm?",
    "Gửi đề nghị cho giảng viên hướng dẫn.",
    "Chỉ chuyển nhóm sau khi được xác nhận.",
)
TXT_EXPECTED_BLOCK_LINES = (1, 3, 4, 6, 7, 9, 10, 12, 13, 14)


def compact(text):
    return " ".join(text.split())


class TestR01ReaderDevelopment(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        fixture_dir = os.environ.get("R01_FIXTURE_DIR")
        if not fixture_dir:
            raise RuntimeError(
                "Set R01_FIXTURE_DIR to the directory containing the "
                "approved R01 development fixtures."
            )

        cls.fixture_dir = Path(fixture_dir).expanduser()
        if not cls.fixture_dir.is_dir():
            raise FileNotFoundError(
                f"R01_FIXTURE_DIR is not a directory: {cls.fixture_dir}"
            )

        required_fixtures = (
            "R01_Tuyen_dung.pdf",
            "R01_Nhu_cau.docx",
            "R01_FAQ.txt",
        )
        missing = [
            name for name in required_fixtures
            if not (cls.fixture_dir / name).is_file()
        ]
        if missing:
            raise FileNotFoundError(
                f"Missing R01 fixture(s) in {cls.fixture_dir}: "
                + ", ".join(missing)
            )

    def fixture(self, name):
        return self.fixture_dir / name

    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.temp_path = Path(self.temp_dir.name)

    def tearDown(self):
        self.temp_dir.cleanup()

    def test_pdf_text_pages_and_metadata(self):
        pdf_fixture = self.fixture("R01_Tuyen_dung.pdf")
        result = read_document(pdf_fixture)
        self.assertEqual(result["file_type"], "PDF")
        self.assertEqual(result["file_name"], pdf_fixture.name)
        self.assertEqual(result["metadata"]["total_pages"], 2)
        self.assertEqual(len(result["pages"]), 2)
        self.assertEqual(result["metadata"]["pages_without_text"], [])
        self.assertTrue(result["has_text"])
        self.assertEqual(
            tuple(compact(page["text"]) for page in result["pages"]),
            PDF_EXPECTED_PAGES,
        )
        self.assertEqual([page["page_number"] for page in result["pages"]], [1, 2])
        self.assertIn("05 thực tập sinh", result["pages"][0]["text"])
        self.assertIn("10 tuần", result["pages"][0]["text"])
        self.assertIn("14/05/2027", result["pages"][1]["text"])
        self.assertIn("MX-JAVA-07", result["pages"][1]["text"])
        self.assertEqual(result["total_characters"], len(result["text"]))
        self.assertEqual(result["file_size_bytes"], pdf_fixture.stat().st_size)

    def test_docx_paragraphs_table_blocks_and_order(self):
        docx_fixture = self.fixture("R01_Nhu_cau.docx")
        result = read_document(docx_fixture)
        self.assertEqual(result["file_type"], "DOCX")
        self.assertEqual(result["metadata"]["total_paragraphs"], 10)
        self.assertEqual(result["metadata"]["total_tables"], 1)
        self.assertEqual(result["metadata"]["total_blocks"], 11)
        self.assertEqual(len(result["blocks"]), 11)
        self.assertEqual(
            [block["block_number"] for block in result["blocks"]],
            list(range(1, 12)),
        )
        paragraphs = [
            block["text"] for block in result["blocks"]
            if block["type"] == "paragraph"
        ]
        self.assertEqual(tuple(paragraphs), DOCX_EXPECTED_PARAGRAPHS)
        table_blocks = [block for block in result["blocks"] if block["type"] == "table"]
        self.assertEqual(len(table_blocks), 1)
        table = table_blocks[0]
        self.assertEqual(table["block_number"], 7)
        self.assertEqual(table["table_number"], 1)
        self.assertEqual(table["row_count"], 3)
        self.assertEqual(tuple(tuple(row) for row in table["rows"]), DOCX_EXPECTED_ROWS)
        self.assertTrue(all(len(row) == 3 for row in table["rows"]))
        self.assertEqual(
            table["text"],
            "Vị trí | Chỉ tiêu | Kỹ năng chính\n"
            "Kiểm thử phần mềm | 03 sinh viên | Viết ca kiểm thử\n"
            "Lập trình giao diện | 02 sinh viên | React và TypeScript",
        )
        self.assertEqual(result["total_characters"], len(result["text"]))
        self.assertEqual(result["file_size_bytes"], docx_fixture.stat().st_size)

    def test_txt_utf8_content_line_count_and_source_positions(self):
        txt_fixture = self.fixture("R01_FAQ.txt")
        result = read_document(txt_fixture)
        self.assertEqual(result["file_type"], "TXT")
        self.assertEqual(result["metadata"]["total_lines"], 14)
        self.assertEqual(result["metadata"]["non_empty_lines"], 10)
        self.assertEqual(tuple(result["text"].splitlines()), TXT_EXPECTED_LINES)
        self.assertEqual(
            tuple(block["line_number"] for block in result["blocks"]),
            TXT_EXPECTED_BLOCK_LINES,
        )
        self.assertEqual(
            tuple(block["text"] for block in result["blocks"]),
            tuple(TXT_EXPECTED_LINES[number - 1] for number in TXT_EXPECTED_BLOCK_LINES),
        )
        self.assertIn("1. Nộp nhật ký ở đâu?", result["text"])
        self.assertIn("Sinh viên nộp nhật ký tại mục Hồ sơ thực tập.", result["text"])
        self.assertIn("2. Khi nào cần báo vắng?", result["text"])
        self.assertIn("Sinh viên báo vắng trước buổi thực tập ít nhất 24 giờ.", result["text"])
        self.assertIn("3. Đặt tên báo cáo như thế nào?", result["text"])
        self.assertIn("Tên tệp theo mẫu Nhom_MaDuAn_Tuan.pdf.", result["text"])
        self.assertIn("4. Cần làm gì khi đổi nhóm?", result["text"])
        self.assertIn("Chỉ chuyển nhóm sau khi được xác nhận.", result["text"])
        self.assertEqual(result["file_size_bytes"], txt_fixture.stat().st_size)

    def test_missing_files(self):
        for suffix, reader in (
            (".pdf", read_pdf),
            (".docx", read_docx),
            (".txt", read_txt),
        ):
            with self.subTest(suffix=suffix):
                with self.assertRaises(FileNotFoundError):
                    reader(self.temp_path / ("missing" + suffix))
        with self.assertRaises(FileNotFoundError):
            read_document(self.temp_path / "missing.pdf")

    def test_empty_files(self):
        empty_txt = self.temp_path / "empty.txt"
        empty_txt.write_bytes(b"")
        result = read_txt(empty_txt)
        self.assertEqual(result["text"], "")
        self.assertEqual(result["total_lines"], 0)
        self.assertFalse(result["has_text"])

        for suffix in (".pdf", ".docx"):
            with self.subTest(suffix=suffix):
                path = self.temp_path / ("empty" + suffix)
                path.write_bytes(b"")
                with self.assertRaises(ValueError):
                    read_document(path)

    def test_unsupported_and_wrong_extensions(self):
        docx_fixture = self.fixture("R01_Nhu_cau.docx")
        txt_fixture = self.fixture("R01_FAQ.txt")
        unsupported = self.temp_path / "unsupported.xlsx"
        unsupported.write_bytes(b"not a supported document")
        with self.assertRaises(ValueError):
            read_document(unsupported)
        with self.assertRaises(ValueError):
            read_pdf(txt_fixture)
        with self.assertRaises(ValueError):
            read_docx(txt_fixture)
        with self.assertRaises(ValueError):
            read_txt(docx_fixture)

    def test_corrupted_pdf(self):
        path = self.temp_path / "corrupt.pdf"
        path.write_bytes(b"not a PDF")
        with self.assertRaises(ValueError):
            read_pdf(path)

    def test_corrupted_docx(self):
        path = self.temp_path / "corrupt.docx"
        path.write_bytes(b"not a DOCX package")
        with self.assertRaises(ValueError):
            read_docx(path)

    def test_image_only_pdf_has_no_text_and_no_ocr(self):
        pdf_fixture = self.fixture("R01_Tuyen_dung.pdf")
        with pymupdf.open(pdf_fixture) as source:
            pixmap = source[0].get_pixmap()
            image = pixmap.tobytes("png")
            width, height = pixmap.width, pixmap.height
        path = self.temp_path / "image_only.pdf"
        with pymupdf.open() as document:
            page = document.new_page(width=width, height=height)
            page.insert_image(page.rect, stream=image)
            document.save(path)

        result = read_document(path)
        self.assertEqual(result["metadata"]["total_pages"], 1)
        self.assertEqual(result["metadata"]["pages_without_text"], [1])
        self.assertEqual(result["pages"][0]["text"], "")
        self.assertFalse(result["has_text"])
        self.assertEqual(result["text"], "")

    def test_mixed_pdf_text_and_image_pages(self):
        pdf_fixture = self.fixture("R01_Tuyen_dung.pdf")
        with pymupdf.open(pdf_fixture) as source:
            pixmap = source[0].get_pixmap()
            image = pixmap.tobytes("png")
            width, height = pixmap.width, pixmap.height

        first_page_text = "R01 mixed PDF page one marker"
        last_page_text = "R01 mixed PDF page three marker"
        path = self.temp_path / "mixed.pdf"
        with pymupdf.open() as document:
            first_page = document.new_page(width=width, height=height)
            first_page.insert_text((72, 72), first_page_text)

            image_page = document.new_page(width=width, height=height)
            image_page.insert_image(image_page.rect, stream=image)

            last_page = document.new_page(width=width, height=height)
            last_page.insert_text((72, 72), last_page_text)
            document.save(path)

        result = read_pdf(path)
        self.assertEqual(result["total_pages"], 3)
        self.assertEqual(
            [page["page_number"] for page in result["pages"]],
            [1, 2, 3],
        )
        self.assertIn(first_page_text, result["pages"][0]["text"])
        self.assertEqual(result["pages"][1]["text"], "")
        self.assertFalse(result["pages"][1]["has_text"])
        self.assertIn(last_page_text, result["pages"][2]["text"])
        self.assertTrue(result["pages"][0]["has_text"])
        self.assertTrue(result["pages"][2]["has_text"])
        self.assertEqual(result["pages_without_text"], [2])
        self.assertEqual(
            result["total_characters"],
            sum(page["character_count"] for page in result["pages"]),
        )

    def test_invalid_utf8_txt(self):
        path = self.temp_path / "invalid.txt"
        path.write_bytes(b"\xff\xfe\xfa")
        with self.assertRaises(ValueError):
            read_txt(path)

    def test_utf8_bom_txt(self):
        path = self.temp_path / "bom.txt"
        path.write_text("Câu hỏi\nCâu trả lời\n", encoding="utf-8-sig")
        result = read_txt(path)
        self.assertEqual(result["text"], "Câu hỏi\nCâu trả lời\n")
        self.assertEqual(result["total_lines"], 2)
        self.assertTrue(result["has_text"])


if __name__ == "__main__":
    unittest.main(verbosity=2)