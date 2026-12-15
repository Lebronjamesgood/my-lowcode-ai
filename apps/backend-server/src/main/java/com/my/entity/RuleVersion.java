package com.my.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "rule_version")
public class RuleVersion {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "version_no")
    private Long versionNo;

    @Column(name = "excel_file_name", nullable = false, length = 255)
    private String excelFileName;

    @Column(name = "excel_content", nullable = false, columnDefinition = "bytea")
    private byte[] excelContent;

    @Column(name = "drl_content", nullable = false, columnDefinition = "text")
    private String drlContent;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private RuleVersionStatus status;

    @Column(name = "effective_at")
    private Instant effectiveAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected RuleVersion() {
    }

    public RuleVersion(String excelFileName, byte[] excelContent, String drlContent) {
        this.excelFileName = excelFileName;
        this.excelContent = excelContent.clone();
        this.drlContent = drlContent;
        this.status = RuleVersionStatus.DRAFT;
    }

    @PrePersist
    void setCreatedAt() {
        if (createdAt == null) {
            createdAt = Instant.now();
        }
    }

    public void activate(Instant effectiveAt) {
        this.status = RuleVersionStatus.ACTIVE;
        this.effectiveAt = effectiveAt;
    }

    public void deactivate() {
        this.status = RuleVersionStatus.DRAFT;
    }

    public Long getVersionNo() {
        return versionNo;
    }

    public String getExcelFileName() {
        return excelFileName;
    }

    public byte[] getExcelContent() {
        return excelContent.clone();
    }

    public String getDrlContent() {
        return drlContent;
    }

    public RuleVersionStatus getStatus() {
        return status;
    }

    public Instant getEffectiveAt() {
        return effectiveAt;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
