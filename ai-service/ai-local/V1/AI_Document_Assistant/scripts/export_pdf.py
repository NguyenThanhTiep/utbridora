import json
from pathlib import Path

from app.pdf_reader import read_pdf


# Thư mục gốc của chương trình
BASE_DIR = Path(__file__).resolve().parent.parent

# Đường dẫn tài liệu đầu vào
INPUT_FILE = (
    BASE_DIR / "data" / "Ho_so_gia_lap_UTBridora.pdf"
)

# Thư mục lưu kết quả
OUTPUT_DIR = BASE_DIR / "outputs"


def export_pdf(file_path: Path):
    """Đọc PDF và xuất kết quả thành TXT, JSON."""

    result = read_pdf(file_path)

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    txt_path = OUTPUT_DIR / f"{file_path.stem}.txt"
    json_path = OUTPUT_DIR / f"{file_path.stem}.json"

    # Xuất nội dung văn bản theo từng trang
    with txt_path.open("w", encoding="utf-8") as file:
        for page in result["pages"]:
            file.write(
                f"===== TRANG {page['page_number']} =====\n"
            )
            file.write(page["text"])
            file.write("\n\n")

    # Xuất dữ liệu có cấu trúc
    with json_path.open("w", encoding="utf-8") as file:
        json.dump(
            result,
            file,
            ensure_ascii=False,
            indent=4
        )

    # Hiển thị thông tin kết quả
    print("===== UT.BRIDORA PDF EXPORT =====")
    print("Tên tài liệu:", result["file_name"])
    print("Tổng số trang:", result["total_pages"])
    print("Tổng số ký tự:", result["total_characters"])
    print("File TXT:", txt_path)
    print("File JSON:", json_path)
    print("Xuất dữ liệu thành công!")


if __name__ == "__main__":
    export_pdf(INPUT_FILE)