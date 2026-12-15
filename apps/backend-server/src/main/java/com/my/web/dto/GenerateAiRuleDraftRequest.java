package com.my.web.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.AssertTrue;

public record GenerateAiRuleDraftRequest(
        @NotBlank @Size(max = 4000) String businessDescription,
        @AssertTrue boolean businessOnlyConfirmed
) {
}
