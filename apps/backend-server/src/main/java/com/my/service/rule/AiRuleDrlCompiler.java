package com.my.service.rule;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.stereotype.Component;

import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.stream.IntStream;

@Component
public class AiRuleDrlCompiler {
    public String compile(AiRuleDraft draft) {
        StringBuilder drl = new StringBuilder("""
                package com.my.generated;

                import com.my.domain.QuoteRequest;
                import java.math.BigDecimal;
                import java.math.RoundingMode;

                """);

        List<AiRuleDefinition> orderedRules = draft.rules().stream()
                .sorted(Comparator.comparingInt(AiRuleDefinition::priority))
                .toList();
        IntStream.range(0, orderedRules.size()).forEach(index -> appendRule(drl, orderedRules.get(index), index));
        return drl.toString();
    }

    private void appendRule(StringBuilder drl, AiRuleDefinition rule, int index) {
        drl.append("rule \"ai_rule_")
                .append(String.format(Locale.ROOT, "%03d", index + 1))
                .append("\"\n")
                .append("    salience ")
                .append(10_000 - rule.priority())
                .append("\n    no-loop true")
                .append("\nwhen\n");
        if ("DECISION".equals(rule.ruleType())) {
            drl.append("    $quote : QuoteRequest(ruleMatched == false)\n");
        } else {
            drl.append("    $quote : QuoteRequest()\n")
                    .append("    eval(!$quote.hasAppliedModifier(\"")
                    .append(rule.id())
                    .append("\"))\n");
        }
        for (AiRuleCondition condition : rule.conditions()) {
            drl.append("    eval(").append(renderCondition(condition)).append(")\n");
        }
        drl.append("then\n");
        if ("DECISION".equals(rule.ruleType())) {
            drl.append("    $quote.setPremiumRate(new BigDecimal(\"")
                    .append(rule.premiumRate().toPlainString())
                    .append("\"));\n")
                    .append("    $quote.setUnderwritingResult(\"")
                    .append(rule.underwritingResult())
                    .append("\");\n")
                    .append("    $quote.setMatchedRuleId(\"")
                    .append(rule.id())
                    .append("\");\n")
                    .append("    $quote.setRuleMatched(true);\n")
                    .append("    update($quote);\n");
        } else {
            drl.append("    $quote.applyPremiumModifier(new BigDecimal(\"")
                    .append(rule.premiumMultiplier().toPlainString())
                    .append("\"), \"")
                    .append(rule.id())
                    .append("\");\n")
                    .append("    update($quote);\n");
        }
        drl.append("end\n\n");
    }

    private String renderCondition(AiRuleCondition condition) {
        String field = switch (condition.field()) {
            case "age" -> "$quote.getAge()";
            case "coverageAmount" -> "$quote.getCoverageAmount()";
            case "productType" -> "$quote.getProductType()";
            case "smoker" -> "$quote.isSmoker()";
            case "occupationRisk" -> "$quote.getOccupationRisk()";
            default -> throw new IllegalArgumentException("Unsupported validated rule field");
        };
        String operator = switch (condition.operator()) {
            case "EQ" -> "==";
            case "GT" -> ">";
            case "GTE" -> ">=";
            case "LT" -> "<";
            case "LTE" -> "<=";
            default -> throw new IllegalArgumentException("Unsupported validated rule operator");
        };

        JsonNode value = condition.value();
        if ("coverageAmount".equals(condition.field())) {
            return field + ".compareTo(new BigDecimal(\"" + value.decimalValue().toPlainString() +
                    "\")) " + operator + " 0";
        }
        if (value.isTextual()) {
            return field + ".equals(\"" + value.asText() + "\")";
        }
        return field + " " + operator + " " + value.asText();
    }
}
