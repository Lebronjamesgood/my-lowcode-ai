package com.my.service.rule;

import java.util.List;

public class AiRuleDraftValidationException extends RuntimeException {
    private final List<String> issues;

    public AiRuleDraftValidationException(String message, List<String> issues) {
        super(message);
        this.issues = List.copyOf(issues);
    }

    public List<String> getIssues() {
        return issues;
    }
}
