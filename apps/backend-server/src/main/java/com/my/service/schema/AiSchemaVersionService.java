package com.my.service.schema;

import com.fasterxml.jackson.databind.JsonNode;
import com.my.entity.AiSchemaVersion;
import com.my.repository.AiSchemaVersionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;

@Service
public class AiSchemaVersionService {
    private final AiSchemaDefinitionValidator schemaValidator;
    private final AiSchemaChatService chatService;
    private final AiSchemaVersionRepository repository;

    public AiSchemaVersionService(
            AiSchemaDefinitionValidator schemaValidator,
            AiSchemaChatService chatService,
            AiSchemaVersionRepository repository
    ) {
        this.schemaValidator = schemaValidator;
        this.chatService = chatService;
        this.repository = repository;
    }

    @Transactional
    public VersionSummary createVersion(
            String title,
            JsonNode schema,
            boolean approved,
            boolean businessOnlyConfirmed
    ) {
        if (!approved || !businessOnlyConfirmed) {
            throw new AiSchemaValidationException(
                    "Explicit approval and business-only confirmation are required",
                    List.of("approved and businessOnlyConfirmed must both be true")
            );
        }
        JsonNode validated = schemaValidator.validate(schema);
        boolean hasInput = false;
        for (JsonNode node : validated.path("nodes")) {
            if (!"Section".equals(node.path("type").asText())) {
                hasInput = true;
                break;
            }
        }
        if (!hasInput) {
            throw new AiSchemaValidationException(
                    "The Schema draft is empty",
                    List.of("Add at least one form field before saving")
            );
        }
        AiSchemaVersion saved = repository.save(new AiSchemaVersion(
                title.trim(),
                validated,
                chatService.modelName(),
                chatService.promptVersion(),
                chatService.contractVersion()
        ));
        return toSummary(saved);
    }

    @Transactional(readOnly = true)
    public List<VersionSummary> listVersions() {
        return repository.findAllByOrderByCreatedAtDescVersionNoDesc().stream()
                .map(this::toSummary)
                .toList();
    }

    @Transactional(readOnly = true)
    public VersionDetail getVersion(long versionNo) {
        AiSchemaVersion version = repository.findById(versionNo)
                .orElseThrow(() -> new AiSchemaValidationException(
                        "AI Schema version was not found",
                        List.of("Select an existing AI Schema version")
                ));
        return new VersionDetail(toSummary(version), version.getSchemaJson());
    }

    private VersionSummary toSummary(AiSchemaVersion version) {
        return new VersionSummary(
                version.getVersionNo(),
                version.getTitle(),
                version.getModelName(),
                version.getPromptVersion(),
                version.getContractVersion(),
                version.getCreatedAt()
        );
    }

    public record VersionSummary(
            long versionNo,
            String title,
            String modelName,
            String promptVersion,
            String contractVersion,
            Instant createdAt
    ) {
    }

    public record VersionDetail(VersionSummary version, JsonNode schema) {
    }
}
