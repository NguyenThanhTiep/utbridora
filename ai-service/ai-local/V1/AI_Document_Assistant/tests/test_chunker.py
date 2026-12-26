import unittest

from app.chunker import chunk_document


def create_document(text: str) -> dict:
    """Tạo tài liệu giả lập để kiểm thử."""

    return {
        "file_name": "sample.txt",
        "file_type": "TXT",
        "cleaned_text": text
    }


class TestChunker(unittest.TestCase):

    def test_01_empty_text(self):
        """TC01 - Văn bản rỗng."""

        document = create_document("   \n ")

        self.assertEqual(
            chunk_document(document),
            []
        )

    def test_02_short_text(self):
        """TC02 - Văn bản ngắn."""

        document = create_document("Đào Vĩnh Hưng")

        chunks = chunk_document(document)

        self.assertEqual(len(chunks), 1)
        self.assertEqual(
            chunks[0]["text"],
            "Đào Vĩnh Hưng"
        )

    def test_03_exact_size(self):
        """TC03 - Văn bản đúng kích thước chunk."""

        document = create_document("A" * 240)

        chunks = chunk_document(document)

        self.assertEqual(len(chunks), 1)
        self.assertEqual(
            chunks[0]["character_count"],
            240
        )

    def test_04_no_overlap(self):
        """TC04 - Chia văn bản không chồng lấn."""

        document = create_document("ABCDEF")

        chunks = chunk_document(
            document,
            chunk_size=3,
            overlap=0
        )

        self.assertEqual(len(chunks), 2)
        self.assertEqual(chunks[0]["text"], "ABC")
        self.assertEqual(chunks[1]["text"], "DEF")

    def test_05_invalid_parameters(self):
        """TC05 - Kiểm tra tham số không hợp lệ."""

        document = create_document("UT.Bridora")

        for size, overlap in [
            (0, 0),
            (5, -1),
            (5, 5),
            (5, 6)
        ]:

            with self.subTest(
                size=size,
                overlap=overlap
            ):
                with self.assertRaises(ValueError):
                    chunk_document(
                        document,
                        chunk_size=size,
                        overlap=overlap
                    )

    def test_06_overlap(self):
        """TC06 - Kiểm tra nội dung chồng lấn."""

        document = create_document("ABCDEFGH")

        chunks = chunk_document(
            document,
            chunk_size=5,
            overlap=2
        )

        self.assertEqual(len(chunks), 2)

        self.assertEqual(
            chunks[0]["text"][-2:],
            chunks[1]["text"][:2]
        )

    def test_07_reconstruction(self):
        """TC07 - Khôi phục đầy đủ nội dung."""

        text = (
            "Nguyễn Văn A | 0123456789\n"
            "Đà Nẵng\n"
        ) * 50

        document = create_document(text)

        chunks = chunk_document(document)

        reconstructed = chunks[0]["text"]

        for chunk in chunks[1:]:
            reconstructed += chunk["text"][40:]

        self.assertEqual(reconstructed, text)

    def test_08_positions(self):
        """TC08 - Kiểm tra vị trí và giới hạn ký tự."""

        text = (
            "contact@example.com 0901234567\n"
        ) * 40

        chunks = chunk_document(
            create_document(text)
        )

        for chunk in chunks:

            start = chunk["start_char"]
            end = chunk["end_char"]

            self.assertEqual(
                chunk["text"],
                text[start:end]
            )

            self.assertLessEqual(
                chunk["character_count"],
                240
            )

    def test_09_unique_ids(self):
        """TC09 - Kiểm tra mã chunk không trùng."""

        document = create_document("X" * 1000)

        chunks = chunk_document(document)

        ids = [
            chunk["chunk_id"]
            for chunk in chunks
        ]

        self.assertEqual(
            len(ids),
            len(set(ids))
        )

    def test_10_pdf_source(self):
        """TC10 - Giữ đúng trang PDF và bỏ trang trắng."""

        document = {
            "file_name": "sample.pdf",
            "file_type": "PDF",
            "cleaned_text": "Trang một\n\nTrang ba",
            "pages": [
                {
                    "page_number": 1,
                    "cleaned_text": "Trang một"
                },
                {
                    "page_number": 2,
                    "cleaned_text": ""
                },
                {
                    "page_number": 3,
                    "cleaned_text": "Trang ba"
                }
            ]
        }

        chunks = chunk_document(document)

        self.assertEqual(len(chunks), 2)
        self.assertEqual(chunks[0]["page_number"], 1)
        self.assertEqual(chunks[1]["page_number"], 3)
        self.assertEqual(chunks[0]["text"], "Trang một")
        self.assertEqual(chunks[1]["text"], "Trang ba")


if __name__ == "__main__":
    unittest.main()