package com.my.entity;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;

@Entity
@Table(name = "schema_version")
public class SchemaVersion {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "schema_version_no")
    private Long schemaVersionNo;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "rule_version_no", nullable = false)
    private RuleVersion ruleVersion;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "schema_json", nullable = false, columnDefinition = "jsonb")
    private JsonNode schemaJson;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected SchemaVersion() {
    }

    public SchemaVersion(RuleVersion ruleVersion, JsonNode schemaJson) {
        this.ruleVersion = ruleVersion;
        this.schemaJson = schemaJson.deepCopy();
    }

    @PrePersist
    void setCreatedAt() {
        if (createdAt == null) {
            createdAt = Instant.now();
        }
    }

    public Long getSchemaVersionNo() {
        return schemaVersionNo;
    }

    public RuleVersion getRuleVersion() {
        return ruleVersion;
    }

    public JsonNode getSchemaJson() {
        return schemaJson.deepCopy();
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
