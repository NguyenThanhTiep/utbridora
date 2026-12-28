from pathlib import Path
from zipfile import BadZipFile

from docx import Document
from docx.text.paragraph import Paragraph
from docx.table import Table
from docx.opc.exceptions import PackageNotFoundError
from lxml.etree import XMLSyntaxError


def read_docx(file_path: str | Path) -> dict:
    """
    Đọc nội dung văn bản và bảng biểu trong file DOCX.
    Phục vụ hệ thống AI Document Assistant - UT.Bridora.
    """

    path = Path(file_path)

    # Kiểm tra file tồn tại
    if not path.is_file():
        raise FileNotFoundError(
            f"Không tìm thấy file: {path}"
        )

    # Kiểm tra định dạng
    if path.suffix.lower() != ".docx":
        raise ValueError(
            "File không đúng định dạng DOCX."
        )

    try:
        document = Document(str(path))

    except (
        PackageNotFoundError,
        BadZipFile,
        XMLSyntaxError,
        KeyError,
        ValueError
    ) as error:
        raise ValueError(
            f"Không thể đọc DOCX: {error}"
        ) from error

    blocks = []
    full_text = []

    paragraph_count = 0
    table_count = 0

    # Đọc lần lượt đoạn văn và bảng biểu
    for index, block in enumerate(
        document.iter_inner_content(),
        start=1
    ):

        # Xử lý đoạn văn
        if isinstance(block, Paragraph):

            text = block.text.strip()

            if not text:
                continue

            paragraph_count += 1

            blocks.append({
                "block_number": index,
                "type": "paragraph",
                "text": text,
                "character_count": len(text)
            })

            full_text.append(text)

        # Xử lý bảng biểu
        elif isinstance(block, Table):

            table_count += 1
            rows = []

            for row in block.rows:

                cells = [
                    cell.text.strip()
                    for cell in row.cells
                ]

                rows.append(cells)

            table_text = "\n".join(
                " | ".join(row)
                for row in rows
            )

            blocks.append({
                "block_number": index,
                "type": "table",
                "table_number": table_count,
                "row_count": len(rows),
                "rows": rows,
                "text": table_text
            })

            if any(cell for row in rows for cell in row):
                full_text.append(table_text)

    combined_text = "\n\n".join(full_text)

    # Tổng hợp kết quả
    return {
        "file_name": path.name,
        "file_type": "DOCX",
        "file_size_bytes": path.stat().st_size,
        "total_paragraphs": paragraph_count,
        "total_tables": table_count,
        "total_blocks": len(blocks),
        "total_characters": len(combined_text),
        "has_text": bool(combined_text.strip()),
        "text": combined_text,
        "blocks": blocks
    }