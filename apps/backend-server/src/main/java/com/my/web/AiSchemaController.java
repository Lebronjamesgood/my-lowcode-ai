package com.my.web;

import com.my.service.schema.AiSchemaChatService;
import com.my.service.schema.AiSchemaValidationException;
import com.my.service.schema.AiSchemaVersionService;
import com.my.service.rule.AiProviderUnavailableException;
import com.my.service.rule.AiRuleDraftValidationException;
import com.my.web.dto.AiSchemaChatRequest;
import com.my.web.dto.SaveAiSchemaVersionRequest;
import jakarta.validation.Valid;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.util.Map;
import java.util.concurrent.CompletableFuture;

@RestController
@RequestMapping("/api/schema/ai")
public class AiSchemaController {
    private static final Logger LOGGER = LoggerFactory.getLogger(AiSchemaController.class);

    private final AiSchemaChatService chatService;
    private final AiSchemaVersionService versionService;

    public AiSchemaController(AiSchemaChatService chatService, AiSchemaVersionService versionService) {
        this.chatService = chatService;
        this.versionService = versionService;
    }

    @PostMapping(value = "/chat", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter chat(@Valid @RequestBody AiSchemaChatRequest request) {
        SseEmitter emitter = new SseEmitter(120_000L);
        CompletableFuture.runAsync(() -> {
            try {
                send(emitter, "status", Map.of("stage", "checking", "message", "正在检查组件目录和当前草稿…"));
                send(emitter, "status", Map.of("stage", "thinking", "message", "正在分析需求并生成受限修改…"));
                AiSchemaChatService.ChatResult result = chatService.chat(request, chunk -> {
                    try {
                        send(emitter, "token", Map.of("text", chunk));
                    } catch (IOException exception) {
                        throw new StreamDisconnectedException();
                    }
                });
                send(emitter, "result", result);
                emitter.complete();
            } catch (StreamDisconnectedException exception) {
                emitter.complete();
            } catch (Exception exception) {
                try {
                    if (exception instanceof AiSchemaValidationException validationException) {
                        send(emitter, "error", Map.of(
                                "message", validationException.getMessage(),
                                "details", validationException.getIssues()
                        ));
                    } else if (exception instanceof AiProviderUnavailableException unavailable) {
                        send(emitter, "error", Map.of(
                                "message", unavailable.getMessage(),
                                "details", java.util.List.of()
                        ));
                    } else if (exception instanceof AiRuleDraftValidationException validationException) {
                        send(emitter, "error", Map.of(
                                "message", validationException.getMessage(),
                                "details", validationException.getIssues()
                        ));
                    } else {
                        LOGGER.warn("AI Schema chat failed: {}", exception.getClass().getSimpleName());
                        send(emitter, "error", Map.of(
                                "message", "AI Schema generation failed. Check provider configuration and try again.",
                                "details", java.util.List.of()
                        ));
                    }
                    emitter.complete();
                } catch (IOException sendException) {
                    LOGGER.debug("AI Schema stream client disconnected", sendException);
                    emitter.completeWithError(sendException);
                }
            }
        });
        return emitter;
    }

    @PostMapping("/versions")
    public ResponseEntity<AiSchemaVersionService.VersionSummary> createVersion(
            @Valid @RequestBody SaveAiSchemaVersionRequest request
    ) {
        return ResponseEntity.status(201).body(versionService.createVersion(
                request.title(),
                request.schema(),
                request.approved(),
                request.businessOnlyConfirmed()
        ));
    }

    @GetMapping("/versions")
    public ResponseEntity<?> versions() {
        return ResponseEntity.ok(versionService.listVersions());
    }

    @GetMapping("/versions/{versionNo}")
    public ResponseEntity<AiSchemaVersionService.VersionDetail> version(@PathVariable long versionNo) {
        return ResponseEntity.ok(versionService.getVersion(versionNo));
    }

    private void send(SseEmitter emitter, String eventName, Object data) throws IOException {
        emitter.send(SseEmitter.event().name(eventName).data(data));
    }

    private static final class StreamDisconnectedException extends RuntimeException {
    }
}
