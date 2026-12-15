package com.my.service.rule;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.my.domain.QuoteRequest;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class AiRuleDrlCompilerTest {
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final AiRuleDraftValidator validator = new AiRuleDraftValidator(objectMapper);

    @Test
    void compilesValidatedConditionsAndExecutesOnlyTheHighestPriorityMatch() throws Exception {
        AiRuleDraft draft = validator.parseAndValidate(objectMapper.readTree("""
                {
                  "title": "Term cover",
                  "summary": "Example rules",
                  "assumptions": [],
                  "clarificationQuestions": [],
                  "rules": [
                    {
                      "id": "standard-term",
                      "description": "Approve the stated standard term case",
                      "priority": 1,
                      "ruleType": "DECISION",
                      "conditions": [
                        {"field":"age","operator":"GTE","value":18},
                        {"field":"age","operator":"LTE","value":60},
                        {"field":"coverageAmount","operator":"LTE","value":500000},
                        {"field":"productType","operator":"EQ","value":"TERM_LIFE"}
                      ],
                      "underwritingResult": "APPROVE",
                      "premiumRate": 0.01,
                      "premiumMultiplier": 1
                    },
                    {
                      "id": "fallback-term",
                      "description": "Lower-priority fallback that must not override a match",
                      "priority": 10,
                      "ruleType": "DECISION",
                      "conditions": [{"field":"age","operator":"GTE","value":18}],
                      "underwritingResult": "REFER",
                      "premiumRate": 0.02,
                      "premiumMultiplier": 1
                    },
                    {
                      "id": "smoker-factor",
                      "description": "Apply the stated smoker surcharge",
                      "priority": 2,
                      "ruleType": "PREMIUM_MODIFIER",
                      "conditions": [{"field":"smoker","operator":"EQ","value":true}],
                      "underwritingResult": null,
                      "premiumRate": null,
                      "premiumMultiplier": 1.5
                    },
                    {
                      "id": "occupation-factor",
                      "description": "Apply the stated low-risk occupation factor",
                      "priority": 3,
                      "ruleType": "PREMIUM_MODIFIER",
                      "conditions": [{"field":"occupationRisk","operator":"EQ","value":"LOW"}],
                      "underwritingResult": null,
                      "premiumRate": null,
                      "premiumMultiplier": 1.1
                    }
                  ]
                }
                """));
        RuleEngineService engine = new RuleEngineService(
                5_242_880,
                new FormSchemaWorkbookReader(objectMapper)
        );
        var kieBase = engine.compileDrl(new AiRuleDrlCompiler().compile(draft));

        QuoteRequest quote = new QuoteRequest(35, new BigDecimal("100000"));
        quote.setProductType("TERM_LIFE");
        quote.setSmoker(true);
        quote.setOccupationRisk("LOW");
        RuleEngineService.DryRunResult result = engine.dryRun(7, kieBase, quote);

        assertEquals(new BigDecimal("1650.00"), result.premium());
        assertEquals("APPROVE", result.underwritingResult());
        assertEquals("standard-term", result.matchedRuleId());
        assertEquals(3, result.firedRules());
    }

    @Test
    void rejectsUnsupportedRuleFieldsAndExecutableProperties() throws Exception {
        var unsupportedField = objectMapper.readTree("""
                {
                  "title":"Test",
                  "summary":"Test",
                  "assumptions":[],
                  "clarificationQuestions":[],
                  "rules":[{
                    "id":"unsafe",
                    "description":"Invalid",
                    "priority":1,
                    "ruleType":"DECISION",
                    "conditions":[{"field":"java","operator":"EQ","value":"code"}],
                    "underwritingResult":"APPROVE",
                    "premiumRate":0.01,
                    "premiumMultiplier":1
                  }]
                }
                """);

        assertThrows(AiRuleDraftValidationException.class, () -> validator.parseAndValidate(unsupportedField));
    }
}
