package com.my.service.rule;

import org.springframework.stereotype.Service;

import java.math.BigDecimal;

@Service
public class RuleComparisonService {
    private final RuleVersionService excelRuleVersionService;
    private final AiRuleVersionService aiRuleVersionService;

    public RuleComparisonService(
            RuleVersionService excelRuleVersionService,
            AiRuleVersionService aiRuleVersionService
    ) {
        this.excelRuleVersionService = excelRuleVersionService;
        this.aiRuleVersionService = aiRuleVersionService;
    }

    public ComparisonResult compare(ComparisonInput input) {
        var excel = excelRuleVersionService.dryRun(
                input.excelRuleVersion(),
                input.age(),
                input.coverageAmount(),
                input.productType(),
                input.smoker(),
                input.occupationRisk()
        );
        var ai = aiRuleVersionService.dryRun(
                input.aiRuleVersion(),
                input.age(),
                input.coverageAmount(),
                input.productType(),
                input.smoker(),
                input.occupationRisk()
        );
        return new ComparisonResult(excel, ai);
    }

    public record ComparisonInput(
            long excelRuleVersion,
            long aiRuleVersion,
            int age,
            BigDecimal coverageAmount,
            String productType,
            boolean smoker,
            String occupationRisk
    ) {
    }

    public record ComparisonResult(
            RuleEngineService.DryRunResult excel,
            RuleEngineService.DryRunResult ai
    ) {
    }
}
