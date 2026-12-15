package com.my.web.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

public record DryRunRequest(
        @Min(0) @Max(120) int age,
        @NotNull
        @DecimalMin("0.01")
        @DecimalMax("1000000000.00")
        BigDecimal coverageAmount
) {
}
