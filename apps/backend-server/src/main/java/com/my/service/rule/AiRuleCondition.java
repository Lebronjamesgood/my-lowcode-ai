package com.my.service.rule;

import com.fasterxml.jackson.databind.JsonNode;

public record AiRuleCondition(String field, String operator, JsonNode value) {
}
