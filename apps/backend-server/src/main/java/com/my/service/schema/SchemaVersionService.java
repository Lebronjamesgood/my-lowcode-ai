package com.my.service.schema;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.my.entity.RuleVersion;
import com.my.entity.RuleVersionStatus;
import com.my.entity.SchemaVersion;
import com.my.repository.SchemaVersionRepository;
import com.my.service.rule.RuleBand;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

@Service
public class SchemaVersionService {
    private final SchemaVersionRepository schemaVersionRepository;
    private final ObjectMapper objectMapper;

    public SchemaVersionService(
            SchemaVersionRepository schemaVersionRepository,
            ObjectMapper objectMapper
    ) {
        this.schemaVersionRepository = schemaVersionRepository;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public SchemaVersion createMvpSchema(
            RuleVersion ruleVersion,
            List<RuleBand> ruleBands,
            List<JsonNode> formNodes
    ) {
        // TODO: V2 replace this starter schema with the approved AiSchemaGenerator output.
        if (ruleBands.isEmpty()) {
            throw new IllegalArgumentException("At least one rule band is required to generate a form schema");
        }

        int minAge = ruleBands.stream().mapToInt(RuleBand::minAge).min().orElseThrow();
        int maxAge = ruleBands.stream().mapToInt(RuleBand::maxAge).max().orElseThrow();
        ObjectNode schema = objectMapper.createObjectNode();
        schema.put("schemaVersion", 1);
        schema.put("sourceRuleVersion", ruleVersion.getVersionNo());

        ArrayNode nodes = schema.putArray("nodes");
        if (formNodes.isEmpty()) {
            nodes.add(inputNode("age", "age", "Age", true, minAge, maxAge));
            nodes.add(inputNode("coverage-amount", "coverageAmount", "Coverage amount", true, 0.01, 1_000_000_000));
        } else {
            formNodes.forEach(node -> nodes.add(node.deepCopy()));
        }
        requireNumericField(nodes, "age");
        requireNumericField(nodes, "coverageAmount");

        ObjectNode ruleBindings = schema.putObject("ruleBindings");
        ruleBindings.put("ageFieldName", "age");
        ruleBindings.put("coverageAmountFieldName", "coverageAmount");
        ArrayNode ageBands = ruleBindings.putArray("ageBands");
        Set<String> outcomes = new LinkedHashSet<>();
        for (RuleBand band : ruleBands) {
            ObjectNode bandNode = objectMapper.createObjectNode();
            bandNode.put("minAge", band.minAge());
            bandNode.put("maxAge", band.maxAge());
            bandNode.put("premiumRate", band.premiumRate());
            bandNode.put("underwritingResult", band.underwritingResult());
            ageBands.add(bandNode);
            outcomes.add(band.underwritingResult());
        }
        ArrayNode underwritingOutcomes = ruleBindings.putArray("underwritingOutcomes");
        outcomes.forEach(underwritingOutcomes::add);

        return schemaVersionRepository.save(new SchemaVersion(ruleVersion, schema));
    }

    @Transactional(readOnly = true)
    public CurrentSchema getCurrentSchema() {
        SchemaVersion schemaVersion = schemaVersionRepository
                .findFirstByRuleVersion_StatusOrderBySchemaVersionNoDesc(RuleVersionStatus.ACTIVE)
                .orElseThrow(SchemaNotFoundException::new);

        return new CurrentSchema(
                schemaVersion.getSchemaVersionNo(),
                schemaVersion.getRuleVersion().getVersionNo(),
                schemaVersion.getSchemaJson()
        );
    }

    private ObjectNode inputNode(
            String id,
            String fieldName,
            String label,
            boolean required,
            double min,
            double max
    ) {
        ObjectNode node = objectMapper.createObjectNode();
        node.put("id", id);
        node.put("type", "InsuranceInput");
        ObjectNode props = node.putObject("props");
        props.put("fieldName", fieldName);
        props.put("label", label);
        props.put("required", required);
        props.put("inputType", "number");
        props.put("min", min);
        props.put("max", max);
        return node;
    }

    private void requireNumericField(ArrayNode nodes, String fieldName) {
        for (JsonNode node : nodes) {
            JsonNode props = node.path("props");
            if (!fieldName.equals(props.path("fieldName").asText())) {
                continue;
            }
            String type = node.path("type").asText();
            if ("NumberInput".equals(type) || "CurrencyInput".equals(type) ||
                    ("InsuranceInput".equals(type) && "number".equals(props.path("inputType").asText()))) {
                return;
            }
        }
        throw new IllegalArgumentException(
                "The FormSchema sheet must define a numeric field named " + fieldName
        );
    }

    public record CurrentSchema(long schemaVersion, long ruleVersion, JsonNode schema) {
    }
}
