package com.my.web;

import com.my.service.rule.AiRuleVersionService;
import com.my.service.rule.RuleEngineService;
import com.my.web.dto.CreateAiRuleVersionRequest;
import com.my.web.dto.GenerateAiRuleDraftRequest;
import com.my.web.dto.RuleDryRunRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/rules/ai")
public class AiRuleController {
    private final AiRuleVersionService aiRuleVersionService;

    public AiRuleController(AiRuleVersionService aiRuleVersionService) {
        this.aiRuleVersionService = aiRuleVersionService;
    }

    @PostMapping("/drafts")
    public ResponseEntity<AiRuleVersionService.GeneratedDraft> generateDraft(
            @Valid @RequestBody GenerateAiRuleDraftRequest request
    ) {
        return ResponseEntity.ok(aiRuleVersionService.generateDraft(request.businessDescription()));
    }

    @PostMapping("/versions")
    public ResponseEntity<AiRuleVersionService.CreatedRuleVersion> createVersion(
            @Valid @RequestBody CreateAiRuleVersionRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(
                aiRuleVersionService.createVersion(request.businessDescription(), request.draft())
        );
    }

    @GetMapping("/versions")
    public ResponseEntity<?> versions() {
        return ResponseEntity.ok(aiRuleVersionService.listVersions());
    }

    @PostMapping("/versions/{versionNo}/dry-run")
    public ResponseEntity<RuleEngineService.DryRunResult> dryRun(
            @PathVariable long versionNo,
            @Valid @RequestBody RuleDryRunRequest request
    ) {
        return ResponseEntity.ok(aiRuleVersionService.dryRun(
                versionNo,
                request.age(),
                request.coverageAmount(),
                request.productType(),
                request.smoker(),
                request.occupationRisk()
        ));
    }
}
