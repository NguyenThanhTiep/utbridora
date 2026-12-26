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
    private static final Map<String, String> ABBREVIATIONS = loadAbbreviations();

    private static Map<String, String> loadAbbreviations() {
        var entries = new HashMap<String, String>();
        try (var stream = AssistantFeatures.class.getResourceAsStream("/assistant/abbreviations.txt")) {
            if (stream == null) throw new IllegalStateException("Missing assistant/abbreviations.txt");
            try (var reader = new java.io.BufferedReader(new java.io.InputStreamReader(stream, java.nio.charset.StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    int tab = line.indexOf('\t');
                    if (tab > 0 && tab + 1 < line.length()) entries.put(line.substring(0, tab), line.substring(tab + 1));
                }
            }
        } catch (java.io.IOException failure) {
            throw new IllegalStateException("Unable to load assistant abbreviations", failure);
        }
        return Map.copyOf(entries);
    }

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
        double norm = unitLength ? Math.hypot(wordCounts.isEmpty() ? 0 : wordWeight, charCounts.isEmpty() ? 0 : charWeight) : 1;
        if (norm > 0) {
            tfIdf(result, wordCounts, wordIdf, 0, wordWeight / norm);
            tfIdf(result, charCounts, charIdf, wordIdf.length, charWeight / norm);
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

    private static void tfIdf(Map<Integer, Double> result, Map<Integer, Integer> counts, double[] idf, int offset, double weight) {
        if (counts.isEmpty()) return;
        double squares = 0;
        for (var entry : counts.entrySet()) {
            double value = entry.getValue() * idf[entry.getKey()];
            squares += value * value;
        }
        double scale = weight / Math.sqrt(squares);
        counts.forEach((index, count) -> result.put(offset + index, scale * count * idf[index]));
    }

    static String fold(String text) { return stripAccents(normalize(text)); }

    private static String normalize(String text) {
        String normalized = Normalizer.normalize(text, Normalizer.Form.NFC).toLowerCase(Locale.ROOT);
        String[] tokens = NON_WORD.matcher(normalized).replaceAll(" ").strip().split(" ");
        for (int i = 0; i < tokens.length; i++) tokens[i] = ABBREVIATIONS.getOrDefault(tokens[i], tokens[i]);
        return String.join(" ", tokens);
    }

    private static String stripAccents(String text) {
        return ACCENTS.matcher(Normalizer.normalize(text.replace('đ', 'd'), Normalizer.Form.NFD)).replaceAll("");
    }
}
