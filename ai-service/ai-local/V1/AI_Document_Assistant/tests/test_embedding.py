import unittest

import numpy as np

from app.embedding import (
    validate_embeddings,
    embed_texts,
    cosine_similarity
)


class TestEmbedding(unittest.TestCase):

    def test_01_valid_vectors(self):
        """TC01 - Vector hợp lệ."""

        vectors = validate_embeddings(
            [[1, 2, 3], [4, 5, 6]],
            2
        )

        self.assertEqual(vectors.shape, (2, 3))

    def test_02_empty_input(self):
        """TC02 - Danh sách rỗng."""

        with self.assertRaises(ValueError):
            embed_texts([])

    def test_03_empty_text(self):
        """TC03 - Văn bản rỗng."""

        with self.assertRaises(ValueError):
            embed_texts(["   "])

    def test_04_invalid_type(self):
        """TC04 - Sai kiểu dữ liệu."""

        with self.assertRaises(TypeError):
            embed_texts([123])

    def test_05_wrong_count(self):
        """TC05 - Sai số lượng vector."""

        with self.assertRaises(ValueError):
            validate_embeddings([[1, 2]], 2)

    def test_06_nan_vector(self):
        """TC06 - Vector chứa NaN."""

        with self.assertRaises(ValueError):
            validate_embeddings(
                [[1, np.nan]],
                1
            )

    def test_07_infinity_vector(self):
        """TC07 - Vector chứa Infinity."""

        with self.assertRaises(ValueError):
            validate_embeddings(
                [[1, np.inf]],
                1
            )

    def test_08_zero_vector(self):
        """TC08 - Vector bằng 0."""

        with self.assertRaises(ValueError):
            validate_embeddings([[0, 0]], 1)

    def test_09_identical_vectors(self):
        """TC09 - Hai vector giống nhau."""

        score = cosine_similarity(
            [1, 2, 3],
            [1, 2, 3]
        )

        self.assertAlmostEqual(score, 1.0)

    def test_10_orthogonal_vectors(self):
        """TC10 - Hai vector vuông góc."""

        score = cosine_similarity(
            [1, 0],
            [0, 1]
        )

        self.assertAlmostEqual(score, 0.0)

    def test_11_opposite_vectors(self):
        """TC11 - Hai vector ngược hướng."""

        score = cosine_similarity(
            [1, 0],
            [-1, 0]
        )

        self.assertAlmostEqual(score, -1.0)

    def test_12_dimension_mismatch(self):
        """TC12 - Hai vector khác kích thước."""

        with self.assertRaises(ValueError):
            cosine_similarity(
                [1, 2],
                [1, 2, 3]
            )


if __name__ == "__main__":
    unittest.main()