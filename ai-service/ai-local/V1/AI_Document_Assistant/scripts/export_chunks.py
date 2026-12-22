import json
from pathlib import Path

from app.chunker import chunk_document


BASE_DIR = Path(__file__).resolve().parent.parent

INPUT_DIR = BASE_DIR / "outputs" / "preprocessed"
OUTPUT_DIR = BASE_DIR / "outputs" / "chunks"

CHUNK_SIZE = 240
OVERLAP = 40

FILES = [
    "Ho_so_gia_lap_UTBridora_pdf",
    "HS002_docx",
    "HS002_txt"
]


def verify_chunks(document: dict, chunks: list) -> bool:
    """
    Kiểm tra khả năng ghép lại nội dung
    sau khi loại bỏ phần chồng lấn.
    """

    if document["file_type"] == "PDF":
        sources = document["pages"]
    else:
        sources = [document]

    for source in sources:

        original_text = source["cleaned_text"]

        if not original_text.strip():
            continue

        page_number = source.get("page_number")

        source_chunks = [
            chunk for chunk in chunks
            if chunk["page_number"] == page_number
        ]

        if not source_chunks:
            return False

        reconstructed_text = source_chunks[0]["text"]

        for chunk in source_chunks[1:]:
            reconstructed_text += chunk["text"][OVERLAP:]

        if reconstructed_text != original_text:
            return False

    return True


def export_chunks(file_stem: str):
    """Đọc JSON đã chuẩn hóa và xuất các chunk."""

    input_path = INPUT_DIR / f"{file_stem}_processed.json"

    if not input_path.is_file():
        raise FileNotFoundError(
            f"Không tìm thấy file: {input_path}"
        )

    document = json.loads(
        input_path.read_text(encoding="utf-8-sig")
    )

    chunks = chunk_document(
        document,
        chunk_size=CHUNK_SIZE,
        overlap=OVERLAP
    )

    if not chunks:
        raise ValueError(
            f"Tài liệu không có nội dung: {file_stem}"
        )

    # Kiểm tra ghép lại nội dung
    reconstruction_ok = verify_chunks(
        document,
        chunks
    )

    if not reconstruction_ok:
        raise ValueError(
            f"Nội dung sau khi ghép không khớp: {file_stem}"
        )

    # Kiểm tra giới hạn kích thước chunk
    if any(
        chunk["character_count"] > CHUNK_SIZE
        for chunk in chunks
    ):
        raise ValueError("Chunk vượt quá kích thước cho phép.")

    result = {
        "file_name": document["file_name"],
        "file_type": document["file_type"],
        "chunk_size": CHUNK_SIZE,
        "overlap": OVERLAP,
        "total_chunks": len(chunks),
        "source_characters": len(document["cleaned_text"]),
        "reconstruction_ok": reconstruction_ok,
        "chunks": chunks
    }

    output_path = OUTPUT_DIR / f"{file_stem}_chunks.json"

    output_path.write_text(
        json.dumps(
            result,
            ensure_ascii=False,
            indent=4
        ),
        encoding="utf-8"
    )

    # Đọc lại JSON sau khi xuất
    saved_result = json.loads(
        output_path.read_text(encoding="utf-8")
    )

    if saved_result != result:
        raise ValueError(
            "Dữ liệu JSON xuất ra không khớp."
        )

    print("\n" + "=" * 60)
    print("Tên tài liệu:", document["file_name"])
    print("Định dạng:", document["file_type"])
    print("Tổng số chunk:", len(chunks))
    print("Chunk size:", CHUNK_SIZE)
    print("Overlap:", OVERLAP)
    print("Khôi phục nội dung:", reconstruction_ok)
    print("Kiểm tra JSON: PASS")

    for chunk in chunks:

        print("\n--- CHUNK", chunk["chunk_index"], "---")
        print("ID:", chunk["chunk_id"])
        print("Trang:", chunk["page_number"])
        print("Vị trí bắt đầu:", chunk["start_char"])
        print("Vị trí kết thúc:", chunk["end_char"])
        print("Số ký tự:", chunk["character_count"])
        print("Nội dung:")
        print(chunk["text"])

    print("\nFile xuất:", output_path.name)

    return result


def main():

    OUTPUT_DIR.mkdir(
        parents=True,
        exist_ok=True
    )

    print("===== UT.BRIDORA DOCUMENT CHUNKING =====")

    results = [
        export_chunks(file_stem)
        for file_stem in FILES
    ]

    total_chunks = sum(
        result["total_chunks"]
        for result in results
    )

    print("\n===== CHUNKING SUMMARY =====")
    print("Tổng tài liệu:", len(results))
    print("Tổng số chunk:", total_chunks)
    print("Số file JSON:", len(results))
    print("Thư mục kết quả:", OUTPUT_DIR)
    print("ALL DOCUMENTS CHUNKED SUCCESSFULLY")


if __name__ == "__main__":
    main()