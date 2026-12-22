import json
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

import numpy as np


OLLAMA_URL = "http://127.0.0.1:11434/api/embed"
EMBEDDING_MODEL = "bge-m3"


def validate_embeddings(
    vectors: list,
    expected_count: int
) -> np.ndarray:
    """Kiểm tra dữ liệu vector trả về."""

    matrix = np.asarray(vectors, dtype=np.float32)

    if matrix.ndim != 2:
        raise ValueError("Vector không đúng cấu trúc.")

    if matrix.shape[0] != expected_count:
        raise ValueError("Số lượng vector không khớp.")

    if matrix.shape[1] == 0:
        raise ValueError("Vector không có chiều dữ liệu.")

    if not np.isfinite(matrix).all():
        raise ValueError("Vector chứa NaN hoặc Infinity.")

    norms = np.linalg.norm(matrix, axis=1)

    if np.any(norms == 0):
        raise ValueError("Phát hiện vector có độ dài bằng 0.")

    return matrix


def embed_texts(texts: list[str]) -> np.ndarray:
    """
    Chuyển danh sách văn bản thành vector.
    Sử dụng mô hình BGE-M3 thông qua Ollama Local.
    """

    if not isinstance(texts, list):
        raise TypeError("Đầu vào phải là danh sách.")

    if not texts:
        raise ValueError("Danh sách văn bản rỗng.")

    for text in texts:
        if not isinstance(text, str):
            raise TypeError("Nội dung phải là chuỗi.")

        if not text.strip():
            raise ValueError("Văn bản không được để trống.")

    payload = {
        "model": EMBEDDING_MODEL,
        "input": texts,
        "truncate": False
    }

    request = Request(
        OLLAMA_URL,
        data=json.dumps(
            payload,
            ensure_ascii=False
        ).encode("utf-8"),
        headers={
            "Content-Type": "application/json"
        },
        method="POST"
    )

    try:
        with urlopen(request, timeout=180) as response:
            result = json.loads(
                response.read().decode("utf-8")
            )

    except HTTPError as error:
        detail = error.read().decode(
            "utf-8",
            errors="replace"
        )

        raise RuntimeError(
            f"Ollama HTTP {error.code}: {detail}"
        ) from error

    except (URLError, TimeoutError) as error:
        raise RuntimeError(
            f"Không thể kết nối Ollama Local: {error}"
        ) from error

    if "embeddings" not in result:
        raise ValueError(
            "Ollama không trả về embeddings."
        )

    return validate_embeddings(
        result["embeddings"],
        len(texts)
    )


def embed_query(query: str) -> np.ndarray:
    """Chuyển câu hỏi thành một vector."""

    return embed_texts([query])[0]


def cosine_similarity(
    vector_a: np.ndarray,
    vector_b: np.ndarray
) -> float:
    """Tính độ tương đồng cosine."""

    a = np.asarray(vector_a, dtype=np.float64)
    b = np.asarray(vector_b, dtype=np.float64)

    if a.ndim != 1 or b.ndim != 1:
        raise ValueError("Đầu vào phải là vector một chiều.")

    if a.shape != b.shape:
        raise ValueError("Hai vector khác kích thước.")

    if not np.isfinite(a).all() or not np.isfinite(b).all():
        raise ValueError("Vector chứa giá trị không hợp lệ.")

    norm_a = np.linalg.norm(a)
    norm_b = np.linalg.norm(b)

    if norm_a == 0 or norm_b == 0:
        raise ValueError("Không thể so sánh vector 0.")

    score = np.dot(a, b) / (norm_a * norm_b)

    return float(np.clip(score, -1.0, 1.0))