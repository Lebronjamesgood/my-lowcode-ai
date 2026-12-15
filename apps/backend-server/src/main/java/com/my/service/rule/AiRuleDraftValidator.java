package com.my.service.rule;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Component
public class AiRuleDraftValidator {
    private static final Set<String> FIELDS =
            Set.of("age", "coverageAmount", "productType", "smoker", "occupationRisk");
    private static final Set<String> RESULTS = Set.of("APPROVE", "REFER", "DECLINE");

    private final ObjectMapper objectMapper;

    public AiRuleDraftValidator(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public AiRuleDraft parseAndValidate(JsonNode json) {
        List<String> issues = new ArrayList<>();
        requireObjectKeys(json, Set.of("title", "summary", "assumptions", "clarificationQuestions", "rules"), "draft", issues);

        String title = readString(json, "title", "draft", 120, issues);
        String summary = readString(json, "summary", "draft", 1_000, issues);
        List<String> assumptions = readStringArray(json.path("assumptions"), "draft.assumptions", 20, issues);
        List<String> questions = readStringArray(
                json.path("clarificationQuestions"), "draft.clarificationQuestions", 20, issues
        );
        JsonNode ruleNodes = json.path("rules");
        if (!ruleNodes.isArray() || ruleNodes.size() > 100 ||
                (ruleNodes.isEmpty() && questions.isEmpty())) {
            issues.add("draft.rules must contain 1 to 100 rules unless clarificationQuestions are provided");
        }

        List<AiRuleDefinition> rules = new ArrayList<>();
        Set<String> ruleIds = new HashSet<>();
        Set<Integer> priorities = new HashSet<>();
        if (ruleNodes.isArray()) {
            for (int index = 0; index < ruleNodes.size() && index < 100; index++) {
                String path = "draft.rules[" + index + "]";
                JsonNode ruleNode = ruleNodes.get(index);
                requireObjectKeys(ruleNode, Set.of(
                        "id", "description", "priority", "ruleType", "conditions", "underwritingResult",
                        "premiumRate", "premiumMultiplier"
                ), path, issues);

                String id = readString(ruleNode, "id", path, 80, issues);
                if (!id.matches("[A-Za-z][A-Za-z0-9_-]*")) {
                    issues.add(path + ".id must be a valid rule identifier");
                } else if (!ruleIds.add(id)) {
                    issues.add(path + ".id must be unique");
                }
                String description = readString(ruleNode, "description", path, 500, issues);
                int priority = readInteger(ruleNode.path("priority"), path + ".priority", 1, 10_000, issues);
                if (!priorities.add(priority)) {
                    issues.add(path + ".priority must be unique");
                }

                String ruleType = readString(ruleNode, "ruleType", path, 32, issues);
                if (!Set.of("DECISION", "PREMIUM_MODIFIER").contains(ruleType)) {
                    issues.add(path + ".ruleType must be DECISION or PREMIUM_MODIFIER");
                }
                List<AiRuleCondition> conditions = parseConditions(ruleNode.path("conditions"), path, issues);
                String outcome = "";
                BigDecimal rate = null;
                if ("DECISION".equals(ruleType)) {
                    outcome = readString(ruleNode, "underwritingResult", path, 16, issues);
                    if (!RESULTS.contains(outcome)) {
                        issues.add(path + ".underwritingResult must be APPROVE, REFER, or DECLINE for DECISION rules");
                    }
                    rate = readDecimal(ruleNode.path("premiumRate"), path + ".premiumRate", issues);
                    if (rate != null && (rate.signum() <= 0 || rate.compareTo(BigDecimal.ONE) > 0)) {
                        issues.add(path + ".premiumRate must be greater than 0 and at most 1 for DECISION rules");
                    }
                } else if ("PREMIUM_MODIFIER".equals(ruleType)) {
                    if (!ruleNode.path("underwritingResult").isNull() || !ruleNode.path("premiumRate").isNull()) {
                        issues.add(path + " PREMIUM_MODIFIER rules must set underwritingResult and premiumRate to null");
                    }
                }
                BigDecimal multiplier = readDecimal(
                        ruleNode.path("premiumMultiplier"), path + ".premiumMultiplier", issues
                );
                if (multiplier != null &&
                        (multiplier.compareTo(new BigDecimal("0.01")) < 0 ||
                                multiplier.compareTo(BigDecimal.TEN) > 0)) {
                    issues.add(path + ".premiumMultiplier must be between 0.01 and 10");
                }
                if ("DECISION".equals(ruleType) &&
                        multiplier != null && multiplier.compareTo(BigDecimal.ONE) != 0) {
                    issues.add(path + ".premiumMultiplier must be 1 for DECISION rules; use separate modifier rules");
                }

                if (isValidRule(id, description, priority, ruleType, conditions, outcome, rate, multiplier)) {
                    rules.add(new AiRuleDefinition(
                            id, description, priority, ruleType, conditions, outcome, rate, multiplier
                    ));
                }
            }
        }
        if (questions.isEmpty() && rules.stream().noneMatch(rule -> "DECISION".equals(rule.ruleType()))) {
            issues.add("draft.rules must include at least one DECISION rule before it can be saved");
        }

        if (!issues.isEmpty()) {
            throw new AiRuleDraftValidationException("AI rule draft failed validation", issues);
        }
        return new AiRuleDraft(title, summary, assumptions, questions, rules);
    }

    public JsonNode toJson(AiRuleDraft draft) {
        return objectMapper.valueToTree(draft);
    }

    private List<AiRuleCondition> parseConditions(JsonNode conditions, String rulePath, List<String> issues) {
        String path = rulePath + ".conditions";
        if (!conditions.isArray() || conditions.isEmpty() || conditions.size() > 20) {
            issues.add(path + " must contain between 1 and 20 conditions");
            return List.of();
        }

        List<AiRuleCondition> parsed = new ArrayList<>();
        Set<String> operators = new HashSet<>();
        for (int index = 0; index < conditions.size(); index++) {
            String conditionPath = path + "[" + index + "]";
            JsonNode condition = conditions.get(index);
            requireObjectKeys(condition, Set.of("field", "operator", "value"), conditionPath, issues);
            String field = readString(condition, "field", conditionPath, 40, issues);
            String operator = readString(condition, "operator", conditionPath, 8, issues);
            JsonNode value = condition.path("value");
            if (!FIELDS.contains(field)) {
                issues.add(conditionPath + ".field is not supported");
            }
            if (!isValidCondition(field, operator, value)) {
                issues.add(conditionPath + " has an invalid operator or value for " + field);
            }
            if (!operators.add(field + ":" + operator)) {
                issues.add(conditionPath + " duplicates a field/operator pair");
            }
            parsed.add(new AiRuleCondition(field, operator, value.deepCopy()));
        }
        return parsed;
    }

    private boolean isValidCondition(String field, String operator, JsonNode value) {
        if ("age".equals(field)) {
            return Set.of("EQ", "GT", "GTE", "LT", "LTE").contains(operator) &&
                    value.isIntegralNumber() && value.intValue() >= 0 && value.intValue() <= 120;
        }
        if ("coverageAmount".equals(field)) {
            if (!Set.of("EQ", "GT", "GTE", "LT", "LTE").contains(operator) || !value.isNumber()) {
                return false;
            }
            BigDecimal amount = value.decimalValue();
            return amount.signum() >= 0 &&
                    amount.compareTo(new BigDecimal("1000000000")) <= 0 &&
                    amount.precision() <= 14 && amount.scale() <= 4;
        }
        if ("smoker".equals(field)) {
            return "EQ".equals(operator) && value.isBoolean();
        }
        if ("productType".equals(field)) {
            return "EQ".equals(operator) && value.isTextual() &&
                    value.asText().matches("[A-Za-z0-9_-]{1,60}");
        }
        if ("occupationRisk".equals(field)) {
            return "EQ".equals(operator) && value.isTextual() &&
                    Set.of("LOW", "MODERATE", "HIGH").contains(value.asText());
        }
        return false;
    }

    private void requireObjectKeys(JsonNode node, Set<String> allowed, String path, List<String> issues) {
        if (!node.isObject()) {
            issues.add(path + " must be an object");
            return;
        }
        node.fieldNames().forEachRemaining(name -> {
            if (!allowed.contains(name)) {
                issues.add(path + " contains unsupported property " + name);
            }
        });
        for (String required : allowed) {
            if (!node.has(required)) {
                issues.add(path + "." + required + " is required");
            }
        }
    }

    private String readString(JsonNode node, String name, String path, int maxLength, List<String> issues) {
        JsonNode value = node.path(name);
        if (!value.isTextual() || value.asText().isBlank() || value.asText().length() > maxLength) {
            issues.add(path + "." + name + " must be non-empty text of at most " + maxLength + " characters");
            return "";
        }
        return value.asText().trim();
    }

    private List<String> readStringArray(JsonNode array, String path, int maxItems, List<String> issues) {
        if (!array.isArray() || array.size() > maxItems) {
            issues.add(path + " must be an array with at most " + maxItems + " items");
            return List.of();
        }
        List<String> values = new ArrayList<>();
        for (int index = 0; index < array.size(); index++) {
            JsonNode value = array.get(index);
            if (!value.isTextual() || value.asText().isBlank() || value.asText().length() > 500) {
                issues.add(path + "[" + index + "] must be non-empty text of at most 500 characters");
            } else {
                values.add(value.asText().trim());
            }
        }
        return values;
    }

    private int readInteger(JsonNode value, String path, int min, int max, List<String> issues) {
        if (!value.isIntegralNumber() || !value.canConvertToInt() ||
                value.intValue() < min || value.intValue() > max) {
            issues.add(path + " must be an integer from " + min + " to " + max);
            return min;
        }
        return value.intValue();
    }

    private BigDecimal readDecimal(JsonNode value, String path, List<String> issues) {
        if (!value.isNumber()) {
            issues.add(path + " must be numeric");
            return null;
        }
        BigDecimal decimal = value.decimalValue();
        if (decimal.precision() > 12 || decimal.scale() > 8) {
            issues.add(path + " exceeds the supported precision");
            return null;
        }
        return decimal;
    }

    private boolean isValidRule(
            String id,
            String description,
            int priority,
            String ruleType,
            List<AiRuleCondition> conditions,
            String outcome,
            BigDecimal rate,
            BigDecimal multiplier
    ) {
        if (id.isBlank() || description.isBlank() || priority < 1 || conditions.isEmpty() || multiplier == null) {
            return false;
        }
        return "DECISION".equals(ruleType)
                ? RESULTS.contains(outcome) && rate != null
                : "PREMIUM_MODIFIER".equals(ruleType) && outcome.isEmpty() && rate == null;
    }
}
