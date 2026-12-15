package com.my.service.rule;

import com.fasterxml.jackson.databind.JsonNode;
import com.my.domain.QuoteRequest;
import com.my.entity.AiRuleVersion;
import com.my.repository.AiRuleVersionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

@Service
public class AiRuleVersionService {
    private final AiRuleDraftGenerator draftGenerator;
    private final AiRuleDraftValidator draftValidator;
    private final AiRuleDrlCompiler drlCompiler;
    private final RuleEngineService ruleEngineService;
    private final AiRuleVersionRepository aiRuleVersionRepository;

    public AiRuleVersionService(
            AiRuleDraftGenerator draftGenerator,
            AiRuleDraftValidator draftValidator,
            AiRuleDrlCompiler drlCompiler,
            RuleEngineService ruleEngineService,
            AiRuleVersionRepository aiRuleVersionRepository
    ) {
        this.draftGenerator = draftGenerator;
        this.draftValidator = draftValidator;
        this.drlCompiler = drlCompiler;
        this.ruleEngineService = ruleEngineService;
        this.aiRuleVersionRepository = aiRuleVersionRepository;
    }

    public GeneratedDraft generateDraft(String businessDescription) {
        if (businessDescription == null || businessDescription.isBlank() || businessDescription.length() > 4_000) {
            throw new AiRuleDraftValidationException(
                    "Business description is invalid",
                    List.of("businessDescription must contain 1 to 4000 characters")
            );
        }

        AiRuleDraft draft = draftGenerator.generate(businessDescription.trim());
        return new GeneratedDraft(draft, draftGenerator.modelName());
    }

    @Transactional
    public CreatedRuleVersion createVersion(String businessDescription, JsonNode draftJson) {
        if (businessDescription == null || businessDescription.isBlank() || businessDescription.length() > 4_000) {
            throw new AiRuleDraftValidationException(
                    "Business description is invalid",
                    List.of("businessDescription must contain 1 to 4000 characters")
            );
        }
        AiRuleDraft draft = draftValidator.parseAndValidate(draftJson);
        if (!draft.clarificationQuestions().isEmpty()) {
            throw new AiRuleDraftValidationException(
                    "The rule draft needs clarification before it can be saved",
                    draft.clarificationQuestions()
            );
        }

        String drl = drlCompiler.compile(draft);
        ruleEngineService.compileDrl(drl);
        JsonNode normalizedDraft = draftValidator.toJson(draft);
        AiRuleVersion version = aiRuleVersionRepository.save(new AiRuleVersion(
                businessDescription.trim(),
                normalizedDraft,
                drl,
                draftGenerator.modelName(),
                draftGenerator.promptVersion(),
                "ai-rules-v1"
        ));
        return new CreatedRuleVersion(
                version.getVersionNo(),
                version.getModelName(),
                version.getPromptVersion(),
                version.getContractVersion(),
                draft.title(),
                draft.rules().size(),
                version.getCreatedAt()
        );
    }

    @Transactional(readOnly = true)
    public List<RuleVersionSummary> listVersions() {
        return aiRuleVersionRepository.findAllByOrderByVersionNoDesc().stream()
                .map(version -> new RuleVersionSummary(
                        version.getVersionNo(),
                        version.getModelName(),
                        version.getPromptVersion(),
                        version.getContractVersion(),
                        version.getDefinitionJson().path("title").asText(),
                        version.getDefinitionJson().path("rules").size(),
                        version.getCreatedAt()
                ))
                .toList();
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
        AiRuleVersion version = aiRuleVersionRepository.findById(versionNo)
                .orElseThrow(() -> new AiRuleDraftValidationException(
                        "AI rule version was not found",
                        List.of("Select an existing AI rule version")
                ));
        QuoteRequest quote = new QuoteRequest(age, coverageAmount);
        quote.setProductType(productType);
        quote.setSmoker(smoker);
        quote.setOccupationRisk(occupationRisk);
        return ruleEngineService.dryRun(
                versionNo,
                ruleEngineService.compileDrl(version.getDrlContent()),
                quote
        );
    }

    public record GeneratedDraft(AiRuleDraft draft, String modelName) {
    }

    public record CreatedRuleVersion(
            long ruleVersion,
            String modelName,
            String promptVersion,
            String contractVersion,
            String title,
            int ruleCount,
            Instant createdAt
    ) {
    }

    public record RuleVersionSummary(
            long ruleVersion,
            String modelName,
            String promptVersion,
            String contractVersion,
            String title,
            int ruleCount,
            Instant createdAt
    ) {
    }
}
