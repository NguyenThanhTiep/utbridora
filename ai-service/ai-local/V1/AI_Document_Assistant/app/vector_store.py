import sqlite3
from pathlib import Path

import numpy as np


class VectorStore:
    """
    Kho lưu trữ vector local.
    Dự án AI Document Assistant - UT.Bridora.
    """

    def __init__(self, db_path: str | Path):

        self.db_path = Path(db_path)

        self.db_path.parent.mkdir(
            parents=True,
            exist_ok=True
        )

        self.connection = sqlite3.connect(
            self.db_path
        )

        self.connection.row_factory = sqlite3.Row

        self.create_tables()

    def create_tables(self):
        """Khởi tạo bảng lưu trữ vector."""

        self.connection.execute(
            """
            CREATE TABLE IF NOT EXISTS embeddings (
                chunk_id TEXT PRIMARY KEY,
                file_name TEXT NOT NULL,
                file_type TEXT NOT NULL,
                page_number INTEGER,
                chunk_index INTEGER NOT NULL,
                start_char INTEGER NOT NULL,
                end_char INTEGER NOT NULL,
                content TEXT NOT NULL,
                model TEXT NOT NULL,
                dimensions INTEGER NOT NULL,
                vector BLOB NOT NULL
            )
            """
        )

        self.connection.execute(
            """
            CREATE INDEX IF NOT EXISTS idx_file_name
            ON embeddings(file_name)
            """
        )

        self.connection.commit()

    def insert_vectors(
        self,
        chunks: list,
        vectors: np.ndarray,
        model: str
    ):
        """Thêm hoặc cập nhật dữ liệu vector."""

        vectors = np.asarray(
            vectors,
            dtype=np.float32
        )

        if vectors.ndim != 2:
            raise ValueError(
                "Ma trận vector không hợp lệ."
            )

        if len(chunks) != len(vectors):
            raise ValueError(
                "Số chunk và vector không khớp."
            )

        if not chunks or vectors.shape[1] == 0:
            raise ValueError("Dữ liệu vector rỗng.")

        if not np.isfinite(vectors).all():
            raise ValueError(
                "Vector chứa NaN hoặc Infinity."
            )

        if np.any(
            np.linalg.norm(vectors, axis=1) == 0
        ):
            raise ValueError("Vector bằng 0.")

        ids = [
            chunk["chunk_id"]
            for chunk in chunks
        ]

        if len(ids) != len(set(ids)):
            raise ValueError("Chunk ID bị trùng.")

        existing = self.connection.execute(
            """
            SELECT model, dimensions
            FROM embeddings
            LIMIT 1
            """
        ).fetchone()

        if existing is not None:
            if (
                existing["model"] != model
                or existing["dimensions"] != vectors.shape[1]
            ):
                raise ValueError(
                    "Model hoặc số chiều không tương thích."
                )

        with self.connection:

            # Thay thế đầy đủ các chunk của từng file
            # để tránh giữ lại chunk cũ khi cập nhật.
            file_names = {
                chunk["file_name"]
                for chunk in chunks
            }

            for file_name in file_names:
                self.connection.execute(
                    """
                    DELETE FROM embeddings
                    WHERE file_name = ?
                    """,
                    (file_name,)
                )

            for chunk, vector in zip(chunks, vectors):

                self.connection.execute(
                    """
                    INSERT INTO embeddings (
                        chunk_id,
                        file_name,
                        file_type,
                        page_number,
                        chunk_index,
                        start_char,
                        end_char,
                        content,
                        model,
                        dimensions,
                        vector
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        chunk["chunk_id"],
                        chunk["file_name"],
                        chunk["file_type"],
                        chunk["page_number"],
                        chunk["chunk_index"],
                        chunk["start_char"],
                        chunk["end_char"],
                        chunk["text"],
                        model,
                        len(vector),
                        vector.tobytes()
                    )
                )

    def count_vectors(self):
        """Đếm tổng số vector."""

        return self.connection.execute(
            "SELECT COUNT(*) FROM embeddings"
        ).fetchone()[0]

    def count_documents(self):
        """Đếm số tài liệu."""

        return self.connection.execute(
            """
            SELECT COUNT(DISTINCT file_name)
            FROM embeddings
            """
        ).fetchone()[0]

    def get_all(self):
        """Đọc tất cả vector và metadata."""

        rows = self.connection.execute(
            """
            SELECT *
            FROM embeddings
            ORDER BY file_name, chunk_index
            """
        ).fetchall()

        results = []

        for row in rows:

            item = dict(row)

            item["vector"] = np.frombuffer(
                row["vector"],
                dtype=np.float32
            ).copy()

            if len(item["vector"]) != item["dimensions"]:
                raise ValueError(
                    "Vector lưu trữ sai kích thước."
                )

            results.append(item)

        return results

    def get_statistics(self):
        """Thống kê vector theo tài liệu."""

        rows = self.connection.execute(
            """
            SELECT
                file_name,
                file_type,
                model,
                dimensions,
                COUNT(*) AS total_vectors
            FROM embeddings
            GROUP BY
                file_name,
                file_type,
                model,
                dimensions
            ORDER BY file_name
            """
        ).fetchall()

        return [dict(row) for row in rows]

    def close(self):
        """Đóng kết nối database."""

        self.connection.close()

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc_value, traceback):
        self.close()