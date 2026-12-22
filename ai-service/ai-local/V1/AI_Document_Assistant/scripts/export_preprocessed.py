import json
from pathlib import Path

from app.document_reader import read_document
from app.text_preprocessor import preprocess_document


BASE_DIR = Path(__file__).resolve().parent.parent

DATA_DIR = BASE_DIR / "data"
OUTPUT_DIR = BASE_DIR / "outputs" / "preprocessed"

FILES = [
    DATA_DIR / "Ho_so_gia_lap_UTBridora.pdf",
    DATA_DIR / "HS002.docx",
    DATA_DIR / "HS002.txt",
]


def export_preprocessed(file_path: Path):
    """Xuất kết quả chuẩn hóa tài liệu."""

    document = read_document(file_path)
    result = preprocess_document(document)

    # Phân biệt các file cùng tên nhưng khác định dạng
    name = (
        f"{file_path.stem}_"
        f"{result['file_type'].lower()}"
    )

    txt_path = OUTPUT_DIR / f"{name}_cleaned.txt"
    json_path = OUTPUT_DIR / f"{name}_processed.json"

    txt_path.write_text(
        result["cleaned_text"],
        encoding="utf-8"
    )

    json_path.write_text(
        json.dumps(
            result,
            ensure_ascii=False,
            indent=4
        ),
        encoding="utf-8"
    )

    stats = result["preprocessing"]

    print("\n" + "=" * 55)
    print("Tên file:", result["file_name"])
    print("Định dạng:", result["file_type"])
    print("Ký tự gốc:", stats["original_characters"])
    print("Sau xử lý:", stats["cleaned_characters"])
    print("Ký tự giảm:", stats["characters_removed"])

    print("\n--- TRƯỚC XỬ LÝ ---")
    print(result["original_text"][:250])

    print("\n--- SAU XỬ LÝ ---")
    print(result["cleaned_text"][:250])

    print("\nFile TXT:", txt_path.name)
    print("File JSON:", json_path.name)

    # Đọc lại file để kiểm tra kết quả xuất
    saved_text = txt_path.read_text(encoding="utf-8")

    saved_json = json.loads(
        json_path.read_text(encoding="utf-8")
    )

    if saved_text != result["cleaned_text"]:
        raise ValueError("Nội dung TXT xuất ra không khớp.")

    if saved_json != result:
        raise ValueError("Nội dung JSON xuất ra không khớp.")

    print("Kiểm tra TXT: PASS")
    print("Kiểm tra JSON: PASS")

    return result


def main():
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    print("===== UT.BRIDORA TEXT PREPROCESSING =====")

    results = [
        export_preprocessed(path)
        for path in FILES
    ]

    original = sum(
        r["preprocessing"]["original_characters"]
        for r in results
    )

    cleaned = sum(
        r["preprocessing"]["cleaned_characters"]
        for r in results
    )

    print("\n===== SUMMARY =====")
    print("Tổng tài liệu:", len(results))
    print("Tổng ký tự gốc:", original)
    print("Tổng ký tự sau xử lý:", cleaned)
    print("Tổng ký tự giảm:", original - cleaned)
    print("Số file đã xuất:", len(results) * 2)
    print("Thư mục kết quả:", OUTPUT_DIR)
    print("Xuất dữ liệu thành công!")


if __name__ == "__main__":
    main()