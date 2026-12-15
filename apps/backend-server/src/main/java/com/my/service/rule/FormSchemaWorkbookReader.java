package com.my.service.rule;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.apache.poi.EncryptedDocumentException;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.ss.usermodel.WorkbookFactory;
import org.springframework.stereotype.Component;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

@Component
public class FormSchemaWorkbookReader {
    private static final List<String> FORM_HEADERS = List.of("node_id", "type", "props_json");
    private static final List<String> OPTION_HEADERS =
            List.of("field_name", "parent_value", "option_label", "option_value");
    private static final List<String> VALIDATION_HEADERS =
            List.of("field_name", "expression", "message");
    private static final Set<String> COMPONENT_TYPES = Set.of(
            "InsuranceInput", "TextInput", "NumberInput", "CurrencyInput", "DateInput",
            "SelectInput", "RadioGroup", "Checkbox", "ConsentCheckbox", "Section",
            "AddressGroup", "RepeatableGroup", "RiskSelect"
    );

    private final ObjectMapper objectMapper;

    public FormSchemaWorkbookReader(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public List<JsonNode> read(byte[] content) {
        Workbook workbook;
        try {
            workbook = WorkbookFactory.create(new ByteArrayInputStream(content));
        } catch (IOException | EncryptedDocumentException | IllegalArgumentException exception) {
            throw new RuleUploadException("Unable to read form configuration from the Excel workbook", exception);
        }

        try (workbook) {
            Sheet formSheet = workbook.getSheet("FormSchema");
            if (formSheet == null) {
                return List.of();
            }

            Map<String, Integer> formHeaders = readHeaders(formSheet, FORM_HEADERS);
            Map<String, List<FormOption>> options = readOptions(workbook.getSheet("Options"));
            Map<String, List<ValidationRule>> validations =
                    readValidations(workbook.getSheet("ValidationRules"));

            List<JsonNode> nodes = new ArrayList<>();
            Set<String> nodeIds = new HashSet<>();
            Set<String> fieldNames = new HashSet<>();
            for (int rowIndex = 1; rowIndex <= formSheet.getLastRowNum(); rowIndex++) {
                Row row = formSheet.getRow(rowIndex);
                if (isBlankRow(row)) {
                    continue;
                }
                if (nodes.size() >= 100) {
                    throw new RuleUploadException("FormSchema may contain at most 100 component rows");
                }

                int excelRow = rowIndex + 1;
                String nodeId = readText(row, formHeaders.get("node_id"), "node_id", excelRow, true);
                String type = readText(row, formHeaders.get("type"), "type", excelRow, true);
                String propsJson = readText(row, formHeaders.get("props_json"), "props_json", excelRow, true);
                if (!nodeId.matches("[A-Za-z][A-Za-z0-9_-]{0,79}")) {
                    throw new RuleUploadException("Invalid node_id on FormSchema row " + excelRow);
                }
                if (!COMPONENT_TYPES.contains(type)) {
                    throw new RuleUploadException("Unsupported component type on FormSchema row " + excelRow);
                }
                if (!nodeIds.add(nodeId)) {
                    throw new RuleUploadException("Duplicate node_id on FormSchema row " + excelRow + ": " + nodeId);
                }

                ObjectNode props = parseProps(propsJson, excelRow);
                String fieldName = readText(row, formHeaders.get("field_name"), "field_name", excelRow, false);
                if (fieldName.isBlank() && props.hasNonNull("fieldName")) {
                    fieldName = props.path("fieldName").asText();
                }
                if ("RiskSelect".equals(type) && fieldName.isBlank()) {
                    fieldName = nodeId;
                }
                if (!"Section".equals(type)) {
                    if (!fieldName.matches("[A-Za-z][A-Za-z0-9_]*")) {
                        throw new RuleUploadException("Invalid field_name on FormSchema row " + excelRow);
                    }
                    if (!"RiskSelect".equals(type)) {
                        props.put("fieldName", fieldName);
                    }
                    if (!fieldNames.add(fieldName)) {
                        throw new RuleUploadException("Duplicate field_name on FormSchema row " + excelRow);
                    }
                }

                String dependency = readText(
                        row, formHeaders.get("depends_on_field_name"), "depends_on_field_name", excelRow, false
                );
                if (!dependency.isBlank()) {
                    if (!"SelectInput".equals(type)) {
                        throw new RuleUploadException(
                                "depends_on_field_name is supported only for SelectInput on FormSchema row " + excelRow
                        );
                    }
                    props.put("dependsOnFieldName", dependency);
                }
                applyOptions(props, type, fieldName, dependency, options.getOrDefault(fieldName, List.of()), excelRow);
                validateProps(type, props, excelRow);

                ObjectNode node = objectMapper.createObjectNode();
                node.put("id", nodeId);
                node.put("type", type);
                node.set("props", props);

                String sectionId = readText(row, formHeaders.get("section_id"), "section_id", excelRow, false);
                if (!sectionId.isBlank()) {
                    node.put("sectionId", sectionId);
                }
                String visibleWhen = readText(row, formHeaders.get("visible_when"), "visible_when", excelRow, false);
                if (!visibleWhen.isBlank()) {
                    node.put("visibleWhen", visibleWhen);
                }
                attachValidations(node, fieldName, validations);
                nodes.add(node);
            }

            validateSchemaReferences(nodes, options, validations);
            return nodes.stream().map(node -> (JsonNode) node.deepCopy()).toList();
        } catch (IOException exception) {
            throw new RuleUploadException("Unable to close the form configuration workbook", exception);
        }
    }

    private Map<String, Integer> readHeaders(Sheet sheet, List<String> requiredHeaders) {
        Row headerRow = sheet.getRow(0);
        if (headerRow == null) {
            throw new RuleUploadException(sheet.getSheetName() + " is missing its header row");
        }

        Map<String, Integer> headers = new HashMap<>();
        for (Cell cell : headerRow) {
            if (cell.getCellType() == CellType.FORMULA) {
                throw new RuleUploadException("Formula cells are not allowed in " + sheet.getSheetName());
            }
            if (cell.getCellType() != CellType.STRING) {
                throw new RuleUploadException("Headers in " + sheet.getSheetName() + " must contain text");
            }
            String header = cell.getStringCellValue().trim().toLowerCase(Locale.ROOT);
            if (!header.isEmpty() && headers.putIfAbsent(header, cell.getColumnIndex()) != null) {
                throw new RuleUploadException("Duplicate column in " + sheet.getSheetName() + ": " + header);
            }
        }

        List<String> missing = requiredHeaders.stream().filter(header -> !headers.containsKey(header)).toList();
        if (!missing.isEmpty()) {
            throw new RuleUploadException(
                    sheet.getSheetName() + " must contain columns: " + String.join(", ", requiredHeaders)
            );
        }
        return headers;
    }

    private Map<String, List<FormOption>> readOptions(Sheet sheet) {
        if (sheet == null) {
            return Map.of();
        }

        Map<String, Integer> headers = readHeaders(sheet, OPTION_HEADERS);
        Map<String, List<FormOption>> result = new LinkedHashMap<>();
        Set<String> uniqueOptions = new HashSet<>();
        for (int rowIndex = 1; rowIndex <= sheet.getLastRowNum(); rowIndex++) {
            Row row = sheet.getRow(rowIndex);
            if (isBlankRow(row)) {
                continue;
            }

            int excelRow = rowIndex + 1;
            String fieldName = readText(row, headers.get("field_name"), "field_name", excelRow, true);
            String parentValue = readText(row, headers.get("parent_value"), "parent_value", excelRow, false);
            String label = readText(row, headers.get("option_label"), "option_label", excelRow, true);
            String value = readText(row, headers.get("option_value"), "option_value", excelRow, true);
            if (!fieldName.matches("[A-Za-z][A-Za-z0-9_]*")) {
                throw new RuleUploadException("Invalid field_name on Options row " + excelRow);
            }
            String uniquenessKey = fieldName + "\u0000" + parentValue + "\u0000" + value;
            if (!uniqueOptions.add(uniquenessKey)) {
                throw new RuleUploadException("Duplicate option value on Options row " + excelRow);
            }
            result.computeIfAbsent(fieldName, ignored -> new ArrayList<>())
                    .add(new FormOption(parentValue, label, value));
        }
        return result;
    }

    private Map<String, List<ValidationRule>> readValidations(Sheet sheet) {
        if (sheet == null) {
            return Map.of();
        }

        Map<String, Integer> headers = readHeaders(sheet, VALIDATION_HEADERS);
        Map<String, List<ValidationRule>> result = new LinkedHashMap<>();
        for (int rowIndex = 1; rowIndex <= sheet.getLastRowNum(); rowIndex++) {
            Row row = sheet.getRow(rowIndex);
            if (isBlankRow(row)) {
                continue;
            }

            int excelRow = rowIndex + 1;
            String fieldName = readText(row, headers.get("field_name"), "field_name", excelRow, true);
            String expression = readText(row, headers.get("expression"), "expression", excelRow, true);
            String message = readText(row, headers.get("message"), "message", excelRow, true);
            if (!fieldName.matches("[A-Za-z][A-Za-z0-9_]*") || expression.length() > 2_048 ||
                    message.length() > 500) {
                throw new RuleUploadException("Invalid validation rule on ValidationRules row " + excelRow);
            }
            result.computeIfAbsent(fieldName, ignored -> new ArrayList<>())
                    .add(new ValidationRule(expression, message));
        }
        return result;
    }

    private ObjectNode parseProps(String json, int excelRow) {
        try {
            JsonNode parsed = objectMapper.readTree(json);
            if (parsed == null || !parsed.isObject()) {
                throw new RuleUploadException("props_json must be a JSON object on FormSchema row " + excelRow);
            }
            return (ObjectNode) parsed;
        } catch (JsonProcessingException exception) {
            throw new RuleUploadException("Invalid props_json on FormSchema row " + excelRow, exception);
        }
    }

    private void applyOptions(
            ObjectNode props,
            String type,
            String fieldName,
            String dependency,
            List<FormOption> fieldOptions,
            int excelRow
    ) {
        if (!"SelectInput".equals(type) && !"RadioGroup".equals(type) && !"RiskSelect".equals(type)) {
            if (!fieldOptions.isEmpty()) {
                throw new RuleUploadException("Options rows reference a non-choice component on FormSchema row " + excelRow);
            }
            return;
        }
        if (fieldOptions.isEmpty()) {
            if (!props.path("options").isArray() || props.path("options").isEmpty()) {
                throw new RuleUploadException("Choice components require options on FormSchema row " + excelRow);
            }
            if (!dependency.isBlank()) {
                throw new RuleUploadException("Dependent dropdowns require rows in the Options sheet");
            }
            return;
        }
        if (props.has("options") || props.has("optionsByParentValue")) {
            throw new RuleUploadException("Configure choice options either in props_json or the Options sheet, not both");
        }

        Map<String, List<FormOption>> byParent = new LinkedHashMap<>();
        Map<String, FormOption> union = new LinkedHashMap<>();
        for (FormOption option : fieldOptions) {
            if (dependency.isBlank() && !option.parentValue().isBlank()) {
                throw new RuleUploadException("parent_value requires depends_on_field_name for " + fieldName);
            }
            if (!dependency.isBlank() && option.parentValue().isBlank()) {
                throw new RuleUploadException("Every dependent option needs a parent_value for " + fieldName);
            }
            byParent.computeIfAbsent(option.parentValue(), ignored -> new ArrayList<>()).add(option);
            union.putIfAbsent(option.value(), option);
        }

        props.set("options", optionArray(union.values()));
        if (!dependency.isBlank()) {
            ObjectNode grouped = objectMapper.createObjectNode();
            byParent.forEach((parentValue, options) -> grouped.set(parentValue, optionArray(options)));
            props.set("optionsByParentValue", grouped);
        }
    }

    private ArrayNode optionArray(Iterable<FormOption> options) {
        ArrayNode result = objectMapper.createArrayNode();
        for (FormOption option : options) {
            ObjectNode item = result.addObject();
            item.put("label", option.label());
            item.put("value", option.value());
        }
        return result;
    }

    private void attachValidations(
            ObjectNode node,
            String fieldName,
            Map<String, List<ValidationRule>> validations
    ) {
        List<ValidationRule> rules = validations.get(fieldName);
        if (rules == null || rules.isEmpty()) {
            return;
        }
        ArrayNode array = node.putArray("validationRules");
        rules.forEach(rule -> {
            ObjectNode item = array.addObject();
            item.put("expression", rule.expression());
            item.put("message", rule.message());
        });
    }

    private void validateProps(String type, ObjectNode props, int excelRow) {
        Set<String> allowedProps = switch (type) {
            case "InsuranceInput" -> Set.of("fieldName", "label", "required", "inputType", "min", "max");
            case "TextInput" -> Set.of(
                    "fieldName", "label", "required", "helpText", "inputType", "placeholder", "minLength", "maxLength"
            );
            case "NumberInput" -> Set.of(
                    "fieldName", "label", "required", "helpText", "min", "max", "fractionDigits"
            );
            case "CurrencyInput" -> Set.of(
                    "fieldName", "label", "required", "helpText", "currencyCode", "fractionDigits", "min", "max"
            );
            case "DateInput" -> Set.of(
                    "fieldName", "label", "required", "helpText", "minDate", "maxDate"
            );
            case "SelectInput" -> Set.of(
                    "fieldName", "label", "required", "helpText", "placeholder", "options",
                    "dependsOnFieldName", "optionsByParentValue"
            );
            case "RadioGroup" -> Set.of(
                    "fieldName", "label", "required", "helpText", "direction", "options"
            );
            case "Checkbox" -> Set.of("fieldName", "label", "required", "helpText");
            case "ConsentCheckbox" -> Set.of(
                    "fieldName", "label", "required", "termsText", "termsUrl"
            );
            case "Section" -> Set.of("title", "description", "step");
            case "AddressGroup" -> Set.of(
                    "fieldName", "label", "required", "includeLine2", "countryOptions"
            );
            case "RepeatableGroup" -> Set.of(
                    "fieldName", "label", "minItems", "maxItems", "addButtonLabel",
                    "removeButtonLabel", "fields"
            );
            case "RiskSelect" -> Set.of("options");
            default -> throw new RuleUploadException("Unsupported form component type: " + type);
        };

        Set<String> actualProps = new HashSet<>();
        props.fieldNames().forEachRemaining(actualProps::add);
        actualProps.removeAll(allowedProps);
        if (!actualProps.isEmpty()) {
            throw new RuleUploadException(
                    "Unsupported form props on Excel row " + excelRow + ": " + String.join(", ", actualProps)
            );
        }

        if ("Section".equals(type)) {
            requireString(props, "title", excelRow);
            if (props.has("step") && !props.path("step").isBoolean()) {
                throw new RuleUploadException("step must be boolean on FormSchema row " + excelRow);
            }
        } else if ("RiskSelect".equals(type)) {
            validateOptions(props.path("options"), "options", excelRow);
        } else {
            requireString(props, "fieldName", excelRow);
            requireString(props, "label", excelRow);
        }
        if (props.has("required") && !props.path("required").isBoolean()) {
            throw new RuleUploadException("required must be boolean on FormSchema row " + excelRow);
        }

        if ("SelectInput".equals(type) || "RadioGroup".equals(type)) {
            validateOptions(props.path("options"), "options", excelRow);
            if (props.has("optionsByParentValue")) {
                JsonNode mappings = props.path("optionsByParentValue");
                if (!mappings.isObject() || mappings.isEmpty()) {
                    throw new RuleUploadException("optionsByParentValue must be a non-empty object on row " + excelRow);
                }
                mappings.fields().forEachRemaining(entry ->
                        validateOptions(entry.getValue(), "dependent options", excelRow)
                );
            }
        }
        if ("AddressGroup".equals(type) && props.has("countryOptions")) {
            validateOptions(props.path("countryOptions"), "countryOptions", excelRow);
        }
        if (type.equals("NumberInput") || type.equals("CurrencyInput") || type.equals("InsuranceInput")) {
            validateNumericBounds(props, excelRow);
        }
        if ("DateInput".equals(type)) {
            validateDateBounds(props, excelRow);
        }
        if ("CurrencyInput".equals(type) &&
                !props.path("currencyCode").asText().matches("[A-Z]{3}")) {
            throw new RuleUploadException("currencyCode must be a three-letter uppercase code on row " + excelRow);
        }
        if ("ConsentCheckbox".equals(type)) {
            requireString(props, "termsText", excelRow);
            if (!props.path("required").isBoolean()) {
                throw new RuleUploadException("ConsentCheckbox requires a boolean required prop on row " + excelRow);
            }
            if (props.has("termsUrl") && !props.path("termsUrl").asText().startsWith("https://")) {
                throw new RuleUploadException("Consent termsUrl must use HTTPS on FormSchema row " + excelRow);
            }
        }
        if ("RepeatableGroup".equals(type)) {
            validateRepeatableFields(props.path("fields"), excelRow);
        }
    }

    private void validateOptions(JsonNode options, String name, int excelRow) {
        if (!options.isArray() || options.isEmpty() || options.size() > 100) {
            throw new RuleUploadException(name + " must contain between 1 and 100 options on row " + excelRow);
        }
        Set<String> values = new HashSet<>();
        for (JsonNode option : options) {
            if (!option.isObject() || option.size() != 2 ||
                    !option.path("label").isTextual() || option.path("label").asText().isBlank() ||
                    !option.path("value").isTextual() || option.path("value").asText().isBlank() ||
                    option.path("label").asText().length() > 120 || option.path("value").asText().length() > 120) {
                throw new RuleUploadException("Invalid " + name + " entry on FormSchema row " + excelRow);
            }
            if (!values.add(option.path("value").asText())) {
                throw new RuleUploadException("Duplicate " + name + " value on FormSchema row " + excelRow);
            }
        }
    }

    private void validateNumericBounds(JsonNode props, int excelRow) {
        JsonNode min = props.path("min");
        JsonNode max = props.path("max");
        if ((min.isMissingNode() || min.isNumber()) && (max.isMissingNode() || max.isNumber()) &&
                min.isNumber() && max.isNumber() && min.decimalValue().compareTo(max.decimalValue()) > 0) {
            throw new RuleUploadException("min must not be greater than max on FormSchema row " + excelRow);
        }
        for (String name : List.of("min", "max")) {
            if (props.has(name) && !props.path(name).isNumber()) {
                throw new RuleUploadException(name + " must be numeric on FormSchema row " + excelRow);
            }
        }
    }

    private void validateDateBounds(JsonNode props, int excelRow) {
        try {
            String minDate = props.path("minDate").asText("");
            String maxDate = props.path("maxDate").asText("");
            if (!minDate.isBlank()) LocalDate.parse(minDate);
            if (!maxDate.isBlank()) LocalDate.parse(maxDate);
            if (!minDate.isBlank() && !maxDate.isBlank() && minDate.compareTo(maxDate) > 0) {
                throw new RuleUploadException("minDate must not be after maxDate on FormSchema row " + excelRow);
            }
        } catch (java.time.format.DateTimeParseException exception) {
            throw new RuleUploadException("Invalid ISO date on FormSchema row " + excelRow, exception);
        }
    }

    private void validateRepeatableFields(JsonNode fields, int excelRow) {
        if (!fields.isArray() || fields.isEmpty() || fields.size() > 8) {
            throw new RuleUploadException("RepeatableGroup fields must contain between 1 and 8 items on row " + excelRow);
        }
        Set<String> keys = new HashSet<>();
        for (JsonNode field : fields) {
            String key = field.path("key").asText();
            String type = field.path("type").asText();
            if (!key.matches("[A-Za-z][A-Za-z0-9_]*") || !keys.add(key) ||
                    !field.path("label").isTextual() || field.path("label").asText().isBlank() ||
                    !Set.of("text", "number", "date", "select").contains(type)) {
                throw new RuleUploadException("Invalid repeatable field on FormSchema row " + excelRow);
            }
            if ("select".equals(type)) {
                validateOptions(field.path("options"), "repeatable field options", excelRow);
            }
        }
    }

    private void requireString(ObjectNode props, String name, int excelRow) {
        if (!props.path(name).isTextual() || props.path(name).asText().isBlank()) {
            throw new RuleUploadException(name + " must be a non-empty string on FormSchema row " + excelRow);
        }
    }

    private void validateSchemaReferences(
            List<JsonNode> nodes,
            Map<String, List<FormOption>> options,
            Map<String, List<ValidationRule>> validations
    ) {
        Set<String> nodeIds = new HashSet<>();
        Set<String> fieldNames = new HashSet<>();
        Set<String> sectionIds = new HashSet<>();
        int stepSectionCount = 0;
        int sectionCount = 0;
        Map<String, JsonNode> fields = new HashMap<>();
        for (JsonNode node : nodes) {
            nodeIds.add(node.path("id").asText());
            if ("Section".equals(node.path("type").asText())) {
                sectionIds.add(node.path("id").asText());
                sectionCount++;
                if (node.path("props").path("step").asBoolean(false)) {
                    stepSectionCount++;
                }
            } else {
                String fieldName = "RiskSelect".equals(node.path("type").asText())
                        ? node.path("id").asText()
                        : node.path("props").path("fieldName").asText();
                fieldNames.add(fieldName);
                fields.put(fieldName, node);
            }
        }
        if (stepSectionCount > 0) {
            if (stepSectionCount < 2) {
                throw new RuleUploadException("A multi-step form requires at least two step sections");
            }
            if (stepSectionCount != sectionCount) {
                throw new RuleUploadException("All sections must be steps when a multi-step form is configured");
            }
            for (JsonNode node : nodes) {
                if (!"Section".equals(node.path("type").asText()) &&
                        node.path("sectionId").asText("").isBlank()) {
                    throw new RuleUploadException("Every field must belong to a step section in a multi-step form");
                }
            }
        }
        for (JsonNode node : nodes) {
            String sectionId = node.path("sectionId").asText("");
            if (!sectionId.isBlank() && !sectionIds.contains(sectionId)) {
                throw new RuleUploadException("FormSchema references an unknown section: " + sectionId);
            }
            String parentField = node.path("props").path("dependsOnFieldName").asText("");
            if (!parentField.isBlank()) {
                JsonNode parent = fields.get(parentField);
                String parentType = parent == null ? "" : parent.path("type").asText();
                if (!"SelectInput".equals(parentType) && !"RadioGroup".equals(parentType)) {
                    throw new RuleUploadException("Dependent dropdown references an unknown choice field: " + parentField);
                }
                validateCascadeOptions(node, parent);
                validateCascadeAcyclic(node, fields);
            }
        }
        for (String fieldName : validations.keySet()) {
            if (!fieldNames.contains(fieldName)) {
                throw new RuleUploadException("ValidationRules references an unknown field: " + fieldName);
            }
        }
        for (String fieldName : options.keySet()) {
            if (!fieldNames.contains(fieldName)) {
                throw new RuleUploadException("Options references an unknown field: " + fieldName);
            }
        }
        if (nodeIds.size() != nodes.size()) {
            throw new RuleUploadException("FormSchema contains duplicate node IDs");
        }
    }

    private void validateCascadeOptions(JsonNode node, JsonNode parent) {
        JsonNode optionsByParentValue = node.path("props").path("optionsByParentValue");
        JsonNode parentOptions = parent.path("props").path("options");
        if (!optionsByParentValue.isObject() || !parentOptions.isArray()) {
            throw new RuleUploadException("Dependent dropdowns require parent-value option mappings");
        }

        Set<String> validParentValues = new HashSet<>();
        parentOptions.forEach(option -> validParentValues.add(option.path("value").asText()));
        optionsByParentValue.fieldNames().forEachRemaining(parentValue -> {
            if (!validParentValues.contains(parentValue)) {
                throw new RuleUploadException("Dependent dropdown mapping references an unknown parent option");
            }
        });
    }

    private void validateCascadeAcyclic(JsonNode node, Map<String, JsonNode> fields) {
        Set<String> visited = new HashSet<>();
        String fieldName = node.path("props").path("fieldName").asText();
        String dependency = node.path("props").path("dependsOnFieldName").asText();
        visited.add(fieldName);
        while (!dependency.isBlank()) {
            if (!visited.add(dependency)) {
                throw new RuleUploadException("Dependent dropdown references must not contain a cycle");
            }
            JsonNode ancestor = fields.get(dependency);
            if (ancestor == null || !"SelectInput".equals(ancestor.path("type").asText())) {
                return;
            }
            dependency = ancestor.path("props").path("dependsOnFieldName").asText("");
        }
    }

    private String readText(
            Row row,
            Integer columnIndex,
            String columnName,
            int excelRow,
            boolean required
    ) {
        if (columnIndex == null) {
            if (required) {
                throw new RuleUploadException("Missing column " + columnName);
            }
            return "";
        }
        Cell cell = row.getCell(columnIndex, Row.MissingCellPolicy.RETURN_BLANK_AS_NULL);
        if (cell == null || cell.getCellType() == CellType.BLANK) {
            if (required) {
                throw new RuleUploadException(columnName + " is required on Excel row " + excelRow);
            }
            return "";
        }
        if (cell.getCellType() == CellType.FORMULA) {
            throw new RuleUploadException("Formula cells are not allowed on Excel row " + excelRow);
        }
        if (cell.getCellType() != CellType.STRING) {
            throw new RuleUploadException(columnName + " must be text on Excel row " + excelRow);
        }
        String value = cell.getStringCellValue().trim();
        if (required && value.isBlank()) {
            throw new RuleUploadException(columnName + " is required on Excel row " + excelRow);
        }
        return value;
    }

    private boolean isBlankRow(Row row) {
        if (row == null) {
            return true;
        }
        for (Cell cell : row) {
            if (cell.getCellType() == CellType.FORMULA ||
                    (cell.getCellType() != CellType.BLANK &&
                            (cell.getCellType() != CellType.STRING || !cell.getStringCellValue().isBlank()))) {
                return false;
            }
        }
        return true;
    }

    private record FormOption(String parentValue, String label, String value) {
    }

    private record ValidationRule(String expression, String message) {
    }
}
