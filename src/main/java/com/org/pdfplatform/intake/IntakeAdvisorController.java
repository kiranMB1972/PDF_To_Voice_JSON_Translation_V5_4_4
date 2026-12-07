package com.org.pdfplatform.intake;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/** V5.3.3: POST /api/v1/intake/advise {fileName, hasPageButton, hasAllButton, readablePages} -> {kind, action, target, message, steps}. */
@RestController
@RequestMapping("/api/v1/intake")
public class IntakeAdvisorController {

    private final IntakeAdvisor advisor;

    public IntakeAdvisorController(IntakeAdvisor advisor) { this.advisor = advisor; }

    @PostMapping("/advise")
    public ResponseEntity<Map<String, Object>> advise(@RequestBody Map<String, Object> body) {
        String name = body.get("fileName") == null ? "" : String.valueOf(body.get("fileName"));
        int readable = body.get("readablePages") instanceof Number n ? n.intValue() : 0;
        return ResponseEntity.ok(advisor.advise(name, Boolean.TRUE.equals(body.get("hasPageButton")), Boolean.TRUE.equals(body.get("hasAllButton")), readable));
    }
}
