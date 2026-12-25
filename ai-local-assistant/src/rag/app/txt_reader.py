from pathlib import Path


def read_txt(file_path: str | Path) -> dict:
    """
    Đọc tài liệu TXT tiếng Việt.
    Phục vụ hệ thống AI Document Assistant - UT.Bridora.
    """

    path = Path(file_path)

    # Kiểm tra file tồn tại
    if not path.is_file():
        raise FileNotFoundError(
            f"Không tìm thấy file: {path}"
        )

    # Kiểm tra phần mở rộng
    if path.suffix.lower() != ".txt":
        raise ValueError(
            "File không đúng định dạng TXT."
        )

    # Đọc nội dung hỗ trợ UTF-8 và UTF-8 BOM
    try:
        content = path.read_text(encoding="utf-8-sig")

    except UnicodeDecodeError as error:
        raise ValueError(
            "Không thể đọc văn bản. "
            "Vui lòng kiểm tra mã hóa UTF-8."
        ) from error

    # Kiểm tra dữ liệu có ký tự nhị phân
    if "\x00" in content:
        raise ValueError(
            "File chứa ký tự không hợp lệ."
        )

    # Tách nội dung theo từng dòng
    lines = content.splitlines()

    blocks = []

    for line_number, line in enumerate(lines, start=1):

        if not line.strip():
            continue

        blocks.append({
            "line_number": line_number,
            "type": "text",
            "text": line,
            "character_count": len(line)
        })

    # Tổng hợp kết quả
    return {
        "file_name": path.name,
        "file_type": "TXT",
        "file_size_bytes": path.stat().st_size,
        "total_lines": len(lines),
        "non_empty_lines": len(blocks),
        "total_characters": len(content),
        "has_text": bool(content.strip()),
        "text": content,
        "blocks": blocks
    }