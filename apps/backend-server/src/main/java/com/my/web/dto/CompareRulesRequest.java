package com.my.web.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;

import java.math.BigDecimal;

public record CompareRulesRequest(
        @Positive long excelRuleVersion,
        @Positive long aiRuleVersion,
        @Min(0) @Max(120) int age,
        @NotNull @DecimalMin("0.01") @DecimalMax("1000000000.00") BigDecimal coverageAmount,
        @NotBlank @Pattern(regexp = "[A-Za-z0-9_-]{1,60}") String productType,
        @NotNull Boolean smoker,
        @NotBlank @Pattern(regexp = "LOW|MODERATE|HIGH") String occupationRisk
) {
}
