package com.my.service.rule;

import java.util.List;

public record AiRuleDraft(
        String title,
        String summary,
        List<String> assumptions,
        List<String> clarificationQuestions,
        List<AiRuleDefinition> rules
) {
    public AiRuleDraft {
        assumptions = List.copyOf(assumptions);
        clarificationQuestions = List.copyOf(clarificationQuestions);
        rules = List.copyOf(rules);
    }
}
