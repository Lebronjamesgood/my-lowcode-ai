package com.my.service.rule;

public class NoActiveRuleException extends RuntimeException {
    public NoActiveRuleException() {
        super("No active rule version is available");
    }
}
