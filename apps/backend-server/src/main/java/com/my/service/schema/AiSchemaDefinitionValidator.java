package com.my.service.schema;

import com.fasterxml.jackson.databind.JsonNode;
import com.networknt.schema.JsonSchema;
import com.networknt.schema.JsonSchemaFactory;
import com.networknt.schema.SpecVersion;
import org.springframework.stereotype.Component;

import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Component
public class AiSchemaDefinitionValidator {
    private static final int MAX_ISSUES = 50;

    private final JsonSchema jsonSchema;
    private final SchemaExpressionSyntaxValidator expressionValidator = new SchemaExpressionSyntaxValidator();

    public AiSchemaDefinitionValidator() {
        try (InputStream schemaStream = getClass().getResourceAsStream(
                "/schema-contract/page-definition.schema.json"
        )) {
            if (schemaStream == null) {
                throw new IllegalStateException("Shared page-definition schema was not packaged");
            }
            jsonSchema = JsonSchemaFactory.getInstance(SpecVersion.VersionFlag.V202012)
                    .getSchema(schemaStream);
        } catch (Exception exception) {
            throw new IllegalStateException("Unable to load the shared page-definition schema", exception);
        }
    }

    public JsonNode validate(JsonNode schema) {
        List<String> issues = new ArrayList<>();
        jsonSchema.validate(schema).stream()
                .limit(MAX_ISSUES)
                .map(Object::toString)
                .forEach(issues::add);
        if (issues.isEmpty()) {
            validateSemantics(schema, issues);
        }
        if (!issues.isEmpty()) {
            throw new AiSchemaValidationException("Schema failed server-side validation", issues);
        }
        return schema;
    }

    private void validateSemantics(JsonNode schema, List<String> issues) {
        if (schema.has("sourceRuleVersion") || schema.has("ruleBindings")) {
            issues.add("AI schemas must not contain Excel sourceRuleVersion or ruleBindings");
        }

        JsonNode nodes = schema.path("nodes");
        Set<String> nodeIds = new HashSet<>();
        Set<String> sections = new HashSet<>();
        Set<String> stepSections = new HashSet<>();
        Map<String, JsonNode> fields = new HashMap<>();
        Map<String, String> fieldTypes = new HashMap<>();

        for (int index = 0; index < nodes.size(); index++) {
            JsonNode node = nodes.get(index);
            String id = node.path("id").asText();
            String path = "nodes[" + index + "]";
            if (!nodeIds.add(id)) {
                issues.add(path + ".id must be unique");
            }
            String type = node.path("type").asText();
            JsonNode props = node.path("props");
            if ("Section".equals(type)) {
                sections.add(id);
                if (props.path("step").asBoolean(false)) stepSections.add(id);
            } else {
                String fieldName = props.path("fieldName").asText(
                        "RiskSelect".equals(type) ? id : ""
                );
                if (!fieldName.isEmpty()) {
                    if (fields.putIfAbsent(fieldName, node) != null) {
                        issues.add(path + ".props.fieldName must be unique");
                    }
                    fieldTypes.put(fieldName, type);
                }
            }
        }

        if (!stepSections.isEmpty()) {
            if (stepSections.size() < 2) {
                issues.add("nodes must contain at least two step sections");
            }
            for (int index = 0; index < nodes.size(); index++) {
                JsonNode node = nodes.get(index);
                if (!"Section".equals(node.path("type").asText()) &&
                        !node.hasNonNull("sectionId")) {
                    issues.add("nodes[" + index + "].sectionId is required for a multi-step form");
                }
            }
        }

        for (int index = 0; index < nodes.size(); index++) {
            JsonNode node = nodes.get(index);
            String path = "nodes[" + index + "]";
            String type = node.path("type").asText();
            JsonNode props = node.path("props");
            if (node.hasNonNull("sectionId") && !sections.contains(node.path("sectionId").asText())) {
                issues.add(path + ".sectionId references an unknown section");
            }
            if ("Section".equals(type) && !stepSections.isEmpty() && !props.path("step").asBoolean(false)) {
                issues.add(path + ".props.step must be true when the form uses steps");
            }

            if ("SelectInput".equals(type) && props.hasNonNull("dependsOnFieldName")) {
                validateDependency(index, nodes, fields, fieldTypes, issues);
            }

            validatePropSemantics(props, type, path, issues);
            validateExpressions(node, path, issues);
        }

        for (int index = 0; index < nodes.size(); index++) {
            JsonNode node = nodes.get(index);
            String type = node.path("type").asText();
            JsonNode props = node.path("props");
            if ("SelectInput".equals(type) && props.hasNonNull("dependsOnFieldName")) {
                Set<String> chain = new HashSet<>();
                String current = props.path("fieldName").asText();
                while (current != null && !current.isEmpty()) {
                    if (!chain.add(current)) {
                        issues.add("nodes[" + index + "].props.dependsOnFieldName contains a cycle");
                        break;
                    }
                    JsonNode currentNode = fields.get(current);
                    current = currentNode != null && "SelectInput".equals(currentNode.path("type").asText())
                            ? currentNode.path("props").path("dependsOnFieldName").asText("")
                            : "";
                }
            }
        }

        if (schema.has("ruleBindings")) {
            validateRuleBindings(schema, fields, fieldTypes, issues);
        }
    }

    private void validateDependency(
            int index,
            JsonNode nodes,
            Map<String, JsonNode> fields,
            Map<String, String> fieldTypes,
            List<String> issues
    ) {
        JsonNode node = nodes.get(index);
        JsonNode props = node.path("props");
        String parentName = props.path("dependsOnFieldName").asText();
        JsonNode parent = fields.get(parentName);
        String parentType = fieldTypes.get(parentName);
        if (parent == null || !Set.of("SelectInput", "RadioGroup").contains(parentType)) {
            issues.add("nodes[" + index + "].props.dependsOnFieldName must reference a SelectInput or RadioGroup");
            return;
        }
        Set<String> parentValues = new HashSet<>();
        parent.path("props").path("options").forEach(option -> parentValues.add(option.path("value").asText()));
        Iterator<String> dependentValues = props.path("optionsByParentValue").fieldNames();
        while (dependentValues.hasNext()) {
            String value = dependentValues.next();
            if (!parentValues.contains(value)) {
                issues.add("nodes[" + index + "].props.optionsByParentValue has an unknown parent value " + value);
            }
        }
    }

    private void validateExpressions(JsonNode node, String path, List<String> issues) {
        Set<String> references = new HashSet<>();
        if (node.hasNonNull("visibleWhen")) {
            validateExpression(node.path("visibleWhen").asText(), path + ".visibleWhen", references, issues);
        }
        JsonNode rules = node.path("validationRules");
        for (int index = 0; index < rules.size(); index++) {
            validateExpression(
                    rules.get(index).path("expression").asText(),
                    path + ".validationRules[" + index + "].expression",
                    references,
                    issues
            );
        }
    }

    private void validatePropSemantics(JsonNode props, String type, String path, List<String> issues) {
        if (props.has("min") && props.has("max") &&
                props.path("min").isNumber() && props.path("max").isNumber() &&
                props.path("min").decimalValue().compareTo(props.path("max").decimalValue()) > 0) {
            issues.add(path + ".props.min must not be greater than max");
        }
        if (props.has("minDate") && props.has("maxDate") &&
                props.path("minDate").isTextual() && props.path("maxDate").isTextual() &&
                props.path("minDate").asText().compareTo(props.path("maxDate").asText()) > 0) {
            issues.add(path + ".props.minDate must not be after maxDate");
        }
        if ("SelectInput".equals(type) &&
                props.has("dependsOnFieldName") != props.has("optionsByParentValue")) {
            issues.add(path + ".props dependent options and dependsOnFieldName must be configured together");
        }
        JsonNode dependentOptions = props.path("optionsByParentValue");
        if (dependentOptions.isObject()) {
            Iterator<String> parentValues = dependentOptions.fieldNames();
            while (parentValues.hasNext()) {
                String parentValue = parentValues.next();
                validateUniqueOptions(
                        dependentOptions.path(parentValue),
                        path + ".props.optionsByParentValue." + parentValue,
                        issues
                );
            }
        }
        validateUniqueOptions(props.path("options"), path + ".props.options", issues);
        validateUniqueOptions(props.path("countryOptions"), path + ".props.countryOptions", issues);
        JsonNode repeatableFields = props.path("fields");
        if (repeatableFields.isArray()) {
            Set<String> keys = new HashSet<>();
            for (int index = 0; index < repeatableFields.size(); index++) {
                JsonNode field = repeatableFields.get(index);
                String key = field.path("key").asText();
                if (!keys.add(key)) {
                    issues.add(path + ".props.fields[" + index + "].key must be unique");
                }
                validateUniqueOptions(
                        field.path("options"),
                        path + ".props.fields[" + index + "].options",
                        issues
                );
                if (field.has("min") && field.has("max") &&
                        field.path("min").isNumber() && field.path("max").isNumber() &&
                        field.path("min").decimalValue().compareTo(field.path("max").decimalValue()) > 0) {
                    issues.add(path + ".props.fields[" + index + "].min must not be greater than max");
                }
                if (field.has("minDate") && field.has("maxDate") &&
                        field.path("minDate").asText().compareTo(field.path("maxDate").asText()) > 0) {
                    issues.add(path + ".props.fields[" + index + "].minDate must not be after maxDate");
                }
            }
        }
        if (props.has("minItems") && props.has("maxItems") &&
                props.path("minItems").isIntegralNumber() && props.path("maxItems").isIntegralNumber() &&
                props.path("minItems").intValue() > props.path("maxItems").intValue()) {
            issues.add(path + ".props.minItems must not be greater than maxItems");
        }
    }

    private void validateUniqueOptions(JsonNode options, String path, List<String> issues) {
        if (!options.isArray()) return;
        Set<String> values = new HashSet<>();
        for (int index = 0; index < options.size(); index++) {
            String value = options.get(index).path("value").asText();
            if (!values.add(value)) {
                issues.add(path + "[" + index + "].value must be unique");
            }
        }
    }

    private void validateExpression(
            String expression,
            String path,
            Set<String> references,
            List<String> issues
    ) {
        try {
            references.addAll(expressionValidator.referencedFields(expression));
        } catch (IllegalArgumentException exception) {
            issues.add(path + " " + exception.getMessage());
        }
    }

    private void validateRuleBindings(
            JsonNode schema,
            Map<String, JsonNode> fields,
            Map<String, String> fieldTypes,
            List<String> issues
    ) {
        JsonNode bindings = schema.path("ruleBindings");
        if (!schema.hasNonNull("sourceRuleVersion")) {
            issues.add("sourceRuleVersion is required when ruleBindings are present");
        }
        for (String name : List.of("ageFieldName", "coverageAmountFieldName")) {
            String field = bindings.path(name).asText();
            String type = fieldTypes.get(field);
            JsonNode node = fields.get(field);
            JsonNode props = node == null ? null : node.path("props");
            boolean numeric = "NumberInput".equals(type) || "CurrencyInput".equals(type) ||
                    ("InsuranceInput".equals(type) && props != null &&
                            "number".equals(props.path("inputType").asText()));
            if (!numeric) {
                issues.add("ruleBindings." + name + " must reference a numeric field");
            }
        }
        JsonNode ageBands = bindings.path("ageBands");
        for (int index = 0; index < ageBands.size(); index++) {
            JsonNode band = ageBands.get(index);
            if (band.path("minAge").asInt() > band.path("maxAge").asInt()) {
                issues.add("ruleBindings.ageBands[" + index + "].minAge must not exceed maxAge");
            }
        }
    }
}
