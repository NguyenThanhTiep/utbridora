import json
import time
from pathlib import Path

import numpy as np

from app.embedding import (
    EMBEDDING_MODEL,
    embed_texts,
    embed_query,
    cosine_similarity
)


BASE_DIR = Path(__file__).resolve().parent.parent

INPUT_DIR = BASE_DIR / "outputs" / "chunks"
OUTPUT_DIR = BASE_DIR / "outputs" / "embeddings"

INPUT_FILES = [
    "Ho_so_gia_lap_UTBridora_pdf_chunks.json",
    "HS002_docx_chunks.json",
    "HS002_txt_chunks.json"
]


def load_chunks():
    """Đọc dữ liệu chunk từ bước 9.9."""

    chunks = []

    for file_name in INPUT_FILES:

        path = INPUT_DIR / file_name

        if not path.is_file():
            raise FileNotFoundError(
                f"Không tìm thấy file: {path}"
            )

        data = json.loads(
            path.read_text(encoding="utf-8")
        )

        if len(data["chunks"]) != data["total_chunks"]:
            raise ValueError(
                f"Số chunk không khớp: {file_name}"
            )

        chunks.extend(data["chunks"])

    if not chunks:
        raise ValueError("Không có dữ liệu chunk.")

    ids = [chunk["chunk_id"] for chunk in chunks]

    if len(ids) != len(set(ids)):
        raise ValueError("Phát hiện chunk ID trùng nhau.")

    return chunks


def search_demo(chunks, vectors):
    """Thử nghiệm tìm kiếm ngữ nghĩa."""

    questions = [
        "Mã doanh nghiệp là gì?",
        "Địa chỉ công ty ở đâu?",
        "Số điện thoại liên hệ là gì?",
        "Hồ sơ đang ở trạng thái nào?"
    ]

    print("\n===== SEMANTIC SEARCH DEMO =====")

    for question in questions:

        query_vector = embed_query(question)

        scores = [
            cosine_similarity(query_vector, vector)
            for vector in vectors
        ]

        best_index = int(np.argmax(scores))

        best_chunk = chunks[best_index]

        print("\n" + "=" * 55)
        print("Câu hỏi:", question)
        print("Nguồn:", best_chunk["file_name"])
        print("Trang:", best_chunk["page_number"])
        print("Chunk ID:", best_chunk["chunk_id"])
        print("Cosine similarity:", round(scores[best_index], 4))
        print("Nội dung truy xuất:")
        print(best_chunk["text"])


def main():

    OUTPUT_DIR.mkdir(
        parents=True,
        exist_ok=True
    )

    print("===== UT.BRIDORA LOCAL EMBEDDING =====")

    chunks = load_chunks()

    texts = [
        chunk["text"]
        for chunk in chunks
    ]

    print("Mô hình:", EMBEDDING_MODEL)
    print("Tổng tài liệu:", len(INPUT_FILES))
    print("Tổng chunk:", len(chunks))
    print("Đang tạo vector...")

    start_time = time.perf_counter()

    vectors = embed_texts(texts)

    elapsed = time.perf_counter() - start_time

    print("\n===== EMBEDDING RESULT =====")
    print("Số vector:", vectors.shape[0])
    print("Số chiều:", vectors.shape[1])
    print("Kiểu dữ liệu:", vectors.dtype)
    print("Thời gian:", round(elapsed, 3), "giây")
    print("Có NaN:", bool(np.isnan(vectors).any()))
    print("Có Infinity:", bool(np.isinf(vectors).any()))

    print("\n10 giá trị đầu tiên của vector đầu:")
    print(vectors[0][:10])

    # Lưu vector NumPy
    vector_path = OUTPUT_DIR / "embeddings.npy"

    np.save(
        vector_path,
        vectors,
        allow_pickle=False
    )

    # Lưu metadata theo đúng thứ tự vector
    metadata = {
        "model": EMBEDDING_MODEL,
        "total_documents": len(INPUT_FILES),
        "total_vectors": len(chunks),
        "dimensions": int(vectors.shape[1]),
        "chunks": [
            {
                "vector_index": index,
                **chunk
            }
            for index, chunk in enumerate(chunks)
        ]
    }

    metadata_path = OUTPUT_DIR / "metadata.json"

    metadata_path.write_text(
        json.dumps(
            metadata,
            ensure_ascii=False,
            indent=4
        ),
        encoding="utf-8"
    )

    # Kiểm tra dữ liệu sau khi lưu
    saved_vectors = np.load(
        vector_path,
        allow_pickle=False
    )

    saved_metadata = json.loads(
        metadata_path.read_text(encoding="utf-8")
    )

    if not np.array_equal(saved_vectors, vectors):
        raise ValueError("Vector sau khi lưu không khớp.")

    if saved_metadata != metadata:
        raise ValueError("Metadata sau khi lưu không khớp.")

    print("\n===== STORAGE CHECK =====")
    print("Vector storage: PASS")
    print("Metadata storage: PASS")
    print("Vector file:", vector_path)
    print("Metadata file:", metadata_path)

    # Thử tìm kiếm bằng câu hỏi tiếng Việt
    search_demo(chunks, vectors)

    print("\n===== EMBEDDING SUMMARY =====")
    print("Model:", EMBEDDING_MODEL)
    print("Documents:", len(INPUT_FILES))
    print("Vectors:", len(vectors))
    print("Dimensions:", vectors.shape[1])
    print("EMBEDDING PROCESS COMPLETED")


if __name__ == "__main__":
    main()