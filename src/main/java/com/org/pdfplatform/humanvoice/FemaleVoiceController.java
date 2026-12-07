package com.org.pdfplatform.humanvoice;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;

/**
 * V5.3.1 - NEW endpoint of the female human-voice service.
 * GET  /api/v1/voice/human/female/profiles        - every language's profile
 * GET  /api/v1/voice/human/female/profile?lang=es - one language
 * POST /api/v1/voice/human/female/plan {"text","lang"} - the text as sentences with a speed / pitch multiplier and a breath for each
 */
@RestController
@RequestMapping("/api/v1/voice/human/female")
public class FemaleVoiceController {

    private final FemaleVoiceService service;

    public FemaleVoiceController(FemaleVoiceService service) { this.service = service; }

    @GetMapping("/profiles")
    public CompletableFuture<Map<String, VoiceProfile>> profiles() { return service.profiles(); }

    @GetMapping("/profile")
    public CompletableFuture<VoiceProfile> profile(@RequestParam(defaultValue = "all") String lang) { return service.profile(lang); }

    @PostMapping("/plan")
    public CompletableFuture<List<VoicePiece>> plan(@RequestBody Map<String, String> body) { return service.plan(body.get("text"), body.get("lang")); }
}
