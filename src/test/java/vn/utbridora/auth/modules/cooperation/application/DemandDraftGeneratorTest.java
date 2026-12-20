package vn.utbridora.auth.modules.cooperation.application;

import java.util.List;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;

class DemandDraftGeneratorTest {
    private final DemandDraftGenerator generator =
        new DemandDraftGenerator(JsonMapper.builder().build(), true, "unused-test-key", "test-model");

    @Test
    void blocksPreviewWhenDescriptionContainsPersonalInformation() {
        assertThat(generator.generate("Tuyển thực tập sinh. Liên hệ ungvien@example.test.")).isEmpty();
    }

    @Test
    void respectsFallbackProviderAndDisabledFlag() {
        var fallback = new DemandDraftGenerator(
            JsonMapper.builder().build(), true, "fallback", "unused-test-key", "test-model",
            "http://localhost:11434", "qwen2.5:7b");
        assertThat(fallback.generate("Tuyển 3 thực tập sinh quan trắc môi trường.")).isEmpty();

        var disabled = new DemandDraftGenerator(JsonMapper.builder().build(), false, "unused-test-key", "test-model");
        assertThat(disabled.generate("Tuyển 3 thực tập sinh quan trắc môi trường.")).isEmpty();
    }

    @Test
    void parsesStructuredFieldsValidatesBoundsAndBlocksPersonalInformationInOutput() {
        var parsed = generator.parseDraft("""
            {
              "title": "Thực tập sinh quan trắc môi trường",
              "description": "Tham gia hoạt động quan trắc thực địa.\\n- Lấy mẫu nước hiện trường\\n- Tổng hợp báo cáo tuần",
              "benefits": "Hỗ trợ ăn trưa, đi lại và mentor hướng dẫn trực tiếp.",
              "quantity": 3,
              "location": "Ninh Kiều, Cần Thơ",
              "startDate": "2026-10-01",
              "endDate": "2027-03-31",
              "deadline": "2026-09-30T17:00",
              "requiredSkills": [
                {"name": "Lấy mẫu nước", "minLevel": 2, "minYearsPractice": -1},
                {"name": "Quan trắc môi trường", "minLevel": 2, "minYearsPractice": 0.5}
              ],
              "preferredSkills": [
                {"name": "QGIS", "minLevel": 1, "minYearsPractice": 0}
              ],
              "majorNames": ["Kỹ thuật môi trường"]
            }
            """);
        assertThat(parsed).isPresent();
        var draft = parsed.orElseThrow();
        assertThat(draft.title()).isEqualTo("Thực tập sinh quan trắc môi trường");
        assertThat(draft.quantity()).isEqualTo(3);
        assertThat(draft.location()).isEqualTo("Ninh Kiều, Cần Thơ");
        assertThat(draft.startDate()).isEqualTo("2026-10-01");
        assertThat(draft.endDate()).isEqualTo("2027-03-31");
        assertThat(draft.deadline()).isEqualTo("2026-09-30T17:00");
        assertThat(draft.requiredSkills()).containsExactly(
            new DemandDraftGenerator.SkillHint("Lấy mẫu nước", 2, null),
            new DemandDraftGenerator.SkillHint("Quan trắc môi trường", 2, 0.5)
        );
        assertThat(draft.preferredSkills()).containsExactly(
            new DemandDraftGenerator.SkillHint("QGIS", 1, 0.0)
        );
        assertThat(draft.majorNames()).containsExactly("Kỹ thuật môi trường");

        assertThat(generator.parseDraft("""
            {"title":123,"description":"Liên hệ ungvien@example.test.","quantity":0,"startDate":"2027-05-01","endDate":"2027-04-01","deadline":"invalid"}
            """)).contains(new DemandDraftGenerator.Draft("", "", "", null, "", "2027-05-01", "", "", List.of(), List.of(), List.of()));

        assertThat(generator.parseDraft("""
            {"title":123,"description":"Liên hệ ungvien@example.test."}
            """)).isEmpty();
    }
}
