import json
import time
import argparse

from pathlib import Path

from app.rag_engine import (
    ask_rag,
    LLM_MODEL,
    normalize
)


BASE_DIR = Path(__file__).resolve().parent.parent

OUTPUT_DIR = BASE_DIR / "outputs" / "rag"

OUTPUT_FILE = OUTPUT_DIR / "rag_evaluation.json"


TEST_CASES = [
    {
        "id": "Q01",
        "question": "Tên doanh nghiệp là gì?",
        "expected": "Công ty TNHH Công nghệ ABC"
    },
    {
        "id": "Q02",
        "question": "Mã số doanh nghiệp là bao nhiêu?",
        "expected": "0123456789"
    },
    {
        "id": "Q03",
        "question": "Địa chỉ đăng ký của công ty ở đâu?",
        "expected": "123 Nguyễn Văn Linh, Đà Nẵng"
    },
    {
        "id": "Q04",
        "question": "Ai là người liên hệ của doanh nghiệp?",
        "expected": "Nguyễn Văn A"
    },
    {
        "id": "Q05",
        "question": "Email liên hệ của công ty là gì?",
        "expected": "contact@example.com"
    },
    {
        "id": "Q06",
        "question": "Số điện thoại liên hệ là bao nhiêu?",
        "expected": "0901234567"
    },
    {
        "id": "Q07",
        "question": "Mã tài liệu minh chứng là gì?",
        "expected": "FILE-001"
    },
    {
        "id": "Q08",
        "question": "Hồ sơ đang ở trạng thái nào?",
        "expected": "Chờ xét duyệt"
    },
    {
        "id": "Q09",
        "question": "Vốn điều lệ của doanh nghiệp là bao nhiêu?",
        "expected": None
    },
    {
        "id": "Q10",
        "question": "Ngày thành lập doanh nghiệp là ngày nào?",
        "expected": None
    },
    {
        "id": "Q11",
        "question": "Doanh thu năm 2025 của công ty là bao nhiêu?",
        "expected": None
    }
]


def display_result(result):

    print("AI:", result["answer"])
    print("Trạng thái:", result["status"])

    print(
        "Số chunk truy xuất:",
        result["retrieved_chunks"]
    )

    for source in result["sources"]:

        print("Nguồn:", source["file_name"])

        if source["page_number"] is not None:
            print("Trang:", source["page_number"])

        print("Chunk:", source["chunk_index"])
        print("Điểm:", source["score"])
        print("Bằng chứng:", source["evidence"])


def evaluate():

    OUTPUT_DIR.mkdir(
        parents=True,
        exist_ok=True
    )

    results = []

    positive_pass = 0
    negative_pass = 0
    errors = 0

    start_all = time.perf_counter()

    print("===== UT.BRIDORA RAG EVALUATION =====")
    print("LLM:", LLM_MODEL)

    for case in TEST_CASES:

        print("\n" + "=" * 60)
        print("Mã kiểm thử:", case["id"])
        print("Câu hỏi:", case["question"])

        start = time.perf_counter()

        try:

            result = ask_rag(case["question"])

            elapsed = time.perf_counter() - start

            display_result(result)

            expected = case["expected"]

            if expected is None:

                passed = (
                    not result["found"]
                    and result["status"] in (
                        "no_context",
                        "insufficient_information"
                    )
                )

                negative_pass += int(passed)

            else:

                passed = (
                    result["found"]
                    and normalize(expected)
                    in normalize(result["answer"])
                    and any(
                        normalize(expected)
                        in normalize(source["evidence"])
                        for source in result["sources"]
                    )
                )

                positive_pass += int(passed)

            print("Mong đợi:", expected)
            print("Kết quả:", "PASS" if passed else "FAIL")
            print("Thời gian:", round(elapsed, 3), "giây")

            results.append({
                **case,
                "result": result,
                "passed": passed,
                "elapsed_seconds": elapsed
            })

        except Exception as error:

            errors += 1

            print("ERROR:", str(error))

            results.append({
                **case,
                "passed": False,
                "error": str(error)
            })

    total_elapsed = time.perf_counter() - start_all

    total_pass = positive_pass + negative_pass

    summary = {
        "model": LLM_MODEL,
        "total_questions": len(TEST_CASES),
        "positive_pass": positive_pass,
        "negative_pass": negative_pass,
        "total_pass": total_pass,
        "errors": errors,
        "pass_rate": round(
            total_pass / len(TEST_CASES) * 100,
            2
        ),
        "elapsed_seconds": round(total_elapsed, 3)
    }

    report = {
        "summary": summary,
        "results": results
    }

    OUTPUT_FILE.write_text(
        json.dumps(
            report,
            ensure_ascii=False,
            indent=4
        ),
        encoding="utf-8"
    )

    print("\n===== RAG EVALUATION SUMMARY =====")

    print("Model:", LLM_MODEL)
    print("Câu hỏi có thông tin:", positive_pass, "/ 8")
    print("Câu hỏi thiếu thông tin:", negative_pass, "/ 3")
    print("Tổng PASS:", total_pass, "/ 11")
    print("Tỷ lệ PASS:", summary["pass_rate"], "%")
    print("Lỗi thực thi:", errors)
    print("Tổng thời gian:", round(total_elapsed, 3), "giây")
    print("Báo cáo:", OUTPUT_FILE)

    if errors:
        raise SystemExit(1)

    if total_pass != len(TEST_CASES):
        raise SystemExit(2)


def interactive_chat():

    print("\n===== UT.BRIDORA AI DOCUMENT ASSISTANT =====")
    print("Mô hình:", LLM_MODEL)
    print("Nhập exit để kết thúc.")

    while True:

        question = input("\nBạn: ").strip()

        if question.lower() in (
            "exit", "quit", "thoát"
        ):
            print("Đã kết thúc.")
            break

        if not question:
            continue

        try:

            result = ask_rag(question)

            display_result(result)

        except Exception as error:

            print("Lỗi:", str(error))


if __name__ == "__main__":

    parser = argparse.ArgumentParser()

    parser.add_argument(
        "--chat",
        action="store_true"
    )

    args = parser.parse_args()

    if args.chat:
        interactive_chat()
    else:
        evaluate()