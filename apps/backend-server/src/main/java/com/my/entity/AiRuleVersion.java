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
@Table(name = "ai_rule_version")
public class AiRuleVersion {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "version_no")
    private Long versionNo;

    @Column(name = "source_description", nullable = false, columnDefinition = "text")
    private String sourceDescription;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "definition_json", nullable = false, columnDefinition = "jsonb")
    private JsonNode definitionJson;

    @Column(name = "drl_content", nullable = false, columnDefinition = "text")
    private String drlContent;

    @Column(name = "model_name", nullable = false, length = 120)
    private String modelName;

    @Column(name = "prompt_version", nullable = false, length = 80)
    private String promptVersion;

    @Column(name = "contract_version", nullable = false, length = 40)
    private String contractVersion;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected AiRuleVersion() {
    }

    public AiRuleVersion(
            String sourceDescription,
            JsonNode definitionJson,
            String drlContent,
            String modelName,
            String promptVersion,
            String contractVersion
    ) {
        this.sourceDescription = sourceDescription;
        this.definitionJson = definitionJson.deepCopy();
        this.drlContent = drlContent;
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

    public String getSourceDescription() {
        return sourceDescription;
    }

    public JsonNode getDefinitionJson() {
        return definitionJson.deepCopy();
    }

    public String getDrlContent() {
        return drlContent;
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
