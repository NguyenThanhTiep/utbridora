"""Train and export the UTBridora intent classifier without a network service."""

import json
import re
import unicodedata
from pathlib import Path

from scipy.sparse import csr_matrix, vstack
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score
from sklearn.model_selection import GridSearchCV, StratifiedKFold, train_test_split
from sklearn.pipeline import FeatureUnion, Pipeline
from sklearn.preprocessing import normalize as l2_normalize


HERE = Path(__file__).resolve().parent
MODEL = HERE.parents[1] / "src/main/resources/assistant/intent-model.json"
QA_INDEX = MODEL.with_name("qa-index.json")
SEED = 73
THRESHOLD = 0.36
VI_LETTERS = "àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ"
NON_WORD = re.compile(f"[^a-z0-9{VI_LETTERS}]+")
ABBREVIATIONS = {
    "dk": "đăng ký", "đk": "đăng ký", "sv": "sinh viên", "dn": "doanh nghiệp",
    "mk": "mật khẩu", "pass": "mật khẩu", "password": "mật khẩu", "pwd": "mật khẩu",
    "tt": "thực tập", "intern": "thực tập", "internship": "thực tập",
    "hs": "hồ sơ", "cty": "công ty", "company": "doanh nghiệp",
    "school": "nhà trường", "uni": "nhà trường", "student": "sinh viên",
    "faq": "câu hỏi thường gặp", "tv": "tư vấn", "nv": "nguyện vọng",
    "bc": "báo cáo", "dg": "đánh giá", "review": "đánh giá",
    "hd": "hướng dẫn", "ql": "quản lý", "tk": "tài khoản",
    "acc": "tài khoản", "nick": "tài khoản", "dt": "đối tác",
    "ht": "hợp tác", "kn": "kỹ năng", "tb": "thông báo",
    "mn": "mọi người", "k": "không", "ko": "không", "kh": "không",
    "dc": "được", "đc": "được", "j": "gì", "ntn": "như thế nào",
    "vs": "với", "r": "rồi", "login": "đăng nhập", "signin": "đăng nhập",
    "logout": "đăng xuất", "apply": "ứng tuyển", "offer": "lời mời",
    "admin": "quản trị viên", "ad": "quản trị viên",
    "mail": "email", "sdt": "số điện thoại", "news": "bài viết",
    "blog": "bài viết", "audit": "nhật ký", "err": "lỗi", "bug": "lỗi",
    "tui": "tôi", "sp": "hỗ trợ", "kq": "kết quả",
}
PARITY_QUERIES = [
    "Quy trình hợp tác có mấy bước?", "dk to chuc va xac thuc email",
    "Mời sinh viên kích hoạt hàng loạt", "phan cong can bo trong ky",
    "Tạo nhu cầu thực tập ở đâu?", "moi mentor cho nhom thuc tap",
    "Thêm CV vào hồ sơ năng lực", "nop bao cao tuan cho mentor",
    "Mở audit log hệ thống", "admin duyet ho so dang ky to chuc",
    "Chào\u00a0bạn!", "Nấu phở bò thế nào?", "ây đ ô", "🚀",
]


def scope(intent):
    return "SCHOOL_STAFF" if intent.startswith("SCHOOL_STAFF_") else intent.split("_", 1)[0]


def scoped_predict(estimator, questions, scopes):
    """The request's known portal is a candidate mask, not a learned input feature."""
    classes = estimator.classes_.tolist()
    general = {"GREETING", "OUT_OF_SCOPE"}
    for probabilities, portal in zip(estimator.predict_proba(questions), scopes):
        indices = [index for index, label in enumerate(classes)
                   if portal is None or label in general or scope(label) == portal]
        yield classes[max(indices, key=probabilities.__getitem__)]


def validation_scopes(labels):
    # Greetings and out-of-scope questions can appear on any screen.
    return [None if label in {"GREETING", "OUT_OF_SCOPE"} else scope(label) for label in labels]


def scoped_macro_f1(estimator, questions, labels):
    return f1_score(labels, list(scoped_predict(estimator, questions, validation_scopes(labels))), average="macro")


def select_configuration(scores):
    return max(range(len(scores["mean_test_scoped"])), key=lambda i:
               (scores["mean_test_scoped"][i] >= .90, scores["mean_test_unscoped"][i], scores["mean_test_scoped"][i]))


def normalize(text):
    words = NON_WORD.sub(" ", unicodedata.normalize("NFC", text).lower()).split()
    return " ".join(ABBREVIATIONS.get(word, word) for word in words)


def fold(text):
    chars = unicodedata.normalize("NFD", normalize(text).replace("đ", "d"))
    return "".join(char for char in chars if unicodedata.category(char) != "Mn")


def word_ngrams(text):
    """Keep accented word features alongside accent-folded features."""
    accented, unaccented = normalize(text), fold(text)
    for variant in (accented,) if accented == unaccented else (accented, unaccented):
        words = variant.split()
        yield from words
        yield from (left + " " + right for left, right in zip(words, words[1:]))


def write_json(path, data, pretty=False):
    path.parent.mkdir(parents=True, exist_ok=True)
    options = {"indent": 2} if pretty else {"separators": (",", ":")}
    path.write_text(json.dumps(data, ensure_ascii=False, allow_nan=False, **options) + "\n", encoding="utf-8", newline="\n")


def read_jsonl(path):
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def vectorizers(word_limit, char_limit, weights=None):
    return FeatureUnion([
        ("word", TfidfVectorizer(analyzer=word_ngrams, max_features=word_limit)),
        ("char", TfidfVectorizer(analyzer="char_wb", preprocessor=fold, ngram_range=(3, 5), max_features=char_limit)),
    ], transformer_weights=weights)


def feature_artifact(features, weights):
    word, chars = (vectorizer for _, vectorizer in features.transformer_list)
    return {
        "wordVocab": {word: int(index) for word, index in word.vocabulary_.items()}, "wordIdf": word.idf_.round(7).tolist(),
        "charVocab": {word: int(index) for word, index in chars.vocabulary_.items()}, "charIdf": chars.idf_.round(7).tolist(),
        "featureWeights": weights,
    }


def build_qa_index(entries, classes):
    if len({entry["id"] for entry in entries}) != len(entries):
        raise ValueError("Duplicate Q&A IDs")
    all_questions = [fold(text) for entry in entries for text in entry["questions"]]
    if len(set(all_questions)) != len(all_questions):
        raise ValueError("Q&A questions must be unique after normalization")
    for entry in entries:
        if entry["intent"] not in classes or scope(entry["intent"]) != entry["scope"] or not 3 <= len(entry["questions"]) <= 5:
            raise ValueError(f"Invalid Q&A entry: {entry['id']}")

    weights = {"word": 0.65, "char": 1.0}
    features = vectorizers(2200, 5000, weights)
    # The final paraphrase of every case is excluded from fit and index vectors.
    training_questions = [question for entry in entries for question in entry["questions"][:-1]]
    search_terms = [entry.get("searchTerms", "") for entry in entries]
    features.fit(training_questions + [terms for terms in search_terms if terms])
    training_vectors = l2_normalize(features.transform(training_questions))
    term_vectors = l2_normalize(features.transform(search_terms))
    documents = []
    offset = 0
    for i, entry in enumerate(entries):
        count = len(entry["questions"]) - 1
        centroid = l2_normalize(csr_matrix(training_vectors[offset:offset + count].mean(axis=0)))
        documents.append(centroid + 1.2 * term_vectors.getrow(i))
        offset += count
    bank = l2_normalize(vstack(documents)).tocsr()
    bank.sort_indices()
    held_out = [entry["questions"][-1] for entry in entries]
    matrix = (l2_normalize(features.transform(held_out)) @ bank.T).toarray()
    rows, parity, ranks = [], [], []
    included_scopes = set()
    per_scope = {}
    for i, entry in enumerate(entries):
        candidates = [j for j, other in enumerate(entries) if other["scope"] == entry["scope"]]
        ranked = sorted(candidates, key=lambda j: (-matrix[i, j], entries[j]["id"]))
        rank = ranked.index(i) + 1
        ranks.append(rank)
        per_scope.setdefault(entry["scope"], []).append(rank)
        if entry["scope"] not in included_scopes and matrix[i, ranked[2]] > 0:
            included_scopes.add(entry["scope"])
            parity.append({"text": held_out[i], "scope": entry["scope"],
                           "ids": [entries[j]["id"] for j in ranked[:3]],
                           "scores": [round(float(matrix[i, j]), 7) for j in ranked[:3]]})
        vector = bank.getrow(i)
        rows.append({**{key: value for key, value in entry.items() if key not in {"questions", "searchTerms"}},
                     "indices": vector.indices.tolist(), "values": vector.data.round(7).tolist()})

    def accuracy(ranks, k):
        return sum(rank <= k for rank in ranks) / len(ranks)

    metrics = {"caseCount": len(entries), "heldOutCount": len(held_out), "top1Accuracy": accuracy(ranks, 1),
               "top3Accuracy": accuracy(ranks, 3),
               "perScope": {name: {"count": len(scores), "top1Accuracy": accuracy(scores, 1), "top3Accuracy": accuracy(scores, 3)}
                            for name, scores in per_scope.items()}}
    print(f"Q&A retrieval, {len(entries)} cases, Top-1={metrics['top1Accuracy']:.4f}, Top-3={metrics['top3Accuracy']:.4f}")
    if metrics["top1Accuracy"] < 0.85:
        print("Missed cases:", [entry["id"] for entry, rank in zip(entries, ranks) if rank != 1])
        raise SystemExit("Held-out Q&A Top-1 accuracy below 0.85")
    return {**feature_artifact(features, weights), "entries": rows, "parity": parity}, metrics


def main():
    rows = read_jsonl(HERE / "dataset_vi.jsonl")
    questions, labels = zip(*((row["text"], row["intent"]) for row in rows))
    if len(set(map(fold, questions))) != len(questions):
        raise ValueError("Questions must be unique after normalization")
    train_x, test_x, train_y, test_y = train_test_split(
        questions, labels, test_size=0.20, random_state=SEED, stratify=labels)
    pipeline = Pipeline([
        ("features", vectorizers(1150, 3550)),
        ("classifier", LogisticRegression(class_weight="balanced", max_iter=1000)),
    ])
    folds = StratifiedKFold(n_splits=5, shuffle=True, random_state=SEED)
    search = GridSearchCV(pipeline, {"classifier__C": [5, 15, 40, 100],
        "features__transformer_weights": [{"word": weight, "char": 1.0} for weight in (.25, .5, .75, 1.0, 1.4)]},
        scoring={"scoped": scoped_macro_f1, "unscoped": "f1_macro"}, refit=select_configuration, cv=folds, error_score="raise")
    search.fit(train_x, train_y)
    estimator = search.best_estimator_
    prediction = list(scoped_predict(estimator, test_x, validation_scopes(test_y)))
    score = f1_score(test_y, prediction, average="macro")
    classes = estimator.classes_.tolist()
    report = classification_report(test_y, prediction, labels=classes, output_dict=True, zero_division=0)
    metrics = {
        "accuracy": accuracy_score(test_y, prediction), "macroF1": score, "cvMacroF1": float(search.cv_results_["mean_test_scoped"][search.best_index_]),
        "unscopedMacroF1": f1_score(test_y, estimator.predict(test_x), average="macro"),
        "sampleCount": len(rows), "intentCount": len(classes), "trainingCount": len(train_x), "testCount": len(test_x),
        "seed": SEED, "regularizationC": search.best_params_["classifier__C"],
        "featureWeights": search.best_params_["features__transformer_weights"],
        "perIntent": {label: {key: report[label][key] for key in ("precision", "recall", "f1-score", "support")} for label in classes},
        "confusionMatrix": {"labels": classes, "counts": confusion_matrix(test_y, prediction, labels=classes).tolist()},
    }
    print(f"{len(rows)} samples, {len(classes)} intents, accuracy={metrics['accuracy']:.4f}, macroF1={score:.4f}, cvMacroF1={metrics['cvMacroF1']:.4f}")
    print(f"Unscoped macro F1={metrics['unscopedMacroF1']:.4f}")
    if score < .90 or metrics["unscopedMacroF1"] < .85:
        raise SystemExit("Held-out intent macro F1 below target (0.90 scoped, 0.85 unscoped)")
    classifier = estimator["classifier"]
    parity = []
    for question, probabilities in zip(PARITY_QUERIES, estimator.predict_proba(PARITY_QUERIES)):
        top_indices = sorted(range(len(classes)), key=lambda index: (-probabilities[index], index))[:3]
        parity.append({"text": question, "top3": [classes[index] for index in top_indices],
                       "probabilities": [round(float(probabilities[index]), 7) for index in top_indices]})
    artifact = {
        **feature_artifact(estimator["features"], metrics["featureWeights"]),
        "classes": classes, "coef": classifier.coef_.round(7).tolist(),
        "intercept": classifier.intercept_.round(7).tolist(),
        "confidenceThreshold": THRESHOLD, "parity": parity,
    }
    artifact_size = len(json.dumps(artifact, ensure_ascii=False, separators=(",", ":")).encode("utf-8")) + 1
    if artifact_size >= 1_500_000:
        raise SystemExit(f"Model exceeds 1.5 MB ({artifact_size} bytes)")
    qa_index, metrics["qaRetrieval"] = build_qa_index(read_jsonl(HERE / "qa_bank_vi.jsonl"), set(classes))
    write_json(HERE / "metrics.json", metrics, pretty=True)
    write_json(MODEL, artifact)
    write_json(QA_INDEX, qa_index)
    print(f"Exported {MODEL.relative_to(HERE.parents[1])} ({artifact_size} bytes)")


if __name__ == "__main__":
    main()
