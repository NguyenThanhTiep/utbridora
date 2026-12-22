import json
import time
from pathlib import Path

from app.semantic_search import semantic_search


BASE_DIR = Path(__file__).resolve().parent.parent

OUTPUT_DIR = BASE_DIR / "outputs" / "search"

OUTPUT_FILE = OUTPUT_DIR / "search_evaluation.json"


QUESTIONS = [
    {
        "id": "Q01",
        "query": "Tên doanh nghiệp là gì?",
        "expected": "Công ty TNHH Công nghệ ABC"
    },
    {
        "id": "Q02",
        "query": "Mã số doanh nghiệp là bao nhiêu?",
        "expected": "0123456789"
    },
    {
        "id": "Q03",
        "query": "Địa chỉ đăng ký của công ty ở đâu?",
        "expected": "123 Nguyễn Văn Linh, Đà Nẵng"
    },
    {
        "id": "Q04",
        "query": "Ai là người liên hệ của doanh nghiệp?",
        "expected": "Nguyễn Văn A"
    },
    {
        "id": "Q05",
        "query": "Email liên hệ của công ty là gì?",
        "expected": "contact@example.com"
    },
    {
        "id": "Q06",
        "query": "Số điện thoại liên hệ là bao nhiêu?",
        "expected": "0901234567"
    },
    {
        "id": "Q07",
        "query": "Mã tài liệu minh chứng là gì?",
        "expected": "FILE-001"
    },
    {
        "id": "Q08",
        "query": "Hồ sơ đang ở trạng thái nào?",
        "expected": "Chờ xét duyệt"
    },
    {
        "id": "Q09",
        "query": "Tôi muốn gọi điện cho doanh nghiệp.",
        "expected": "0901234567"
    },
    {
        "id": "Q10",
        "query": "Doanh nghiệp này đặt trụ sở ở đâu?",
        "expected": "123 Nguyễn Văn Linh, Đà Nẵng"
    }
]


NEGATIVE_QUESTIONS = [
    "Vốn điều lệ của doanh nghiệp là bao nhiêu?",
    "Ngày thành lập doanh nghiệp là ngày nào?",
    "Doanh thu năm 2025 của công ty là bao nhiêu?"
]


def main():

    OUTPUT_DIR.mkdir(
        parents=True,
        exist_ok=True
    )

    report = []

    top1_hits = 0
    top3_hits = 0

    total_time = 0

    print("===== UT.BRIDORA SEMANTIC SEARCH =====")

    for question in QUESTIONS:

        start = time.perf_counter()

        results = semantic_search(
            query=question["query"],
            top_k=3
        )

        elapsed = time.perf_counter() - start

        total_time += elapsed

        expected = question["expected"].casefold()

        top1 = bool(
            results
            and expected in results[0]["content"].casefold()
        )

        top3 = any(
            expected in result["content"].casefold()
            for result in results
        )

        top1_hits += int(top1)
        top3_hits += int(top3)

        print("\n" + "=" * 55)
        print("Mã:", question["id"])
        print("Câu hỏi:", question["query"])
        print("Mong đợi:", question["expected"])
        print("Top-1:", "PASS" if top1 else "FAIL")
        print("Top-3:", "PASS" if top3 else "FAIL")
        print("Thời gian:", round(elapsed, 3), "giây")

        for result in results:

            print(
                "Rank:", result["rank"],
                "| Score:", round(result["score"], 4),
                "| Source:", result["file_name"],
                "| Page:", result["page_number"],
                "| Chunk:", result["chunk_index"]
            )

        report.append({
            **question,
            "top1_hit": top1,
            "top3_hit": top3,
            "elapsed_seconds": elapsed,
            "results": results
        })

    # Kiểm tra câu hỏi không có thông tin trong hồ sơ
    print("\n===== NEGATIVE QUERY REVIEW =====")

    negative_report = []

    for query in NEGATIVE_QUESTIONS:

        results = semantic_search(
            query=query,
            top_k=3
        )

        print("\nCâu hỏi:", query)

        if results:
            print(
                "Điểm cao nhất:",
                round(results[0]["score"], 4)
            )

            print("Nguồn:", results[0]["file_name"])

        print("Kỳ vọng: Không đủ thông tin để trả lời.")

        negative_report.append({
            "query": query,
            "expected": "Không đủ thông tin",
            "results": results
        })

    # Kiểm tra giới hạn tìm kiếm trong PDF
    print("\n===== DOCUMENT FILTER TEST =====")

    pdf_name = "Ho_so_gia_lap_UTBridora.pdf"

    filtered = semantic_search(
        query="Trạng thái hồ sơ là gì?",
        top_k=3,
        file_name=pdf_name
    )

    filter_ok = bool(filtered) and all(
        item["file_name"] == pdf_name
        for item in filtered
    )

    print("PDF filter:", "PASS" if filter_ok else "FAIL")

    total = len(QUESTIONS)

    summary = {
        "total_questions": total,
        "top1_hits": top1_hits,
        "top3_hits": top3_hits,
        "top1_hit_rate": round(top1_hits / total * 100, 2),
        "top3_hit_rate": round(top3_hits / total * 100, 2),
        "average_query_seconds": round(total_time / total, 4),
        "document_filter_pass": filter_ok
    }

    output = {
        "summary": summary,
        "evaluation": report,
        "negative_queries": negative_report,
        "filtered_results": filtered
    }

    OUTPUT_FILE.write_text(
        json.dumps(
            output,
            ensure_ascii=False,
            indent=4
        ),
        encoding="utf-8"
    )

    print("\n===== SEARCH EVALUATION SUMMARY =====")

    print("Tổng số câu hỏi:", total)
    print("Top-1:", top1_hits, "/", total)
    print("Top-3:", top3_hits, "/", total)

    print(
        "Top-1 Hit Rate:",
        summary["top1_hit_rate"], "%"
    )

    print(
        "Top-3 Hit Rate:",
        summary["top3_hit_rate"], "%"
    )

    print(
        "Thời gian trung bình:",
        summary["average_query_seconds"],
        "giây"
    )

    print("Document filter:", filter_ok)
    print("Báo cáo:", OUTPUT_FILE)

    if not filter_ok:
        raise RuntimeError(
            "Kiểm tra lọc tài liệu thất bại."
        )

    print("SEARCH EVALUATION COMPLETED")


if __name__ == "__main__":
    main()