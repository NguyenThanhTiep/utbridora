import unittest
import tempfile
from pathlib import Path

import numpy as np

from app.semantic_search import (
    rank_vectors,
    semantic_search
)


class TestSemanticSearch(unittest.TestCase):

    def setUp(self):

        self.query = np.array(
            [1.0, 0.0]
        )

        self.records = []

        samples = [
            ("A.pdf", [1.0, 0.0]),
            ("B.docx", [0.8, 0.6]),
            ("C.txt", [0.0, 1.0])
        ]

        for index, (name, vector) in enumerate(
            samples,
            start=1
        ):

            self.records.append({
                "chunk_id": f"chunk_{index}",
                "file_name": name,
                "file_type": name.split(".")[-1].upper(),
                "page_number": 1 if name.endswith(".pdf") else None,
                "chunk_index": index,
                "start_char": 0,
                "end_char": 12,
                "model": "bge-m3",
                "content": "Nguyễn Văn A",
                "vector": np.array(vector)
            })

    def test_01_top_k(self):
        """TC01 - Giới hạn số kết quả."""

        results = rank_vectors(
            self.query,
            self.records,
            top_k=2
        )

        self.assertEqual(len(results), 2)

    def test_02_ranking(self):
        """TC02 - Xếp hạng kết quả."""

        results = rank_vectors(
            self.query,
            self.records
        )

        self.assertEqual(
            results[0]["file_name"],
            "A.pdf"
        )

        self.assertEqual(
            results[1]["file_name"],
            "B.docx"
        )

    def test_03_score_order(self):
        """TC03 - Điểm giảm dần."""

        results = rank_vectors(
            self.query,
            self.records
        )

        scores = [
            item["score"]
            for item in results
        ]

        self.assertEqual(
            scores,
            sorted(scores, reverse=True)
        )

    def test_04_threshold(self):
        """TC04 - Lọc theo ngưỡng điểm."""

        results = rank_vectors(
            self.query,
            self.records,
            min_score=0.9
        )

        self.assertEqual(len(results), 1)

    def test_05_file_filter(self):
        """TC05 - Lọc theo tài liệu."""

        results = rank_vectors(
            self.query,
            self.records,
            file_name="B.docx"
        )

        self.assertEqual(len(results), 1)

        self.assertEqual(
            results[0]["file_name"],
            "B.docx"
        )

    def test_06_missing_document(self):
        """TC06 - Tài liệu không tồn tại."""

        results = rank_vectors(
            self.query,
            self.records,
            file_name="missing.pdf"
        )

        self.assertEqual(results, [])

    def test_07_empty_records(self):
        """TC07 - Kho dữ liệu rỗng."""

        self.assertEqual(
            rank_vectors(self.query, []),
            []
        )

    def test_08_invalid_top_k(self):
        """TC08 - Top-K không hợp lệ."""

        with self.assertRaises(ValueError):
            rank_vectors(
                self.query,
                self.records,
                top_k=0
            )

    def test_09_invalid_threshold(self):
        """TC09 - Ngưỡng điểm không hợp lệ."""

        with self.assertRaises(ValueError):
            rank_vectors(
                self.query,
                self.records,
                min_score=1.5
            )

    def test_10_empty_query(self):
        """TC10 - Câu hỏi rỗng."""

        with self.assertRaises(ValueError):
            semantic_search("   ")

    def test_11_source_metadata(self):
        """TC11 - Bảo toàn nguồn trích dẫn."""

        results = rank_vectors(
            self.query,
            self.records
        )

        self.assertEqual(
            results[0]["page_number"],
            1
        )

        self.assertEqual(
            results[0]["content"],
            "Nguyễn Văn A"
        )

        self.assertEqual(
            results[0]["rank"],
            1
        )

    def test_12_missing_database(self):
        """TC12 - Database không tồn tại."""

        with tempfile.TemporaryDirectory() as temp:

            path = Path(temp) / "missing.db"

            with self.assertRaises(FileNotFoundError):
                semantic_search(
                    "Tên doanh nghiệp",
                    db_path=path
                )

    def test_13_model_mismatch(self):
        """TC13 - Model không tương thích."""

        self.records[0]["model"] = "other-model"

        with self.assertRaises(ValueError):
            rank_vectors(
                self.query,
                self.records
            )

    def test_14_large_top_k(self):
        """TC14 - Top-K lớn hơn số vector."""

        results = rank_vectors(
            self.query,
            self.records,
            top_k=100
        )

        self.assertEqual(len(results), 3)

    def test_15_invalid_query_type(self):
        """TC15 - Câu hỏi sai kiểu dữ liệu."""

        with self.assertRaises(TypeError):
            semantic_search(123)


if __name__ == "__main__":
    unittest.main()