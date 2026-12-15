package com.my.web.dto;

import java.math.BigDecimal;

public record DryRunResponse(
        long ruleVersion,
        BigDecimal premium,
        String underwritingResult,
        int firedRules,
        String matchedRuleId
) {
}
