package vn.utbridora.auth.modules.matching.api;

import org.springframework.web.bind.annotation.*;
import vn.utbridora.auth.operations.OperationFailure;

/** Old clients receive a terminal response. No job, snapshot or inference is created. */
@RestController @RequestMapping("/api/v1/matching")
public class AdvisoryController {
    @PostMapping("/runs/{id}/advisories") public void create() {
        throw retired();
    }
    @GetMapping("/advisories/{id}") public void metadata() {
        throw retired();
    }
    @GetMapping("/advisories/{id}/items") public void items() {
        throw retired();
    }
    private static OperationFailure retired() {
        return new OperationFailure(410,"AI_ADVISORY_RETIRED",
            "Gợi ý AI đã ngừng cung cấp. Vui lòng sử dụng kết quả đối chiếu và đề cử thủ công.",null);
    }
}
