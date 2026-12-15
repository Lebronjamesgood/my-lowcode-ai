package com.my.service.schema;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.my.service.rule.AiRuleDraftValidationException;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class AiSchemaChatServiceTest {
    private final AiSchemaChatService service = new AiSchemaChatService(
            new ObjectMapper(),
            new AiSchemaDefinitionValidator(),
            "",
            "",
            "",
            30
    );

    @Test
    void parsesPlainTurnJson() throws Exception {
        var turn = service.parseTurnData("""
                {"title":"Application form","clarificationQuestions":[],"operations":[]}
                """);

        assertEquals("Application form", turn.path("title").asText());
    }

    @Test
    void parsesTurnJsonWrappedInJsonCodeFence() throws Exception {
        var turn = service.parseTurnData("""
                ```json
                {"title":"Application form","clarificationQuestions":[],"operations":[]}
                ```
                """);

        assertEquals("Application form", turn.path("title").asText());
    }

    @Test
    void parsesTurnJsonSurroundedByProviderCommentary() throws Exception {
        var turn = service.parseTurnData("""
                Here is the requested turn:
                {"title":"Application {form}","clarificationQuestions":[],"operations":[]}
                Let me know if you want to make further changes.
                """);

        assertEquals("Application {form}", turn.path("title").asText());
    }

    @Test
    void rejectsMultipleTurnJsonObjects() {
        var exception = assertThrows(
                AiRuleDraftValidationException.class,
                () -> service.parseTurnData("""
                        {"title":"First","clarificationQuestions":[],"operations":[]}
                        {"title":"Second","clarificationQuestions":[],"operations":[]}
                        """)
        );

        assertTrue(exception.getIssues().get(0).contains("exactly one JSON object"));
    }

    @Test
    void rejectsTurnObjectWrappedInJsonArray() {
        assertThrows(
                AiRuleDraftValidationException.class,
                () -> service.parseTurnData("""
                        [{"title":"Application form","clarificationQuestions":[],"operations":[]}]
                        """)
        );
    }
}
