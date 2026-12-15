package com.my.service.schema;

import java.util.List;

public class AiSchemaValidationException extends RuntimeException {
    private final List<String> issues;

    public AiSchemaValidationException(String message, List<String> issues) {
        super(message);
        this.issues = List.copyOf(issues);
    }

    public List<String> getIssues() {
        return issues;
    }
}
