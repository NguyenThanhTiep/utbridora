import json
import time
from pathlib import Path

import numpy as np

from app.vector_store import VectorStore


BASE_DIR = Path(__file__).resolve().parent.parent

EMBEDDING_DIR = BASE_DIR / "outputs" / "embeddings"

DATABASE_DIR = BASE_DIR / "outputs" / "vector_db"

DATABASE_PATH = DATABASE_DIR / "utbridora_vectors.db"


def main():

    print("===== UT.BRIDORA VECTOR STORAGE =====")

    start_time = time.perf_counter()

    vector_path = EMBEDDING_DIR / "embeddings.npy"
    metadata_path = EMBEDDING_DIR / "metadata.json"

    # Kiểm tra dữ liệu đầu vào
    if not vector_path.is_file():
        raise FileNotFoundError(vector_path)

    if not metadata_path.is_file():
        raise FileNotFoundError(metadata_path)

    # Đọc vector đã tạo ở bước 9.10
    vectors = np.load(
        vector_path,
        allow_pickle=False
    )

    metadata = json.loads(
        metadata_path.read_text(encoding="utf-8")
    )

    chunks = metadata["chunks"]
    model = metadata["model"]

    if vectors.shape != (
        metadata["total_vectors"],
        metadata["dimensions"]
    ):
        raise ValueError(
            "Kích thước vector không khớp metadata."
        )

    for index, chunk in enumerate(chunks):

        if chunk["vector_index"] != index:
            raise ValueError(
                "Thứ tự vector không khớp metadata."
            )

    print("Model:", model)
    print("Số vector đầu vào:", len(vectors))
    print("Số chiều:", vectors.shape[1])
    print("Số chunk:", len(chunks))

    # Tạo database và lưu vector
    with VectorStore(DATABASE_PATH) as store:

        store.insert_vectors(
            chunks,
            vectors,
            model
        )

    # Mở lại database để kiểm tra lưu trữ
    with VectorStore(DATABASE_PATH) as store:

        saved_data = store.get_all()

        saved_by_id = {
            item["chunk_id"]: item
            for item in saved_data
        }

        print("\n===== DATABASE STATISTICS =====")

        print("Số tài liệu:", store.count_documents())
        print("Tổng vector:", store.count_vectors())

        for item in store.get_statistics():

            print("\nTài liệu:", item["file_name"])
            print("Định dạng:", item["file_type"])
            print("Số vector:", item["total_vectors"])
            print("Số chiều:", item["dimensions"])

        # Kiểm tra từng vector sau khi lưu
        for index, chunk in enumerate(chunks):

            chunk_id = chunk["chunk_id"]

            if chunk_id not in saved_by_id:
                raise ValueError(
                    f"Thiếu chunk: {chunk_id}"
                )

            saved = saved_by_id[chunk_id]

            if not np.array_equal(
                saved["vector"],
                vectors[index]
            ):
                raise ValueError(
                    f"Vector không khớp: {chunk_id}"
                )

            if saved["content"] != chunk["text"]:
                raise ValueError(
                    f"Nội dung không khớp: {chunk_id}"
                )

            for key in (
                "file_name",
                "file_type",
                "page_number",
                "chunk_index",
                "start_char",
                "end_char"
            ):

                if saved[key] != chunk[key]:
                    raise ValueError(
                        f"Metadata không khớp: {key}"
                    )

        print("\n===== VALIDATION =====")
        print("Vector integrity: PASS")
        print("Content integrity: PASS")
        print("Metadata integrity: PASS")
        print("Database reopen: PASS")

        integrity = store.connection.execute(
            "PRAGMA integrity_check"
        ).fetchone()[0]

        print("SQLite integrity:", integrity)

        if integrity != "ok":
            raise ValueError(
                "Database không đảm bảo toàn vẹn."
            )

        total_vectors = store.count_vectors()
        total_documents = store.count_documents()

    elapsed = time.perf_counter() - start_time

    print("\n===== VECTOR DATABASE SUMMARY =====")
    print("Database:", DATABASE_PATH)
    print("Documents:", total_documents)
    print("Vectors:", total_vectors)
    print("Dimensions:", vectors.shape[1])
    print("Database size:", DATABASE_PATH.stat().st_size, "bytes")
    print("Thời gian:", round(elapsed, 4), "giây")
    print("VECTOR DATABASE CREATED SUCCESSFULLY")


if __name__ == "__main__":
    main()