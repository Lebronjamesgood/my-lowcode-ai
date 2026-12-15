package com.my.web;

import com.my.service.rule.RuleComparisonService;
import com.my.service.rule.RuleEngineService;
import com.my.service.rule.RuleVersionService;
import com.my.service.rule.RuleVersionService.RuleVersionSummary;
import com.my.web.dto.CompareRulesRequest;
import com.my.web.dto.RuleDryRunRequest;
import com.my.web.dto.UploadRuleResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

@Validated
@RestController
@RequestMapping("/api/rules")
public class RuleController {
    private final RuleVersionService ruleVersionService;
    private final RuleComparisonService ruleComparisonService;

    public RuleController(
            RuleVersionService ruleVersionService,
            RuleComparisonService ruleComparisonService
    ) {
        this.ruleVersionService = ruleVersionService;
        this.ruleComparisonService = ruleComparisonService;
    }

    @PostMapping(value = "/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<UploadRuleResponse> upload(
            @RequestParam("file") @NotNull MultipartFile file
    ) {
        RuleVersionService.UploadResult result = ruleVersionService.uploadExcel(file);
        return ResponseEntity.status(HttpStatus.CREATED).body(
                new UploadRuleResponse(result.ruleVersion(), result.status(), result.ruleCount())
        );
    }

    @GetMapping("/versions")
    public ResponseEntity<List<RuleVersionSummary>> versions() {
        return ResponseEntity.ok(ruleVersionService.listVersions());
    }

    @PostMapping("/versions/{versionNo}/dry-run")
    public ResponseEntity<RuleEngineService.DryRunResult> dryRunExcelVersion(
            @PathVariable long versionNo,
            @Valid @RequestBody RuleDryRunRequest request
    ) {
        return ResponseEntity.ok(ruleVersionService.dryRun(
                versionNo,
                request.age(),
                request.coverageAmount(),
                request.productType(),
                request.smoker(),
                request.occupationRisk()
        ));
    }

    @PostMapping("/compare")
    public ResponseEntity<RuleComparisonService.ComparisonResult> compare(
            @Valid @RequestBody CompareRulesRequest request
    ) {
        return ResponseEntity.ok(ruleComparisonService.compare(new RuleComparisonService.ComparisonInput(
                request.excelRuleVersion(),
                request.aiRuleVersion(),
                request.age(),
                request.coverageAmount(),
                request.productType(),
                request.smoker(),
                request.occupationRisk()
        )));
    }
}
