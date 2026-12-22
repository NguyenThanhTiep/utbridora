import re
import unicodedata
from copy import deepcopy


def clean_text(text: str) -> str:
    """
    Làm sạch và chuẩn hóa văn bản tiếng Việt.
    Phục vụ hệ thống AI Document Assistant - UT.Bridora.
    """

    if not isinstance(text, str):
        raise TypeError("Dữ liệu đầu vào phải là chuỗi.")

    if not text:
        return ""

    # Chuẩn hóa Unicode tiếng Việt
    text = unicodedata.normalize("NFC", text)

    # Chuẩn hóa ký tự xuống dòng
    text = text.replace("\r\n", "\n")
    text = text.replace("\r", "\n")

    # Loại bỏ BOM ở đầu văn bản
    text = text.removeprefix("\ufeff")

    # Chuẩn hóa khoảng trắng đặc biệt
    text = text.replace("\u00a0", " ")

    # Thay ký tự điều khiển bằng khoảng trắng
    text = re.sub(
        r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]",
        " ",
        text
    )

    # Xử lý khoảng trắng trên từng dòng
    lines = []

    for line in text.split("\n"):
        line = re.sub(r"[ \t]+", " ", line)
        lines.append(line.strip())

    text = "\n".join(lines)

    # Giữ tối đa một dòng trống liên tiếp
    text = re.sub(r"\n{3,}", "\n\n", text)

    return text.strip()


def preprocess_document(document: dict) -> dict:
    """
    Chuẩn hóa tài liệu từ Document Reader.
    Giữ lại nội dung gốc và thông tin nguồn.
    """

    if not isinstance(document, dict):
        raise TypeError("Tài liệu phải có kiểu dictionary.")

    if "text" not in document:
        raise ValueError("Tài liệu thiếu trường text.")

    # Sao chép để không thay đổi dữ liệu đầu vào
    result = deepcopy(document)

    original_text = document["text"]
    cleaned_text = clean_text(original_text)

    # Lưu nội dung gốc và nội dung đã xử lý
    result["original_text"] = original_text
    result["cleaned_text"] = cleaned_text

    # Thống kê kết quả
    result["preprocessing"] = {
        "original_characters": len(original_text),
        "cleaned_characters": len(cleaned_text),
        "characters_removed": (
            len(original_text) - len(cleaned_text)
        ),
        "has_cleaned_text": bool(cleaned_text),
        "unicode_normalization": "NFC",
    }

    # Chuẩn hóa nội dung từng trang PDF
    for page in result.get("pages", []):
        if "text" in page:
            page["cleaned_text"] = clean_text(
                page["text"]
            )

    # Chuẩn hóa từng khối DOCX và TXT có trường text
    for block in result.get("blocks", []):
        if "text" in block:
            block["cleaned_text"] = clean_text(
                block["text"]
            )

    return result