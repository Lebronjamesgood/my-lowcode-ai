package com.my.service.rule;

import java.math.BigDecimal;

public record RuleBand(
        int minAge,
        int maxAge,
        BigDecimal premiumRate,
        String underwritingResult
) {
}
