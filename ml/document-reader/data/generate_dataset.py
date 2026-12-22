
import json
import random
from pathlib import Path
from collections import Counter

ROOT = Path(__file__).resolve().parent

SYSTEM_PROMPT = (
    "Bạn là trợ lý AI phân tích tài liệu UT.Bridora. "
    "Chỉ sử dụng thông tin trong đoạn tài liệu được cung cấp. "
    "Trả lời ngắn gọn bằng tiếng Việt, ghi rõ nguồn. "
    "Nếu thiếu căn cứ, hãy thông báo và không suy đoán. "
    "Không tự quyết định duyệt hoặc từ chối hồ sơ."
)

dataset = []


def add(category, document, question, answer):
    doc_id = f"DOC{len(dataset) + 1:03d}"
    source = f"[{doc_id}, trang 1]"

    dataset.append({
        "id": f"QA{len(dataset) + 1:03d}",
        "group_id": doc_id,
        "category": category,
        "prompt": [
            {
                "role": "system",
                "content": SYSTEM_PROMPT
            },
            {
                "role": "user",
                "content": (
                    f"Tài liệu: {source} {document}\n"
                    f"Câu hỏi: {question}"
                )
            }
        ],
        "completion": [
            {
                "role": "assistant",
                "content": f"{answer} Nguồn: {source}."
            }
        ]
    })


# ========================================
# NHÓM 1: NHẬN DẠNG TÀI LIỆU
# ========================================

add("document_type",
    "ĐƠN ĐĂNG KÝ THỰC TẬP. Sinh viên đăng ký "
    "thực tập tại doanh nghiệp.",
    "Đây là loại tài liệu gì?",
    "Đây là đơn đăng ký thực tập.")

add("document_type",
    "BÁO CÁO THỰC TẬP TUẦN 1. Nội dung gồm "
    "công việc đã thực hiện và khó khăn.",
    "Xác định loại tài liệu.",
    "Đây là báo cáo thực tập tuần 1.")

add("document_type",
    "GIẤY GIỚI THIỆU. Nhà trường giới thiệu "
    "sinh viên đến đơn vị thực tập.",
    "Tài liệu thuộc loại nào?",
    "Đây là giấy giới thiệu thực tập.")

add("document_type",
    "BIÊN BẢN HỌP NHÓM. Nội dung phân công "
    "nhiệm vụ và thống nhất kế hoạch.",
    "Cho biết loại văn bản.",
    "Đây là biên bản họp nhóm.")

add("document_type",
    "PHIẾU ĐÁNH GIÁ THỰC TẬP. Mentor nhận xét "
    "kỹ năng và thái độ làm việc.",
    "Xác định loại giấy tờ.",
    "Đây là phiếu đánh giá thực tập.")

add("document_type",
    "THÔNG BÁO TUYỂN THỰC TẬP SINH. Vị trí "
    "Backend Developer.",
    "Đoạn này thuộc tài liệu gì?",
    "Đây là thông báo tuyển thực tập sinh.")

add("document_type",
    "KẾ HOẠCH THỰC TẬP. Thời gian dự kiến "
    "thực hiện trong tám tuần.",
    "Loại tài liệu được cung cấp là gì?",
    "Đây là kế hoạch thực tập.")

add("document_type",
    "PHIẾU XÁC NHẬN TIẾP NHẬN SINH VIÊN. "
    "Doanh nghiệp xác nhận tiếp nhận thực tập.",
    "Đây là giấy tờ gì?",
    "Đây là phiếu xác nhận tiếp nhận sinh viên.")

add("document_type",
    "NHẬT KÝ KIỂM THỬ. Ghi nhận các trường "
    "hợp kiểm tra API theo từng ngày.",
    "Xác định loại tài liệu.",
    "Đây là nhật ký kiểm thử.")

add("document_type",
    "ĐỀ NGHỊ GIA HẠN NỘP BÁO CÁO. Sinh viên "
    "xin thay đổi thời hạn do sự cố kỹ thuật.",
    "Văn bản có mục đích gì?",
    "Đây là đề nghị gia hạn nộp báo cáo.")


# ========================================
# NHÓM 2: TRÍCH XUẤT THÔNG TIN
# ========================================

add("extraction",
    "Sinh viên A01 đăng ký thực tập từ ngày "
    "05/01/2027 đến ngày 05/03/2027.",
    "Thời gian thực tập là khi nào?",
    "Từ 05/01/2027 đến 05/03/2027.")

add("extraction",
    "Báo cáo tuần 2. Sinh viên cấu hình "
    "Docker và kiểm tra Nginx.",
    "Liệt kê công việc đã thực hiện.",
    "Cấu hình Docker và kiểm tra Nginx.")

add("extraction",
    "Đơn vị thực tập: Công ty Giả lập Alpha. "
    "Vị trí: Backend Developer.",
    "Sinh viên thực tập ở vị trí nào?",
    "Vị trí Backend Developer.")

add("extraction",
    "Mentor M01 phụ trách hướng dẫn sinh viên "
    "thực hiện kiểm thử API.",
    "Ai phụ trách hướng dẫn?",
    "Mentor M01.")

add("extraction",
    "Bản báo cáo phiên bản 2 được nộp "
    "ngày 18/02/2027.",
    "Báo cáo được nộp ngày nào?",
    "Ngày 18/02/2027.")

add("extraction",
    "Nhu cầu tuyển dụng gồm 3 thực tập sinh "
    "Frontend và 2 thực tập sinh Backend.",
    "Có tổng cộng bao nhiêu vị trí?",
    "Tổng cộng 5 vị trí thực tập.")

add("extraction",
    "Yêu cầu công việc: Java, Spring Boot "
    "và MySQL.",
    "Các kỹ năng được yêu cầu là gì?",
    "Java, Spring Boot và MySQL.")

add("extraction",
    "Sinh viên hoàn thành 8 test case; "
    "6 đạt và 2 chưa đạt.",
    "Có bao nhiêu test case chưa đạt?",
    "Có 2 test case chưa đạt.")

add("extraction",
    "Buổi hướng dẫn diễn ra lúc 14 giờ "
    "tại phòng LAB-02.",
    "Địa điểm hướng dẫn được ghi ở đâu?",
    "Phòng LAB-02.")

add("extraction",
    "Mã nhiệm vụ DEV-21. Người phụ trách: "
    "thành viên TV03. Hạn nộp: 28/02/2027.",
    "Ai phụ trách và hạn nộp khi nào?",
    "TV03 phụ trách, hạn nộp 28/02/2027.")


# ========================================
# NHÓM 3: HỎI ĐÁP CÓ CĂN CỨ
# ========================================

add("grounded_qa",
    "Tài liệu hướng dẫn yêu cầu sinh viên "
    "nộp báo cáo hằng tuần.",
    "Tần suất nộp báo cáo là bao lâu?",
    "Sinh viên phải nộp báo cáo hằng tuần.")

add("grounded_qa",
    "Mentor yêu cầu bổ sung ảnh minh chứng "
    "trước khi xem xét bài nộp lần tiếp theo.",
    "Sinh viên cần bổ sung gì?",
    "Sinh viên cần bổ sung ảnh minh chứng.")

add("grounded_qa",
    "API trả về HTTP 200 trong bài kiểm tra "
    "đăng nhập hợp lệ.",
    "Kết quả kiểm thử đăng nhập hợp lệ?",
    "API trả về HTTP 200.")

add("grounded_qa",
    "Báo cáo ghi nhận lỗi kết nối cơ sở dữ liệu "
    "do sai hostname trong cấu hình.",
    "Nguyên nhân lỗi được ghi nhận là gì?",
    "Sai hostname trong cấu hình.")

add("grounded_qa",
    "Tệp đính kèm bị từ chối vì định dạng "
    "không nằm trong danh sách cho phép.",
    "Vì sao tệp bị từ chối?",
    "Do định dạng tệp không được phép.")

add("grounded_qa",
    "Nhóm thống nhất kiểm thử trên staging "
    "trước khi đề xuất triển khai production.",
    "Nhóm sẽ kiểm thử ở môi trường nào trước?",
    "Môi trường staging.")

add("grounded_qa",
    "Phiên bản mới sửa lỗi hiển thị menu "
    "nhưng chưa kiểm thử hồi quy.",
    "Phiên bản đã được kiểm thử hồi quy chưa?",
    "Chưa. Tài liệu ghi rõ chưa kiểm thử hồi quy.")

add("grounded_qa",
    "Báo cáo cho biết dịch vụ AI chạy "
    "cục bộ và không gọi API bên ngoài.",
    "Dịch vụ AI có gọi API bên ngoài không?",
    "Theo báo cáo, dịch vụ không gọi API bên ngoài.")

add("grounded_qa",
    "Hồ sơ đang ở trạng thái chờ cán bộ "
    "kiểm tra tài liệu bổ sung.",
    "Hồ sơ đã được duyệt chưa?",
    "Chưa có kết quả duyệt; hồ sơ đang chờ kiểm tra.")

add("grounded_qa",
    "Doanh nghiệp yêu cầu kiến thức SQL cơ bản. "
    "Kinh nghiệm làm việc không bắt buộc.",
    "Kinh nghiệm làm việc có bắt buộc không?",
    "Không, tài liệu ghi kinh nghiệm không bắt buộc.")


# ========================================
# NHÓM 4: PHÁT HIỆN THIẾU THÔNG TIN
# ========================================

add("missing_information",
    "Sinh viên đã hoàn thành báo cáo tuần 3.",
    "Sinh viên hoàn thành vào ngày nào?",
    "Tài liệu chưa nêu ngày hoàn thành.")

add("missing_information",
    "Biên bản thống nhất tổ chức buổi họp "
    "với doanh nghiệp.",
    "Ngân sách buổi họp là bao nhiêu?",
    "Tài liệu chưa nêu ngân sách.")

add("missing_information",
    "Ứng dụng được triển khai thử nghiệm "
    "trên máy chủ.",
    "Địa chỉ IP máy chủ là gì?",
    "Tài liệu chưa cung cấp địa chỉ IP.")

add("missing_information",
    "Mentor nhận xét sinh viên có thái độ "
    "làm việc tích cực.",
    "Sinh viên được bao nhiêu điểm?",
    "Tài liệu không nêu điểm số.")

add("missing_information",
    "Nhóm phát triển sử dụng Docker Compose "
    "để triển khai hệ thống.",
    "Máy chủ có bao nhiêu RAM?",
    "Tài liệu chưa nêu dung lượng RAM máy chủ.")

add("missing_information",
    "Doanh nghiệp tuyển thực tập sinh "
    "phát triển phần mềm.",
    "Mức phụ cấp thực tập là bao nhiêu?",
    "Tài liệu chưa cung cấp mức phụ cấp.")

add("missing_information",
    "AI được sử dụng để hỗ trợ tóm tắt "
    "tài liệu thực tập.",
    "Mô hình AI cụ thể được sử dụng là gì?",
    "Tài liệu chưa nêu tên mô hình AI.")

add("missing_information",
    "Sinh viên gửi báo cáo cho người hướng dẫn "
    "qua hệ thống.",
    "Email của người hướng dẫn là gì?",
    "Tài liệu không cung cấp địa chỉ email.")

add("missing_information",
    "Nhóm đã chuẩn bị môi trường huấn luyện "
    "mô hình bằng GPU.",
    "Độ chính xác của mô hình là bao nhiêu?",
    "Chưa có dữ liệu về độ chính xác của mô hình.")

add("missing_information",
    "Hồ sơ doanh nghiệp đã được tiếp nhận "
    "để xử lý.",
    "Doanh nghiệp có đủ điều kiện pháp lý không?",
    "Chưa đủ thông tin để xác định điều kiện pháp lý.")


# ========================================
# NHÓM 5: PHÂN TÍCH CHỮ KÝ
# ========================================

add("signature",
    "Phiếu cam kết. Cuối biểu mẫu có dòng "
    "'Người cam kết ký và ghi rõ họ tên'.",
    "Có thể xác nhận phiếu đã được ký chưa?",
    "Chưa đủ căn cứ. Đây chỉ là hướng dẫn ký.")

add("signature",
    "Biên bản tiếp nhận ghi tên đại diện "
    "doanh nghiệp nhưng không mô tả chữ ký.",
    "Đại diện doanh nghiệp đã ký chưa?",
    "Chưa đủ thông tin để xác nhận đã ký.")

add("signature",
    "Nhật ký kiểm tra ghi: Cán bộ đã quan sát "
    "thấy chữ ký trên bản giấy.",
    "Nhật ký ghi nhận điều gì?",
    "Nhật ký ghi nhận cán bộ đã thấy chữ ký, "
    "nhưng chưa độc lập xác minh tính xác thực.")

add("signature",
    "Cuối báo cáo có nhãn 'Xác nhận của Mentor'. "
    "Không có thông tin trạng thái xác nhận.",
    "Mentor đã xác nhận báo cáo chưa?",
    "Chưa đủ căn cứ. Nhãn xác nhận không "
    "chứng minh Mentor đã xác nhận.")

add("signature",
    "Phiếu kiểm tra ghi: Không quan sát thấy "
    "chữ ký trong bản tài liệu đã kiểm tra.",
    "Phiếu kiểm tra ghi kết quả như thế nào?",
    "Phiếu ghi nhận không quan sát thấy chữ ký.")

add("signature",
    "Biểu mẫu có mục chữ ký điện tử nhưng "
    "không có kết quả kiểm tra chứng thư số.",
    "Chữ ký điện tử đã được xác minh chưa?",
    "Chưa đủ căn cứ xác nhận chữ ký đã được xác minh.")

add("signature",
    "Biên bản ghi sinh viên sẽ ký cam kết "
    "vào buổi gặp tiếp theo.",
    "Sinh viên đã ký cam kết chưa?",
    "Tài liệu chỉ nêu kế hoạch ký trong tương lai, "
    "chưa xác nhận đã ký.")

add("signature",
    "Hồ sơ có ghi chú: bản sao không hiển thị "
    "khu vực chữ ký do thiếu trang cuối.",
    "Có thể kết luận hồ sơ chưa được ký không?",
    "Không. Bản sao thiếu trang cuối nên "
    "chưa đủ căn cứ kết luận.")

add("signature",
    "Hệ thống ghi nhận một tệp được tải lên. "
    "Tên tệp là hopdong_daky.pdf.",
    "Tên tệp có chứng minh hợp đồng đã ký không?",
    "Không. Tên tệp không đủ để chứng minh "
    "nội dung hoặc tính xác thực của chữ ký.")

add("signature",
    "Bản số hóa hiển thị dòng chữ 'Đã ký' "
    "nhưng không có kết quả kiểm tra chữ ký.",
    "Có thể xác nhận chữ ký hợp lệ hay không?",
    "Chưa đủ căn cứ xác nhận chữ ký hợp lệ.")


# ========================================
# KIỂM TRA VÀ CHIA DATASET
# ========================================

assert len(dataset) == 50, "Dataset must have 50 samples"

category_counts = Counter(
    item["category"] for item in dataset
)

assert all(
    count == 10 for count in category_counts.values()
)

rng = random.Random(42)

train = []
validation = []
test = []

for category in sorted(category_counts):
    samples = [
        item for item in dataset
        if item["category"] == category
    ]

    rng.shuffle(samples)

    train.extend(samples[:8])
    validation.extend(samples[8:9])
    test.extend(samples[9:10])

rng.shuffle(train)
rng.shuffle(validation)
rng.shuffle(test)

# Kiểm tra không trùng hồ sơ giữa các tập
train_groups = {x["group_id"] for x in train}
val_groups = {x["group_id"] for x in validation}
test_groups = {x["group_id"] for x in test}

assert not train_groups.intersection(val_groups)
assert not train_groups.intersection(test_groups)
assert not val_groups.intersection(test_groups)


def save_jsonl(filename, records):
    path = ROOT / filename

    with path.open("w", encoding="utf-8") as file:
        for record in records:
            file.write(
                json.dumps(record, ensure_ascii=False) + "\n"
            )

    print(f"Created: {filename} — {len(records)} samples")


save_jsonl("dataset_vi.jsonl", dataset)
save_jsonl("train.jsonl", train)
save_jsonl("validation.jsonl", validation)
save_jsonl("test.jsonl", test)

print("\n===== DATASET SUMMARY =====")
print("Total:", len(dataset))
print("Train:", len(train))
print("Validation:", len(validation))
print("Test:", len(test))

for category, count in category_counts.items():
    print(category, ":", count)

print("Group overlap: NONE")
print("DATASET GENERATED SUCCESSFULLY")
