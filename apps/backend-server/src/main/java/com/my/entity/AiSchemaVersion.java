package com.my.entity;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;

@Entity
@Table(name = "ai_schema_version")
public class AiSchemaVersion {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "version_no")
    private Long versionNo;

    @Column(name = "title", nullable = false, length = 120)
    private String title;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "schema_json", nullable = false, columnDefinition = "jsonb")
    private JsonNode schemaJson;

    @Column(name = "model_name", nullable = false, length = 120)
    private String modelName;

    @Column(name = "prompt_version", nullable = false, length = 80)
    private String promptVersion;

    @Column(name = "contract_version", nullable = false, length = 40)
    private String contractVersion;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected AiSchemaVersion() {
    }

    public AiSchemaVersion(
            String title,
            JsonNode schemaJson,
            String modelName,
            String promptVersion,
            String contractVersion
    ) {
        this.title = title;
        this.schemaJson = schemaJson.deepCopy();
        this.modelName = modelName;
        this.promptVersion = promptVersion;
        this.contractVersion = contractVersion;
    }

    @PrePersist
    void setCreatedAt() {
        if (createdAt == null) {
            createdAt = Instant.now();
        }
    }

    public Long getVersionNo() {
        return versionNo;
    }

    public String getTitle() {
        return title;
    }

    public JsonNode getSchemaJson() {
        return schemaJson.deepCopy();
    }

    public String getModelName() {
        return modelName;
    }

    public String getPromptVersion() {
        return promptVersion;
    }

    public String getContractVersion() {
        return contractVersion;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
