package com.my.service.rule;

public interface AiRuleDraftGenerator {
    AiRuleDraft generate(String businessDescription);

    String modelName();

    String promptVersion();
}
