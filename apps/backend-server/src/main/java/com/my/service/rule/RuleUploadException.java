package com.my.service.rule;

public class RuleUploadException extends RuntimeException {
    public RuleUploadException(String message) {
        super(message);
    }

    public RuleUploadException(String message, Throwable cause) {
        super(message, cause);
    }
}
