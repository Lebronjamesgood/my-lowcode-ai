package com.my.service.rule;

import com.my.domain.QuoteRequest;
import com.my.entity.RuleVersion;
import com.my.entity.RuleVersionStatus;
import com.my.repository.RuleVersionRepository;
import com.my.service.schema.SchemaVersionService;
import org.kie.api.KieBase;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Locale;

@Service
public class RuleVersionService {
    private static final Logger LOGGER = LoggerFactory.getLogger(RuleVersionService.class);

    private final RuleVersionRepository ruleVersionRepository;
    private final RuleEngineService ruleEngineService;
    private final SchemaVersionService schemaVersionService;

    public RuleVersionService(
            RuleVersionRepository ruleVersionRepository,
            RuleEngineService ruleEngineService,
            SchemaVersionService schemaVersionService
    ) {
        this.ruleVersionRepository = ruleVersionRepository;
        this.ruleEngineService = ruleEngineService;
        this.schemaVersionService = schemaVersionService;
    }

    @Transactional
    public UploadResult uploadExcel(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new RuleUploadException("Excel file is required");
        }

        String fileName = normalizeFileName(file.getOriginalFilename());
        if (!fileName.toLowerCase(Locale.ROOT).endsWith(".xlsx")) {
            throw new RuleUploadException("Only .xlsx files are supported");
        }

        byte[] excelContent;
        try {
            excelContent = file.getBytes();
        } catch (IOException exception) {
            throw new RuleUploadException("Unable to read uploaded Excel file", exception);
        }

        RuleEngineService.PreparedRules prepared = ruleEngineService.prepareExcel(excelContent);
        List<RuleVersion> activeVersions = ruleVersionRepository.findAllByStatus(RuleVersionStatus.ACTIVE);
        activeVersions.forEach(RuleVersion::deactivate);

        RuleVersion newVersion = ruleVersionRepository.saveAndFlush(
                new RuleVersion(fileName, excelContent, prepared.drlContent())
        );
        newVersion.activate(Instant.now());
        newVersion = ruleVersionRepository.save(newVersion);

        schemaVersionService.createMvpSchema(newVersion, prepared.ruleBands(), prepared.formNodes());

        long versionNo = newVersion.getVersionNo();
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                ruleEngineService.activate(versionNo, prepared);
                LOGGER.info("Stored and activated rule version {} from workbook {}", versionNo, fileName);
            }
        });

        return new UploadResult(versionNo, newVersion.getStatus().name(), prepared.ruleCount());
    }

    @Transactional(readOnly = true)
    public List<RuleVersionSummary> listVersions() {
        return ruleVersionRepository.findAllByOrderByVersionNoDesc().stream()
                .map(version -> new RuleVersionSummary(
                        version.getVersionNo(),
                        version.getExcelFileName(),
                        version.getStatus().name(),
                        version.getCreatedAt()
                ))
                .toList();
    }

    @Transactional(readOnly = true)
    public RuleEngineService.DryRunResult dryRun(long versionNo, QuoteRequest quote) {
        RuleVersion version = ruleVersionRepository.findById(versionNo)
                .orElseThrow(() -> new RuleUploadException("Excel rule version was not found"));
        return ruleEngineService.dryRun(
                versionNo,
                ruleEngineService.compileDrl(version.getDrlContent()),
                quote
        );
    }

    @Transactional(readOnly = true)
    public RuleEngineService.DryRunResult dryRun(
            long versionNo,
            int age,
            BigDecimal coverageAmount,
            String productType,
            boolean smoker,
            String occupationRisk
    ) {
        QuoteRequest quote = new QuoteRequest(age, coverageAmount);
        quote.setProductType(productType);
        quote.setSmoker(smoker);
        quote.setOccupationRisk(occupationRisk);
        return dryRun(versionNo, quote);
    }

    @EventListener(ApplicationReadyEvent.class)
    @Transactional(readOnly = true)
    public void restoreActiveRules() {
        ruleVersionRepository.findFirstByStatusOrderByVersionNoDesc(RuleVersionStatus.ACTIVE)
                .ifPresent(this::restore);
    }

    private void restore(RuleVersion activeVersion) {
        KieBase kieBase = ruleEngineService.compileDrl(activeVersion.getDrlContent());
        ruleEngineService.activate(activeVersion.getVersionNo(), kieBase);
    }

    private String normalizeFileName(String originalFileName) {
        if (originalFileName == null || originalFileName.isBlank()) {
            throw new RuleUploadException("Uploaded file must have a name");
        }
        String normalized = originalFileName.replace('\\', '/');
        String fileName = normalized.substring(normalized.lastIndexOf('/') + 1);
        if (fileName.length() > 255) {
            throw new RuleUploadException("Uploaded file name must not exceed 255 characters");
        }
        return fileName;
    }

    public record UploadResult(long ruleVersion, String status, int ruleCount) {
    }

    public record RuleVersionSummary(long ruleVersion, String sourceName, String status, Instant createdAt) {
    }
}
