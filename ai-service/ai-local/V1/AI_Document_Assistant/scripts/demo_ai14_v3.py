"""AI-14: python -m scripts.demo_ai14_v3 [--chat] [--file HS002.docx]."""
import argparse
import json
import re
from urllib.request import build_opener, ProxyHandler, Request
from urllib.error import HTTPError

from app.semantic_search import semantic_search

BASE = "http://127.0.0.1:18092"
client = build_opener(ProxyHandler({}))


def api(path, payload=None):
    data = None if payload is None else json.dumps(payload, ensure_ascii=False).encode()
    req = Request(BASE + path, data=data, headers={"Content-Type": "application/json"})
    try:
        with client.open(req, timeout=180 if data else 10) as response:
            return json.load(response)
    except HTTPError as exc:
        raise RuntimeError(f"HTTP {exc.code}: {exc.read(800).decode(errors='replace')}") from exc


def ask(question, file_name=None, docs=None, quiet=False):
    if not 1 <= len(question.strip()) <= 1000:
        raise ValueError("Câu hỏi cần từ 1 đến 1000 ký tự.")
    if docs is None:
        docs = semantic_search(query=question, file_name=file_name, top_k=3, min_score=0.48)
    print("Số đoạn truy xuất:", len(docs))
    if not docs:
        print("Không có đoạn đạt ngưỡng. Chưa gửi yêu cầu đến model.")
        return None
    if len({d["file_name"] for d in docs}) > 1:
        print("Có nhiều tệp. Chỉ dùng tệp đứng đầu, có thể chọn lại bằng --file.")
    contexts, mapping = [], {}
    for doc in docs:
        if doc["file_name"] != docs[0]["file_name"]:
            continue
        key = f"DOC{len(contexts)+1:03}"
        text = doc["content"].strip()
        if not 1 <= len(text) <= 6000:
            raise ValueError("Độ dài đoạn vượt giới hạn hoặc đoạn rỗng.")
        item = dict(id=key, text=text)
        if doc.get("page_number") is not None:
            item["page"] = int(doc["page_number"])
            if item["page"] < 1:
                raise ValueError("Số trang không hợp lệ.")
        else:
            item["section"] = f"Chunk {doc['chunk_index']}"
        contexts.append(item)
        mapping[key] = doc
        print(key, doc["file_name"], "trang", item.get("page", "—"),
              "chunk", doc["chunk_index"], "điểm", round(float(doc["score"]), 4))
    labels = {}
    for item in contexts:
        where = item["section"] if "section" in item else f"trang {item['page']}"
        labels[f"[{item['id']}, {where}]"] = mapping[item["id"]]
    prompt = question
    for attempt in (1, 2):
        result = api("/v1/analyze", dict(question=prompt, contexts=contexts))
        if result.get("status") != "success" or not result.get("answer", "").strip():
            raise RuntimeError("API chưa trả về câu trả lời hợp lệ.")
        refs = result.get("sources")
        check = result.get("source_check")
        print(f"Lần {attempt} | {result['model']} | {result['seconds']} s | {check} | {refs}")
        if check == "matched" and isinstance(refs, list) and refs:
            inline = re.findall(r"\[[^\[\]\n]+\]", result["answer"])
            if not all(isinstance(r, str) and r in labels for r in refs) or set(inline) != set(refs):
                print("Nhãn trong câu trả lời không khớp nguồn đã gửi.")
                return False
            cited = [labels[r] for r in refs]
            break
        if check != "missing" or refs != [] or attempt == 2:
            return False
        prompt = (question + "\nNếu đủ thông tin, trả lời ngắn gọn rồi ghi Nguồn: "
                  "và chép nguyên văn nhãn của đoạn chứa đáp án, gồm cả ngoặc vuông. "
                  "Các nhãn có thể chọn: " + " hoặc ".join(labels) +
                  ". Nếu thiếu thông tin, nói rõ và không gán nguồn.")
        if len(prompt) > 1000:
            return False
    else:
        return False
    if quiet:
        return result, cited
    print("Phản hồi để đối chiếu:", result["answer"])
    for doc in cited:
        print("Nguồn:", doc["file_name"], "|", doc["chunk_id"], "\n", doc["content"])
    return result, cited


def chat(question, file_name=None):
    from app.rag_engine import extract_field, normalize, FIELD_RULES
    docs = semantic_search(query=question, file_name=file_name, top_k=3, min_score=0.48)
    if not docs:
        print("Không có đoạn đạt ngưỡng để trả lời.")
        return
    name = docs[0]["file_name"]
    group = [d for d in docs if d["file_name"] == name]
    print("Tệp đang xét:", name, "| Có thể chọn tệp khác bằng --file")
    q = normalize(question)
    wanted = [i for i, (_, phrases, _) in enumerate(FIELD_RULES)
              if any(re.search(r"\b" + re.escape(p) + r"\b", q) for p in phrases)]
    if "địa chỉ" in q and "email" not in q and 2 not in wanted:
        wanted.append(2)
    if any(x in q for x in ("phê duyệt", "xét duyệt", "trạng thái", "được duyệt")) and 7 not in wanted:
        wanted.append(7)
    if not wanted and ("liên hệ" in q or "liên lạc" in q):
        wanted = [4, 5]
    output = ask(question, name, group, quiet=True)
    if wanted:
        rows, missing = [], []
        for i in wanted:
            title, phrases, _ = FIELD_RULES[i]
            row = extract_field(phrases[0], group)
            if row and row["conflict"]:
                print("Nguồn mâu thuẫn về", title, "— cần kiểm tra tài liệu.")
                return
            if not row or normalize(row["evidence"]) not in normalize(row["source"]["content"]):
                missing.append(title)
                continue
            rows.append((title, row))
        if not rows:
            print("Chưa xác minh được các trường trong đoạn đã tìm thấy.")
            return
        print("Trích trực tiếp từ tài liệu | Đối chiếu từng giá trị với phản hồi API")
        for title, row in rows:
            d = row["source"]
            match = bool(output and d in output[1] and re.search(
                r"(?<!\w)" + re.escape(normalize(row["value"])) + r"(?!\w)",
                normalize(output[0]["answer"])))
            note = "API chứa giá trị và dẫn đúng đoạn" if match else "chỉ xác minh từ tài liệu"
            print(f"{title}: {row['value']} ({note})")
            page = f"trang {d['page_number']}, " if d.get("page_number") else ""
            print(f"  {name}, {page}chunk {d['chunk_index']} | {' '.join(row['evidence'].split())}")
        if missing:
            print("Chưa xác minh:", ", ".join(missing))
        return
    if not output:
        print("Chưa xác minh được nguồn. Đã ẩn phản hồi.")
        return
    result, cited = output
    answer = result["answer"]
    if re.search(r"không (?:có đủ|đủ|tìm thấy|có) (?:thông tin|dữ liệu)", normalize(answer)):
        print("Không đủ thông tin trong các đoạn truy xuất để trả lời.")
        return
    print("Đoạn do mô hình chọn, cần đối chiếu:")
    for d in cited:
        print(d["chunk_id"], d["content"], sep="\n")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--chat", action="store_true")
    parser.add_argument("--file", help="Tên tệp trong kho SQLite")
    args = parser.parse_args()
    if api("/health")["status"] != "ok" or api("/ready")["status"] != "ready":
        raise RuntimeError("API chưa sẵn sàng.")
    if args.chat:
        while True:
            q = input("Câu hỏi (exit để thoát): ").strip()
            if q.casefold() == "exit":
                return 0
            if q:
                chat(q, args.file)
    # Chỉ dùng kết quả mong đợi khi chấm, không gửi đáp án đến mô hình.
    tests = [("HS002.docx", "Mã số doanh nghiệp là bao nhiêu?", "0123456789"),
             ("HS002.txt", "Email liên hệ của công ty là gì?", "contact@example.com"),
             ("Ho_so_gia_lap_UTBridora.pdf", "Hồ sơ đang ở trạng thái nào?", "Chờ xét duyệt")]
    passed = 0
    for name, question, expected in tests:
        print("\n", name, question)
        output = ask(question, name)
        ok = False
        if output:
            result, cited = output
            pattern = r"(?<!\w)" + re.escape(expected) + r"(?!\w)"
            ok = bool(re.search(pattern, result["answer"], re.I) and any(
                d["file_name"] == name and re.search(pattern, d["content"], re.I) for d in cited))
        print("PASS" if ok else "REVIEW")
        passed += int(ok)
    print(f"AI-14: {passed}/{len(tests)} | Kiểm tra giá trị và nguồn trên hồ sơ mẫu")
    return 0 if passed == len(tests) else 2


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (EOFError, KeyboardInterrupt):
        print("\nĐã thoát.")
    except Exception as error:
        raise SystemExit(f"Lỗi AI-14: {error}")
