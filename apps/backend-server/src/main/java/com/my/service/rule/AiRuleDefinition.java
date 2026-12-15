package com.my.service.rule;

import java.math.BigDecimal;
import java.util.List;

public record AiRuleDefinition(
        String id,
        String description,
        int priority,
        String ruleType,
        List<AiRuleCondition> conditions,
        String underwritingResult,
        BigDecimal premiumRate,
        BigDecimal premiumMultiplier
) {
    public AiRuleDefinition {
        conditions = List.copyOf(conditions);
    }
}
