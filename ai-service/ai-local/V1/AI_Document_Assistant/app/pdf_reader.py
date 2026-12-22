from pathlib import Path

import pymupdf


def read_pdf(file_path: str | Path) -> dict:
    """
    Đọc nội dung PDF và lưu thông tin theo từng trang.
    Phục vụ hệ thống AI Document Assistant - UT.Bridora.
    """

    path = Path(file_path)

    # Kiểm tra file tồn tại
    if not path.is_file():
        raise FileNotFoundError(f"Không tìm thấy file: {path}")

    # Kiểm tra phần mở rộng
    if path.suffix.lower() != ".pdf":
        raise ValueError("File không đúng định dạng PDF.")

    pages = []
    pages_without_text = []

    try:
        with pymupdf.open(str(path)) as document:

            if not document.is_pdf:
                raise ValueError("Nội dung file không phải PDF.")

            if document.needs_pass:
                raise ValueError("PDF được bảo vệ bằng mật khẩu.")

            if document.page_count == 0:
                raise ValueError("PDF không có trang nào.")

            # Đọc lần lượt từng trang
            for page_number, page in enumerate(document, start=1):

                text = page.get_text("text", sort=True).strip()

                # Đánh dấu trang không trích xuất được văn bản
                if not text:
                    pages_without_text.append(page_number)

                pages.append({
                    "page_number": page_number,
                    "text": text,
                    "character_count": len(text),
                    "has_text": bool(text)
                })

    except (RuntimeError, pymupdf.FileDataError) as error:
        raise ValueError(f"Không thể đọc PDF: {error}") from error

    # Tổng hợp kết quả
    return {
        "file_name": path.name,
        "file_type": "PDF",
        "file_size_bytes": path.stat().st_size,
        "total_pages": len(pages),
        "total_characters": sum(
            page["character_count"] for page in pages
        ),
        "pages_without_text": pages_without_text,
        "pages": pages
    }