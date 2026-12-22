from pathlib import Path

from app.pdf_reader import read_pdf
from app.docx_reader import read_docx
from app.txt_reader import read_txt


SUPPORTED_EXTENSIONS = {
    ".pdf": read_pdf,
    ".docx": read_docx,
    ".txt": read_txt,
}


def read_document(file_path: str | Path) -> dict:
    """
    Đọc tài liệu theo phần mở rộng của file.

    Hỗ trợ PDF, DOCX và TXT.
    Chuẩn hóa dữ liệu đầu ra phục vụ RAG.
    Dự án AI Document Assistant - UT.Bridora.
    """

    path = Path(file_path)

    # Kiểm tra file tồn tại
    if not path.is_file():
        raise FileNotFoundError(
            f"Không tìm thấy file: {path}"
        )

    # Nhận diện định dạng
    extension = path.suffix.lower()

    if extension not in SUPPORTED_EXTENSIONS:
        raise ValueError(
            f"Định dạng chưa được hỗ trợ: {extension}. "
            "Chỉ hỗ trợ PDF, DOCX và TXT."
        )

    # Gọi module đọc tương ứng
    reader = SUPPORTED_EXTENSIONS[extension]
    result = reader(path)

    # Chuẩn hóa nội dung văn bản
    if extension == ".pdf":
        text = "\n\n".join(
            page["text"]
            for page in result["pages"]
        )
    else:
        text = result["text"]

    # Tạo thông tin bổ sung theo định dạng
    metadata = {}

    if extension == ".pdf":
        metadata = {
            "total_pages": result["total_pages"],
            "pages_without_text": result["pages_without_text"],
        }

    elif extension == ".docx":
        metadata = {
            "total_paragraphs": result["total_paragraphs"],
            "total_tables": result["total_tables"],
            "total_blocks": result["total_blocks"],
        }

    elif extension == ".txt":
        metadata = {
            "total_lines": result["total_lines"],
            "non_empty_lines": result["non_empty_lines"],
        }

    # Trả về cấu trúc dữ liệu thống nhất
    return {
        "file_name": path.name,
        "file_type": result["file_type"],
        "file_size_bytes": path.stat().st_size,
        "total_characters": len(text),
        "has_text": bool(text.strip()),
        "text": text,
        "metadata": metadata,
        "pages": result.get("pages", []),
        "blocks": result.get("blocks", []),
    }