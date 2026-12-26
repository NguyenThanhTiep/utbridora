from pathlib import Path

from app.embedding import (
    EMBEDDING_MODEL,
    embed_query,
    cosine_similarity
)

from app.vector_store import VectorStore


BASE_DIR = Path(__file__).resolve().parent.parent

DATABASE_PATH = (
    BASE_DIR
    / "outputs"
    / "vector_db"
    / "utbridora_vectors.db"
)


def rank_vectors(
    query_vector,
    records: list,
    top_k: int = 3,
    min_score: float = -1.0,
    file_name: str | None = None
) -> list[dict]:
    """
    Xếp hạng các đoạn văn bản theo cosine similarity.
    """

    if type(top_k) is not int or top_k <= 0:
        raise ValueError("Top-K phải là số nguyên dương.")

    if not -1 <= min_score <= 1:
        raise ValueError(
            "Min score phải nằm trong khoảng -1 đến 1."
        )

    results = []

    for record in records:

        # Lọc tài liệu theo tên file
        if file_name is not None:
            if record["file_name"] != file_name:
                continue

        # Kiểm tra model embedding
        if record["model"] != EMBEDDING_MODEL:
            raise ValueError(
                "Model embedding không tương thích."
            )

        score = cosine_similarity(
            query_vector,
            record["vector"]
        )

        if score < min_score:
            continue

        results.append({
            "chunk_id": record["chunk_id"],
            "file_name": record["file_name"],
            "file_type": record["file_type"],
            "page_number": record["page_number"],
            "chunk_index": record["chunk_index"],
            "start_char": record["start_char"],
            "end_char": record["end_char"],
            "score": score,
            "content": record["content"]
        })

    # Sắp xếp giảm dần theo độ tương đồng
    results.sort(
        key=lambda item: (
            -item["score"],
            item["chunk_id"]
        )
    )

    results = results[:top_k]

    # Gán thứ hạng
    for rank, result in enumerate(results, start=1):
        result["rank"] = rank

    return results


def semantic_search(
    query: str,
    top_k: int = 3,
    min_score: float = -1.0,
    file_name: str | None = None,
    db_path: str | Path = DATABASE_PATH
) -> list[dict]:
    """
    Tìm kiếm ngữ nghĩa trên kho vector UT.Bridora.
    """

    if not isinstance(query, str):
        raise TypeError("Câu hỏi phải là chuỗi.")

    query = query.strip()

    if not query:
        raise ValueError("Câu hỏi không được để trống.")

    path = Path(db_path)

    if not path.is_file():
        raise FileNotFoundError(
            f"Không tìm thấy database: {path}"
        )

    # Đọc dữ liệu đã lưu ở bước 9.11
    with VectorStore(path) as store:
        records = store.get_all()

    if not records:
        return []

    # Chuyển câu hỏi thành vector
    query_vector = embed_query(query)

    return rank_vectors(
        query_vector=query_vector,
        records=records,
        top_k=top_k,
        min_score=min_score,
        file_name=file_name
    )