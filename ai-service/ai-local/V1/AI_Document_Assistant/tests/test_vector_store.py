import unittest
import tempfile
from pathlib import Path

import numpy as np

from app.vector_store import VectorStore


class TestVectorStore(unittest.TestCase):

    def setUp(self):

        self.temp_dir = tempfile.TemporaryDirectory()

        self.db_path = (
            Path(self.temp_dir.name) / "test.db"
        )

        self.store = VectorStore(self.db_path)

        self.chunks = [
            {
                "chunk_id": "HS001_0001",
                "file_name": "HS001.pdf",
                "file_type": "PDF",
                "page_number": 1,
                "chunk_index": 1,
                "start_char": 0,
                "end_char": 12,
                "text": "Nguyễn Văn A"
            }
        ]

        self.vectors = np.array(
            [[0.1, 0.2, 0.3]],
            dtype=np.float32
        )

    def tearDown(self):

        self.store.close()
        self.temp_dir.cleanup()

    def insert_sample(self):

        self.store.insert_vectors(
            self.chunks,
            self.vectors,
            "bge-m3"
        )

    def test_01_create_database(self):
        """TC01 - Khởi tạo database."""

        self.assertTrue(self.db_path.is_file())

    def test_02_empty_database(self):
        """TC02 - Database ban đầu rỗng."""

        self.assertEqual(
            self.store.count_vectors(), 0
        )

    def test_03_insert_vector(self):
        """TC03 - Lưu vector."""

        self.insert_sample()

        self.assertEqual(
            self.store.count_vectors(), 1
        )

    def test_04_count_documents(self):
        """TC04 - Đếm tài liệu."""

        self.insert_sample()

        self.assertEqual(
            self.store.count_documents(), 1
        )

    def test_05_vector_integrity(self):
        """TC05 - Bảo toàn giá trị vector."""

        self.insert_sample()

        data = self.store.get_all()

        np.testing.assert_array_equal(
            data[0]["vector"],
            self.vectors[0]
        )

    def test_06_vietnamese(self):
        """TC06 - Bảo toàn tiếng Việt."""

        self.insert_sample()

        data = self.store.get_all()

        self.assertEqual(
            data[0]["content"],
            "Nguyễn Văn A"
        )

    def test_07_metadata(self):
        """TC07 - Bảo toàn thông tin nguồn."""

        self.insert_sample()

        item = self.store.get_all()[0]

        self.assertEqual(item["file_name"], "HS001.pdf")
        self.assertEqual(item["page_number"], 1)
        self.assertEqual(item["model"], "bge-m3")
        self.assertEqual(item["dimensions"], 3)

    def test_08_duplicate_insert(self):
        """TC08 - Không nhân đôi dữ liệu."""

        self.insert_sample()
        self.insert_sample()

        self.assertEqual(
            self.store.count_vectors(), 1
        )

    def test_09_invalid_count(self):
        """TC09 - Số vector không khớp."""

        with self.assertRaises(ValueError):

            self.store.insert_vectors(
                self.chunks,
                np.ones((2, 3)),
                "bge-m3"
            )

    def test_10_invalid_vector(self):
        """TC10 - Vector chứa NaN."""

        with self.assertRaises(ValueError):

            self.store.insert_vectors(
                self.chunks,
                np.array([[1, np.nan, 3]]),
                "bge-m3"
            )

    def test_11_model_mismatch(self):
        """TC11 - Model không tương thích."""

        self.insert_sample()

        with self.assertRaises(ValueError):

            self.store.insert_vectors(
                self.chunks,
                self.vectors,
                "other-model"
            )

    def test_12_persistence(self):
        """TC12 - Kiểm tra dữ liệu sau khi mở lại."""

        self.insert_sample()

        self.store.close()

        self.store = VectorStore(self.db_path)

        self.assertEqual(
            self.store.count_vectors(), 1
        )

        item = self.store.get_all()[0]

        self.assertEqual(
            item["content"],
            "Nguyễn Văn A"
        )


if __name__ == "__main__":
    unittest.main()