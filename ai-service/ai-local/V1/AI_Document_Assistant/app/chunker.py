def chunk_document(
    document: dict,
    chunk_size: int = 240,
    overlap: int = 40
) -> list[dict]:
    """
    Chia nhỏ tài liệu đã chuẩn hóa.
    Phục vụ hệ thống AI Document Assistant - UT.Bridora.
    """

    # Kiểm tra tham số đầu vào
    if not isinstance(document, dict):
        raise TypeError("Tài liệu phải có kiểu dictionary.")

    if type(chunk_size) is not int or type(overlap) is not int:
        raise TypeError("Kích thước chunk phải là số nguyên.")

    if chunk_size <= 0:
        raise ValueError("Chunk size phải lớn hơn 0.")

    if overlap < 0 or overlap >= chunk_size:
        raise ValueError(
            "Overlap phải từ 0 và nhỏ hơn chunk size."
        )

    required_keys = {
        "file_name",
        "file_type",
        "cleaned_text"
    }

    if not required_keys.issubset(document):
        raise ValueError(
            "Tài liệu thiếu thông tin cần thiết."
        )

    file_name = document["file_name"]
    file_type = document["file_type"]

    chunks = []

    # PDF xử lý riêng từng trang để giữ nguồn trích dẫn
    if file_type == "PDF":
        sources = document["pages"]
    else:
        sources = [document]

    for source in sources:

        page_number = (
            source["page_number"]
            if file_type == "PDF"
            else None
        )

        text = source["cleaned_text"]

        if not isinstance(text, str):
            raise TypeError("Nội dung phải là chuỗi.")

        # Bỏ qua nguồn không có văn bản
        if not text.strip():
            continue

        start = 0
        text_length = len(text)

        while start < text_length:

            end = min(
                start + chunk_size,
                text_length
            )

            # Ưu tiên ngắt theo dòng hoặc khoảng trắng
            if end < text_length:

                minimum_end = start + max(
                    chunk_size // 2,
                    overlap + 1
                )

                for separator in ("\n", " "):

                    position = text.rfind(
                        separator,
                        minimum_end,
                        end
                    )

                    if position >= minimum_end:
                        end = position + 1
                        break

            chunk_text = text[start:end]

            chunk_index = len(chunks) + 1

            chunk = {
                "chunk_id": (
                    f"{file_name}_chunk_{chunk_index:04d}"
                ),
                "chunk_index": chunk_index,
                "file_name": file_name,
                "file_type": file_type,
                "page_number": page_number,
                "start_char": start,
                "end_char": end,
                "character_count": len(chunk_text),
                "text": chunk_text
            }

            chunks.append(chunk)

            # Đã xử lý hết văn bản
            if end == text_length:
                break

            # Giữ lại phần nội dung chồng lấn
            start = end - overlap

    return chunks