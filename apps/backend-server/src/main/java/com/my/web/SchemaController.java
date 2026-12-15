package com.my.web;

import com.my.service.rule.RuleEngineService;
import com.my.service.schema.SchemaVersionService;
import com.my.web.dto.CurrentSchemaResponse;
import com.my.web.dto.DryRunRequest;
import com.my.web.dto.DryRunResponse;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/schema")
public class SchemaController {
    private final RuleEngineService ruleEngineService;
    private final SchemaVersionService schemaVersionService;

    public SchemaController(
            RuleEngineService ruleEngineService,
            SchemaVersionService schemaVersionService
    ) {
        this.ruleEngineService = ruleEngineService;
        this.schemaVersionService = schemaVersionService;
    }

    @PostMapping("/dry-run")
    public ResponseEntity<DryRunResponse> dryRun(@Valid @RequestBody DryRunRequest request) {
        RuleEngineService.DryRunResult result = ruleEngineService.dryRun(
                request.age(),
                request.coverageAmount()
        );
        return ResponseEntity.ok(new DryRunResponse(
                result.ruleVersion(),
                result.premium(),
                result.underwritingResult(),
                result.firedRules(),
                result.matchedRuleId()
        ));
    }

    @GetMapping("/current")
    public ResponseEntity<CurrentSchemaResponse> current() {
        SchemaVersionService.CurrentSchema current = schemaVersionService.getCurrentSchema();
        return ResponseEntity.ok(new CurrentSchemaResponse(
                current.schemaVersion(),
                current.ruleVersion(),
                current.schema()
        ));
    }
}
