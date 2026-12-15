package com.my.web.dto;

import com.fasterxml.jackson.databind.JsonNode;

public record CurrentSchemaResponse(long schemaVersion, long ruleVersion, JsonNode schema) {
}
