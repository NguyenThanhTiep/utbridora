package vn.utbridora.auth.partner;

import java.text.Normalizer;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/** Shared tokenization and sparse TF-IDF for both locally trained artifacts. */
final class AssistantFeatures {
    private static final Pattern NON_WORD = Pattern.compile("[^a-z0-9àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]+");
    private static final Pattern ACCENTS = Pattern.compile("\\p{Mn}");
    private static final Map<String, String> ABBREVIATIONS = Map.ofEntries(
        Map.entry("dk", "đăng ký"), Map.entry("đk", "đăng ký"), Map.entry("sv", "sinh viên"), Map.entry("dn", "doanh nghiệp"),
        Map.entry("mk", "mật khẩu"), Map.entry("pass", "mật khẩu"), Map.entry("password", "mật khẩu"), Map.entry("pwd", "mật khẩu"),
        Map.entry("tt", "thực tập"), Map.entry("intern", "thực tập"), Map.entry("internship", "thực tập"),
        Map.entry("hs", "hồ sơ"), Map.entry("cty", "công ty"), Map.entry("company", "doanh nghiệp"),
        Map.entry("school", "nhà trường"), Map.entry("uni", "nhà trường"), Map.entry("student", "sinh viên"),
        Map.entry("faq", "câu hỏi thường gặp"), Map.entry("tv", "tư vấn"), Map.entry("nv", "nguyện vọng"),
        Map.entry("bc", "báo cáo"), Map.entry("dg", "đánh giá"), Map.entry("review", "đánh giá"),
        Map.entry("hd", "hướng dẫn"), Map.entry("ql", "quản lý"), Map.entry("tk", "tài khoản"),
        Map.entry("acc", "tài khoản"), Map.entry("nick", "tài khoản"), Map.entry("dt", "đối tác"),
        Map.entry("ht", "hợp tác"), Map.entry("kn", "kỹ năng"), Map.entry("tb", "thông báo"),
        Map.entry("mn", "mọi người"), Map.entry("k", "không"), Map.entry("ko", "không"), Map.entry("kh", "không"),
        Map.entry("dc", "được"), Map.entry("đc", "được"), Map.entry("j", "gì"), Map.entry("ntn", "như thế nào"),
        Map.entry("vs", "với"), Map.entry("r", "rồi"), Map.entry("login", "đăng nhập"), Map.entry("signin", "đăng nhập"),
        Map.entry("logout", "đăng xuất"), Map.entry("apply", "ứng tuyển"), Map.entry("offer", "lời mời"),
        Map.entry("admin", "quản trị viên"), Map.entry("ad", "quản trị viên"),
        Map.entry("mail", "email"), Map.entry("sdt", "số điện thoại"), Map.entry("news", "bài viết"),
        Map.entry("blog", "bài viết"), Map.entry("audit", "nhật ký"), Map.entry("err", "lỗi"), Map.entry("bug", "lỗi"),
        Map.entry("tui", "tôi"), Map.entry("sp", "hỗ trợ"), Map.entry("kq", "kết quả"));

    private final Map<String, Integer> words, chars;
    private final double[] wordIdf, charIdf;
    private final double wordWeight, charWeight;

    AssistantFeatures(Map<String, Integer> words, double[] wordIdf, Map<String, Integer> chars, double[] charIdf,
                      Map<String, Double> weights) {
        if (words.size() != wordIdf.length || chars.size() != charIdf.length) throw new IllegalStateException("Invalid assistant vocabulary dimensions");
        this.words = Map.copyOf(words);
        this.chars = Map.copyOf(chars);
        this.wordIdf = wordIdf;
        this.charIdf = charIdf;
        this.wordWeight = weights.get("word");
        this.charWeight = weights.get("char");
    }

    int size() { return wordIdf.length + charIdf.length; }

    Map<Integer, Double> vector(String text, boolean unitLength) {
        String accented = normalize(text);
        String folded = stripAccents(accented);
        Map<Integer, Integer> wordCounts = new HashMap<>(), charCounts = new HashMap<>();
        addWords(accented, wordCounts);
        if (!accented.equals(folded)) addWords(folded, wordCounts);
        if (!folded.isEmpty()) for (String word : folded.split(" ")) {
            String padded = " " + word + " ";
            for (int length = 3; length <= 5; length++) {
                if (padded.length() <= length) { count(chars, charCounts, padded); break; }
                for (int offset = 0; offset + length <= padded.length(); offset++)
                    count(chars, charCounts, padded.substring(offset, offset + length));
            }
        }
        Map<Integer, Double> result = new HashMap<>();
        double wordNorm = tfIdfNorm(wordCounts, wordIdf), charNorm = tfIdfNorm(charCounts, charIdf);
        double norm = unitLength ? Math.hypot(wordNorm > 0 ? wordWeight : 0, charNorm > 0 ? charWeight : 0) : 1;
        if (norm > 0) {
            tfIdf(result, wordCounts, wordIdf, 0, wordWeight / norm, wordNorm);
            tfIdf(result, charCounts, charIdf, wordIdf.length, charWeight / norm, charNorm);
        }
        return result;
    }

    private void addWords(String text, Map<Integer, Integer> counts) {
        if (text.isEmpty()) return;
        var tokens = text.split(" ");
        for (int i = 0; i < tokens.length; i++) {
            count(words, counts, tokens[i]);
            if (i + 1 < tokens.length) count(words, counts, tokens[i] + " " + tokens[i + 1]);
        }
    }

    private static void count(Map<String, Integer> vocabulary, Map<Integer, Integer> counts, String token) {
        Integer feature = vocabulary.get(token);
        if (feature != null) counts.merge(feature, 1, Integer::sum);
    }

    private static double tfIdfNorm(Map<Integer, Integer> counts, double[] idf) {
        double norm = 0;
        for (var entry : counts.entrySet()) {
            norm = Math.hypot(norm, entry.getValue() * idf[entry.getKey()]);
        }
        return norm;
    }

    private static void tfIdf(Map<Integer, Double> result, Map<Integer, Integer> counts, double[] idf, int offset, double weight, double norm) {
        if (norm == 0 || weight == 0) return;
        counts.forEach((index, count) -> {
            double value = weight * (count * idf[index] / norm);
            if (value != 0) result.put(offset + index, value);
        });
    }

    static String fold(String text) { return text == null ? "" : stripAccents(normalize(text)); }

    private static String normalize(String text) {
        if (text == null) return "";
        String normalized = Normalizer.normalize(text, Normalizer.Form.NFC).toLowerCase(Locale.ROOT);
        String[] tokens = NON_WORD.matcher(normalized).replaceAll(" ").strip().split(" ");
        for (int i = 0; i < tokens.length; i++) tokens[i] = ABBREVIATIONS.getOrDefault(tokens[i], tokens[i]);
        return String.join(" ", tokens);
    }

    private static String stripAccents(String text) {
        return ACCENTS.matcher(Normalizer.normalize(text.replace('đ', 'd'), Normalizer.Form.NFD)).replaceAll("");
    }
}
