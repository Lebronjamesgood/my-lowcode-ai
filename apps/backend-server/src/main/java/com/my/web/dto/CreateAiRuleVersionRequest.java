package com.my.web.dto;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.AssertTrue;

public record CreateAiRuleVersionRequest(
        @NotBlank @Size(max = 4000) String businessDescription,
        @NotNull JsonNode draft,
        @AssertTrue boolean businessOnlyConfirmed
) {
}
