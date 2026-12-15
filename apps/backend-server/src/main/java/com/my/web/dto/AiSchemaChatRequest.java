package com.my.web.dto;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

public record AiSchemaChatRequest(
        @NotNull @Size(min = 1, max = 16) List<@Valid ChatMessage> messages,
        @NotNull JsonNode currentSchema,
        boolean businessOnlyConfirmed
) {
    public record ChatMessage(
            @NotBlank @Size(max = 4_000) String role,
            @NotBlank @Size(max = 4_000) String content
    ) {
    }
}
