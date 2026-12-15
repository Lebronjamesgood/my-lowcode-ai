package com.my.service.schema;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.io.InputStream;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class AiSchemaDefinitionValidatorTest {
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final AiSchemaDefinitionValidator validator = new AiSchemaDefinitionValidator();

    @Test
    void acceptsSchemaUsingTheSharedComponentContract() throws Exception {
        var schema = objectMapper.readTree("""
                {
                  "schemaVersion": 1,
                  "nodes": [
                    {
                      "id": "applicant-name",
                      "type": "TextInput",
                      "props": {
                        "fieldName": "applicantName",
                        "label": "Applicant name",
                        "required": true,
                        "maxLength": 120
                      }
                    }
                  ]
                }
                """);

        assertDoesNotThrow(() -> validator.validate(schema));
    }

    @Test
    void acceptsTheSharedSchemaUsedByTheFrontendRendererTest() throws Exception {
        try (InputStream fixture = getClass().getResourceAsStream("/ai-schema-renderable-page.json")) {
            assertNotNull(fixture, "Shared frontend renderer fixture must be on the test classpath");
            assertDoesNotThrow(() -> validator.validate(objectMapper.readTree(fixture)));
        }
    }

    @Test
    void rejectsUnknownComponentsAndProps() throws Exception {
        var schema = objectMapper.readTree("""
                {
                  "schemaVersion": 1,
                  "nodes": [
                    {
                      "id": "unsupported",
                      "type": "UnsupportedInput",
                      "props": {
                        "fieldName": "unsupported",
                        "label": "Unsupported",
                        "arbitraryCode": "not allowed"
                      }
                    }
                  ]
                }
                """);

        var exception = assertThrows(AiSchemaValidationException.class, () -> validator.validate(schema));
        assertTrue(exception.getIssues().stream().anyMatch(issue -> issue.contains("type")));
    }

    @Test
    void rejectsUnsafeVisibilityExpressions() throws Exception {
        var schema = objectMapper.readTree("""
                {
                  "schemaVersion": 1,
                  "nodes": [
                    {
                      "id": "applicant-name",
                      "type": "TextInput",
                      "visibleWhen": "values.applicantName.toString() == \\"x\\"",
                      "props": {
                        "fieldName": "applicantName",
                        "label": "Applicant name"
                      }
                    }
                  ]
                }
                """);

        var exception = assertThrows(AiSchemaValidationException.class, () -> validator.validate(schema));
        assertTrue(exception.getIssues().stream().anyMatch(issue -> issue.contains("visibleWhen")));
    }

    @Test
    void rejectsInvalidCrossFieldConstraints() throws Exception {
        var schema = objectMapper.readTree("""
                {
                  "schemaVersion": 1,
                  "nodes": [
                    {
                      "id": "coverage",
                      "type": "NumberInput",
                      "props": {
                        "fieldName": "coverage",
                        "label": "Coverage",
                        "min": 100,
                        "max": 10
                      }
                    }
                  ]
                }
                """);

        var exception = assertThrows(AiSchemaValidationException.class, () -> validator.validate(schema));
        assertTrue(exception.getIssues().stream().anyMatch(issue -> issue.contains("min must not be greater than max")));
    }
}
