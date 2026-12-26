package vn.utbridora.auth.partner;

import java.util.*;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;
import static vn.utbridora.auth.partner.AssistantController.*;
import static vn.utbridora.auth.partner.AssistantKnowledge.contains;

@Component
public class LocalAssistantEngine {
    private static final String GREETING = "GREETING";
    private static final String UNKNOWN = "OUT_OF_SCOPE";
    private static final String CLARIFY = "CLARIFY";
    private static final String ARTICLE = "PUBLIC_ARTICLE";
    private static final String REVIEW = "PUBLIC_REVIEW";
    private static final String STUDENT_ACTIVATION = "PUBLIC_STUDENT_ACTIVATION";
    private static final double QA_THRESHOLD = .42;
    private static final double QA_CLARIFY_THRESHOLD = .24;
    private static final double INTENT_CLARIFY_THRESHOLD = .20;
    private static final Pattern FOLLOW_UP = Pattern.compile(
        "^(roi |the |vay )?(con |neu |truong hop |thi sao|tiep theo|het han|qua han|bi huy|bi tu choi|bam o dau|mat bao lau|can giay to gi|cu the hon|lam sao|lam gi|o dau)");
    private static final Pattern SMALLTALK_GREETING = Pattern.compile(
        "^(?:hi+|hello+|helo+|hey+|alo+|yo+|chao(?: ban| ad| quan tri vien| tro ly| bot| moi nguoi| buoi sang| buoi chieu| buoi toi)?|xin chao(?: ban| moi nguoi)?|good (?:morning|afternoon|evening)|(?:bot|tro ly|ai) oi)$");
    private static final Pattern SMALLTALK_THANKS = Pattern.compile(
        "^(?:cam on(?: ban| nhieu| ad| nha| nhe)?|thanks?|tks|thank you|ok+|oke+|okay|duoc roi|hieu roi|ro roi|bye+|tam biet|tot qua|hay qua)$");
    private static final Pattern SCREEN_HELP = Pattern.compile("\\b(trang nay|man hinh nay|o day)\\b");
    private static final Pattern PAGE_PURPOSE = Pattern.compile(
        "^(?:(?:cho minh hoi|cho toi hoi) )?(?:(?:trang|man hinh|muc|phan) nay "
        + "(?:dung de lam gi|dung lam gi|lam gi|giup gi|co chuc nang gi|de lam gi|co tac dung gi|la gi)"
        + "|(?:minh |toi |em )?(?:co the lam gi o day|lam duoc gi o day)|o day (?:lam gi|lam duoc gi))(?: (?:a|vay|the))?$");
    private static final Pattern PAGE_START = Pattern.compile("^(?:(?:minh|toi|em) )?(?:nen )?bat dau tu dau$");
    private static final Pattern STATUS_REQUEST = Pattern.compile(
        "\\b(trang thai|tinh trang|tinh hinh|tien do|bao nhieu|may ho so|may loi moi|dang o buoc nao)\\b"
        + "|\\b(duyet|xac minh|phan hoi|chap thuan|kich hoat|cong bo|tiep nhan|da nop)\\b.{0,24}\\bchua\\b"
        + "|\\b(?:dang|con) cho (?:duyet|xet) o dau\\b");
    private static final Pattern PARTS = Pattern.compile("(?iu)[?;]+");
    private final TrainedIntentModel model;
    private final AssistantKnowledge knowledge;
    private final TrainedQaRetriever qa;
    public LocalAssistantEngine(TrainedIntentModel model, AssistantKnowledge knowledge, TrainedQaRetriever qa) {
        this.model = model;
        this.knowledge = knowledge;
        this.qa = qa;
    }

    Answer answer(Chat chat, AssistantKnowledge.Context context) {
        String question = TrainedIntentModel.fold(chat.message());
        if (PAGE_PURPOSE.matcher(question).matches() || context.screen() != null && PAGE_START.matcher(question).matches()) {
            var topic = knowledge.pageTopic(context);
            if (topic != null) return polish(guided(context, topic, null, question, 1.0), chat, context);
            var fallback = knowledge.suggestionsOnly(context, null, false);
            return polish(response(CLARIFY, 0.0, new AssistantKnowledge.Guidance(
                "Mình chưa nhận diện được màn hình đang mở. Bạn cho mình biết tên trang trên thanh điều hướng nhé.",
                List.of(), fallback.suggestions())), chat, context);
        }
        if (!context.publicPage() && STATUS_REQUEST.matcher(question).find()) {
            var status = knowledge.statusGuidance(context, question);
            if (status != null) return polish(response(status.actions().isEmpty() ? CLARIFY : "STATUS_GUIDANCE",
                status.actions().isEmpty() ? 0.0 : 1.0, status), chat, context);
        }
        return polish(computeAnswer(chat, context), chat, context);
    }

    private Answer computeAnswer(Chat chat, AssistantKnowledge.Context context) {
        var allowed = new HashSet<>(List.of(GREETING, UNKNOWN));
        context.topics().forEach(topic -> allowed.add(topic.intent()));
        String input = chat.message().strip();
        String current = TrainedIntentModel.fold(input);
        if (SMALLTALK_GREETING.matcher(current).matches())
            return response(GREETING, .99, knowledge.suggestionsOnly(context, null, true));
        if (SMALLTALK_THANKS.matcher(current).matches()) {
            var g = knowledge.suggestionsOnly(context, null, true);
            return new Answer("Không có gì! Nếu bạn cần hỗ trợ thêm về UTBridora cứ nhắn mình nhé.",
                "local-ml", GREETING, .99, List.of(), g.suggestions(), g.suggestions());
        }
        String scope = context.publicPage() ? "PUBLIC" : context.role();
        var direct = qa.find(input, scope);
        var matches = direct;
        String contextual = input;
        boolean followUp = current.split(" ").length <= 14 && FOLLOW_UP.matcher(current).find();
        if (followUp && chat.history() != null) {
            var previous = chat.history().reversed().stream().filter(turn -> "user".equals(turn.role())).limit(2)
                .map(Turn::content).toList();
            if (!previous.isEmpty()) {
                contextual = String.join(" ", previous.reversed()) + " " + input + " " + input;
                var contextualMatches = qa.find(contextual, scope);
                if (!contextualMatches.isEmpty() && (direct.isEmpty() || !confident(direct.getFirst())
                        || contextualMatches.getFirst().score() > direct.getFirst().score())) matches = contextualMatches;
            }
        }
        String query = TrainedIntentModel.fold(contextual);
        var prediction = model.predict(contextual, allowed);
        var parts = Arrays.stream(PARTS.split(input)).map(String::strip).filter(part -> TrainedIntentModel.fold(part).split(" ").length >= 3)
            .limit(3).toList();
        if (parts.size() == 2 && !followUp) {
            Answer first = answerPart(parts.getFirst(), context, scope, allowed);
            Answer second = answerPart(parts.getLast(), context, scope, allowed);
            if (usefulPair(first, second)) return combine(first, second);
        }

        var closest = knowledge.closest(query, context.topics());
        boolean confident = prediction.confidence() >= model.confidenceThreshold();
        var alias = knowledge.matchAlias(query, context.topics());
        var directFeature = knowledge.matchDirectFeature(query, context);
        if (directFeature != null && parts.size() < 2) {
            return guided(context, directFeature, null, query, 0.95);
        }
        if (confident && GREETING.equals(prediction.topIntent()) && parts.size() < 2
                && closest == null && alias == null && matches.isEmpty() && current.split(" ").length <= 5)
            return response(GREETING, prediction.confidence(), knowledge.suggestionsOnly(context, null, true));

        if (context.publicPage() && knowledge.asksReviewStats(current))
            return guided(context, topic(context, REVIEW, current), null, current, probability(prediction, REVIEW));

        if (context.publicPage() && followUp && contains(current, "sinh vien")
                && (contains(query, "dang ky") || contains(query, "kich hoat") || contains(query, "tao tai khoan"))) {
            return guided(context, topic(context, STUDENT_ACTIVATION, current), null, current, probability(prediction, STUDENT_ACTIVATION));
        }
        if (context.publicPage() && (ARTICLE.equals(prediction.topIntent()) || contains(query, "doc")
                || alias != null && ARTICLE.equals(alias.intent()) || !confident)) {
            var article = knowledge.relevantArticle(query, context.articles());
            if (article != null) return guided(context, topic(context, ARTICLE, query), article, query, probability(prediction, ARTICLE));
        }
        if (!matches.isEmpty() && confident(matches.getFirst(), alias))
            return answerMatch(matches.getFirst(), context, query);

        if (context.screen() != null && (followUp || SCREEN_HELP.matcher(query).find())
                && (followUp || closest == null || closest.equals(context.screen()))) {
            return guided(context, context.screen(), null, query, probability(prediction, context.screen().intent()));
        }

        if (context.publicPage() && (context.role().equals("STUDENT") || contains(current, "sinh vien"))
                && (contains(query, "kich hoat") || contains(query, "tao tai khoan") || contains(query, "dang ky")
                    || alias != null && alias.intent().equals("PUBLIC_REGISTRATION"))) {
            return guided(context, topic(context, STUDENT_ACTIVATION, query), null, query, probability(prediction, STUDENT_ACTIVATION));
        }
        if (alias != null) return guided(context, alias, null, query, probability(prediction, alias.intent()));

        if (confident && known(prediction.topIntent())) {
            var alts = buildAlternatives(context, query, prediction.topIntent(), matches, prediction, closest);
            Answer first = guided(context, topic(context, prediction.topIntent(), query), null, query, prediction.confidence(), alts);
            var alternate = prediction.top3Candidates().size() >= 2 ? prediction.top3Candidates().get(1) : null;
            boolean mayCombine = parts.size() > 1 || current.split(" ").length >= 16 && PARTS.matcher(input).find();
            if (mayCombine && alternate != null && known(alternate.intent()) && alternate.confidence() >= .24
                    && prediction.confidence() - alternate.confidence() <= .25) {
                Answer second = guided(context, topic(context, alternate.intent(), query), null, query, alternate.confidence(), List.of());
                if (usefulPair(first, second)) return combine(first, second);
            }
            return first;
        }

        // Tier 2: Medium-confidence clarification instead of jumping straight to OUT_OF_SCOPE.
        double topQaScore = matches.isEmpty() ? 0.0 : matches.getFirst().score();
        boolean topIntentMedium = known(prediction.topIntent()) && prediction.confidence() >= INTENT_CLARIFY_THRESHOLD;
        if (topQaScore >= QA_CLARIFY_THRESHOLD || topIntentMedium || closest != null) {
            var clarifyQuestions = new LinkedHashSet<String>();
            var clarifyActions = new LinkedHashMap<String, Action>();
            if (closest != null) {
                clarifyQuestions.add(closest.question());
                var g = knowledge.guidance(context, closest, null, query);
                for (var act : g.actions()) clarifyActions.putIfAbsent(act.type() + ":" + act.target(), act);
            }
            matches.stream().filter(m -> m.score() >= QA_CLARIFY_THRESHOLD).limit(2).forEach(m -> {
                if (!m.suggestions().isEmpty()) clarifyQuestions.add(m.suggestions().getFirst());
                for (var act : knowledge.qaActions(context, m.actions(), query)) {
                    clarifyActions.putIfAbsent(act.type() + ":" + act.target(), act);
                }
            });
            prediction.top3Candidates().stream()
                .filter(c -> known(c.intent()) && c.confidence() >= INTENT_CLARIFY_THRESHOLD)
                .map(c -> topic(context, c.intent(), query))
                .forEach(t -> {
                    clarifyQuestions.add(t.question());
                    for (var act : knowledge.guidance(context, t, null, query).actions()) {
                        clarifyActions.putIfAbsent(act.type() + ":" + act.target(), act);
                    }
                });
            if (!clarifyQuestions.isEmpty()) {
                double bestScore = Math.max(topQaScore, topIntentMedium ? prediction.confidence() : .22);
                var picked = clarifyQuestions.stream().limit(3).toList();
                return new Answer(
                    "Mình chưa chắc hẳn ý bạn — có phải bạn đang cần hỗ trợ một trong các mục sau không? Hãy bấm chọn bên dưới nhé:",
                    "local-ml", CLARIFY, bestScore,
                    clarifyActions.values().stream().limit(3).toList(),
                    picked, picked
                );
            }
        }

        var open = knowledge.suggestionsOnly(context, closest, false);
        var suggestions = new LinkedHashSet<String>();
        matches.stream().filter(match -> match.score() >= .15).forEach(match -> suggestions.addAll(match.suggestions()));
        prediction.top3Candidates().stream().filter(candidate -> known(candidate.intent()))
            .map(candidate -> topic(context, candidate.intent(), query)).map(AssistantKnowledge.Topic::question).forEach(suggestions::add);
        suggestions.addAll(open.suggestions());
        var finalSuggestions = suggestions.stream().limit(3).toList();
        return new Answer(open.reply(), "local-ml", UNKNOWN, probability(prediction, UNKNOWN),
            open.actions(), finalSuggestions, finalSuggestions);
    }

    private Answer answerPart(String input, AssistantKnowledge.Context context, String scope, Set<String> allowed) {
        String query = TrainedIntentModel.fold(input);
        var prediction = model.predict(input, allowed);
        var matches = qa.find(input, scope);
        var alias = knowledge.matchAlias(query, context.topics());
        if (!matches.isEmpty() && confident(matches.getFirst(), alias)) return answerMatch(matches.getFirst(), context, query);
        if (alias != null) return guided(context, alias, null, query, probability(prediction, alias.intent()));
        if (!known(prediction.topIntent()) || prediction.confidence() < model.confidenceThreshold()) return null;
        var candidate = topic(context, prediction.topIntent(), query);
        return guided(context, candidate, null, query, prediction.confidence());
    }

    private Answer answerMatch(TrainedQaRetriever.Match match, AssistantKnowledge.Context context, String query) {
        if (context.publicPage() && match.intent().equals(ARTICLE)) {
            var article = knowledge.relevantArticle(query, context.articles());
            if (article != null) return guided(context, topic(context, ARTICLE, query), article, query, match.score());
            if (match.id().equals("public-latest-articles")) return guided(context, topic(context, ARTICLE, query), null, query, match.score());
        }
        if (context.publicPage() && match.intent().equals(REVIEW) && (knowledge.asksReviewStats(query) || match.id().equals("public-aggregate")))
            return guided(context, topic(context, REVIEW, query), null, query, match.score());
        return response(match.intent(), match.score(), new AssistantKnowledge.Guidance(match.answer(),
            knowledge.qaActions(context, match.actions(), query), match.suggestions()));
    }

    private boolean confident(TrainedQaRetriever.Match match) { return match.score() >= QA_THRESHOLD; }

    private boolean confident(TrainedQaRetriever.Match match, AssistantKnowledge.Topic alias) {
        return confident(match) && (alias == null || alias.intent().equals(match.intent()) || match.score() >= .55);
    }

    private boolean known(String intent) { return !UNKNOWN.equals(intent) && !GREETING.equals(intent); }

    private AssistantKnowledge.Topic topic(AssistantKnowledge.Context context, String intent, String query) {
        var candidates = context.topics().stream().filter(topic -> topic.intent().equals(intent)).toList();
        if (candidates.isEmpty()) throw new IllegalStateException("Missing assistant topic for " + intent);
        var closest = knowledge.closest(query, candidates);
        if (closest != null) return closest;
        if (context.screen() != null && candidates.contains(context.screen())) return context.screen();
        return candidates.getFirst();
    }

    private boolean usefulPair(Answer first, Answer second) {
        return first != null && second != null && !first.reply().equals(second.reply())
            && (!first.intent().equals(second.intent()) || !first.actions().equals(second.actions()));
    }

    private Answer combine(Answer first, Answer second) {
        var actions = new LinkedHashMap<String, Action>();
        for (var answer : List.of(first, second))
            for (var action : answer.actions()) actions.putIfAbsent(action.type() + ":" + action.target(), action);
        var questions = new LinkedHashSet<>(first.suggestions());
        questions.addAll(second.suggestions());
        return new Answer("• " + first.reply() + "\n\n• " + second.reply(), "local-ml", first.intent(), first.confidence(),
            actions.values().stream().limit(4).toList(), questions.stream().limit(3).toList(), questions.stream().limit(3).toList());
    }

    private Answer guided(AssistantKnowledge.Context context, AssistantKnowledge.Topic topic, AssistantKnowledge.Article article,
                          String query, double confidence) {
        return guided(context, topic, article, query, confidence, List.of());
    }

    private Answer guided(AssistantKnowledge.Context context, AssistantKnowledge.Topic topic, AssistantKnowledge.Article article,
                          String query, double confidence, List<String> alternatives) {
        Objects.requireNonNull(topic, "topic");
        var g = knowledge.guidance(context, topic, article, query);
        var alts = alternatives.isEmpty() ? g.suggestions() : alternatives;
        return new Answer(g.reply(), "local-ml", topic.intent(), confidence, g.actions(), g.suggestions(), alts);
    }

    private List<String> buildAlternatives(AssistantKnowledge.Context context, String query, String chosenIntent,
                                           List<TrainedQaRetriever.Match> matches, TrainedIntentModel.Prediction prediction,
                                           AssistantKnowledge.Topic closest) {
        var alts = new LinkedHashSet<String>();
        prediction.top3Candidates().stream()
            .filter(c -> known(c.intent()) && !c.intent().equals(chosenIntent))
            .map(c -> topic(context, c.intent(), query).question())
            .forEach(alts::add);
        matches.stream().filter(m -> !m.intent().equals(chosenIntent) && !m.suggestions().isEmpty())
            .forEach(m -> alts.add(m.suggestions().getFirst()));
        if (closest != null && !closest.intent().equals(chosenIntent)) alts.add(closest.question());
        return alts.stream().limit(3).toList();
    }

    private double probability(TrainedIntentModel.Prediction prediction, String intent) {
        return prediction.top3Candidates().stream().filter(candidate -> candidate.intent().equals(intent))
            .mapToDouble(TrainedIntentModel.Candidate::confidence).findFirst().orElse(0);
    }

    private Answer response(String intent, double confidence, AssistantKnowledge.Guidance guidance) {
        return new Answer(guidance.reply(), "local-ml", intent, confidence, guidance.actions(), guidance.suggestions(), guidance.suggestions());
    }

    private Answer polish(Answer raw, Chat chat, AssistantKnowledge.Context context) {
        String lastBotReply = "";
        var asked = new HashSet<String>();
        asked.add(TrainedIntentModel.fold(chat.message()));
        if (chat.history() != null) {
            for (var turn : chat.history()) {
                if ("user".equals(turn.role()) && turn.content() != null) {
                    asked.add(TrainedIntentModel.fold(turn.content()));
                } else if ("assistant".equals(turn.role()) && turn.content() != null) {
                    lastBotReply = turn.content().strip();
                }
            }
        }

        final String prevReply = lastBotReply;
        Answer chosen = raw;
        if (!prevReply.isEmpty() && chosen.reply().strip().equals(prevReply) && !GREETING.equals(chosen.intent())) {
            String scope = context.publicPage() ? "PUBLIC" : context.role();
            String query = TrainedIntentModel.fold(chat.message());
            final String rawIntent = raw.intent();
            Answer alt = qa.find(chat.message(), scope).stream()
                .filter(m -> m.score() >= QA_CLARIFY_THRESHOLD && !m.answer().strip().equals(prevReply))
                .findFirst()
                .map(m -> answerMatch(m, context, query))
                .orElse(null);
            if (alt != null && !alt.reply().strip().equals(prevReply)) {
                chosen = alt;
            } else {
                var distinctTopics = context.topics().stream()
                    .filter(t -> !t.intent().equals(rawIntent))
                    .map(AssistantKnowledge.Topic::question)
                    .filter(q -> !asked.contains(TrainedIntentModel.fold(q)))
                    .distinct()
                    .limit(3)
                    .toList();
                chosen = new Answer(
                    "Mình vừa gửi hướng dẫn phần này ở trên. Bạn đang vướng ở bước nào cụ thể, hoặc chọn chủ đề khác bên dưới nhé:",
                    "local-ml", CLARIFY, Math.min(chosen.confidence(), .45),
                    List.of(), distinctTopics, distinctTopics
                );
            }
        }

        final String finalIntent = chosen.intent();
        final String finalReply = chosen.reply();
        String answeredQuestion = context.topics().stream()
            .filter(t -> t.instructions().equals(finalReply))
            .map(AssistantKnowledge.Topic::question)
            .findFirst()
            .orElseGet(() -> {
                var matched = knowledge.closest(TrainedIntentModel.fold(chat.message()), context.topics());
                return matched != null && matched.intent().equals(finalIntent) ? matched.question() : null;
            });
        var cleanActions = chosen.actions() == null ? List.<Action>of() : chosen.actions().stream().limit(2).toList();
        var mergedSuggestions = new ArrayList<String>();
        mergedSuggestions.addAll(filterQuestions(chosen.suggestions(), context, answeredQuestion, asked, 2));
        if (mergedSuggestions.size() < 2) {
            var followUps = AssistantKnowledge.followUpSuggestions(context, finalIntent, answeredQuestion, asked);
            for (var q : followUps) {
                if (mergedSuggestions.stream().noneMatch(existing -> existing.equalsIgnoreCase(q))) {
                    mergedSuggestions.add(q);
                    if (mergedSuggestions.size() >= 2) break;
                }
            }
        }
        var cleanSuggestions = List.copyOf(mergedSuggestions);
        var cleanAlts = filterQuestions(chosen.alternatives(), context, answeredQuestion, asked, 3);
        if (cleanAlts.isEmpty()) cleanAlts = cleanSuggestions;
        return new Answer(chosen.reply(), chosen.mode(), chosen.intent(), chosen.confidence(), cleanActions, cleanSuggestions, cleanAlts);
    }

    private List<String> filterQuestions(List<String> items, AssistantKnowledge.Context context, String answeredQuestion, Set<String> asked, int limit) {
        if (items == null || items.isEmpty()) return List.of();
        String answeredFolded = answeredQuestion == null ? "" : TrainedIntentModel.fold(answeredQuestion);
        var seen = new LinkedHashSet<String>();
        var result = new ArrayList<String>();
        for (var q : items) {
            if (q == null || q.isBlank()) continue;
            if (!AssistantKnowledge.isQuestionRelevantForSubRole(context, q)) continue;
            String folded = TrainedIntentModel.fold(q);
            if (!answeredFolded.isEmpty() && (folded.equals(answeredFolded) || AssistantKnowledge.sameTopicOverlap(folded, answeredFolded))) continue;
            boolean alreadyAsked = asked.stream().anyMatch(ex -> folded.equals(ex) || AssistantKnowledge.sameTopicOverlap(folded, ex));
            if (alreadyAsked || !seen.add(folded)) continue;
            result.add(q.strip());
            if (result.size() >= limit) break;
        }
        return result;
    }
}
