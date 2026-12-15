package com.my.service.rule;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class FormSchemaWorkbookReaderTest {
    private final FormSchemaWorkbookReader reader = new FormSchemaWorkbookReader(new ObjectMapper());

    @Test
    void readsAllComponentsCascadesAndValidationRules() throws IOException {
        byte[] content = Files.readAllBytes(Path.of(
                "../../samples/insurance-application-complex-cascade-demo.xlsx"
        ));

        List<JsonNode> nodes = reader.read(content);
        assertEquals(26, nodes.size());
        Set<String> componentTypes = nodes.stream()
                .map(node -> node.path("type").asText())
                .collect(Collectors.toSet());
        assertTrue(componentTypes.containsAll(Set.of(
                "InsuranceInput", "TextInput", "NumberInput", "CurrencyInput", "DateInput",
                "SelectInput", "RadioGroup", "Checkbox", "ConsentCheckbox", "Section",
                "AddressGroup", "RepeatableGroup", "RiskSelect"
        )));

        JsonNode province = findNode(nodes, "province");
        assertEquals("country", province.path("props").path("dependsOnFieldName").asText());
        assertEquals(3, province.path("props").path("optionsByParentValue").size());
        assertEquals(1, province.path("validationRules").size());

        JsonNode medicalDetails = findNode(nodes, "medical-details");
        assertEquals("values.hasMedicalHistory == true", medicalDetails.path("visibleWhen").asText());
        assertEquals(1, medicalDetails.path("validationRules").size());
    }

    @Test
    void keepsLegacyRuleOnlyWorkbookCompatible() throws IOException {
        byte[] content = Files.readAllBytes(Path.of("../../samples/insurance-underwriting-complex-demo.xlsx"));

        assertTrue(reader.read(content).isEmpty());
    }

    @Test
    void readsAndValidatesStepSectionsFromExcel() throws IOException {
        List<JsonNode> nodes = reader.read(stepWorkbook("{\"title\":\"Applicant\",\"step\":true}"));

        assertTrue(nodes.get(0).path("props").path("step").asBoolean());
        assertEquals("applicant", nodes.get(1).path("sectionId").asText());
        assertThrows(
                RuleUploadException.class,
                () -> reader.read(stepWorkbook("{\"title\":\"Applicant\",\"step\":\"yes\"}"))
        );
    }

    private byte[] stepWorkbook(String firstSectionProps) throws IOException {
        try (Workbook workbook = new XSSFWorkbook();
             ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            Sheet sheet = workbook.createSheet("FormSchema");
            Row header = sheet.createRow(0);
            List<String> headers = List.of("node_id", "type", "field_name", "props_json", "section_id");
            for (int index = 0; index < headers.size(); index++) {
                header.createCell(index).setCellValue(headers.get(index));
            }

            addFormRow(sheet, 1, "applicant", "Section", "", firstSectionProps, "");
            addFormRow(sheet, 2, "name", "TextInput", "name", "{\"label\":\"Name\"}", "applicant");
            addFormRow(sheet, 3, "coverage", "Section", "", "{\"title\":\"Coverage\",\"step\":true}", "");
            addFormRow(sheet, 4, "amount", "CurrencyInput", "coverageAmount",
                    "{\"label\":\"Coverage amount\",\"currencyCode\":\"CAD\"}", "coverage");

            workbook.write(output);
            return output.toByteArray();
        }
    }

    private void addFormRow(
            Sheet sheet,
            int rowIndex,
            String nodeId,
            String type,
            String fieldName,
            String props,
            String sectionId
    ) {
        Row row = sheet.createRow(rowIndex);
        List<String> values = List.of(nodeId, type, fieldName, props, sectionId);
        for (int index = 0; index < values.size(); index++) {
            row.createCell(index).setCellValue(values.get(index));
        }
    }

    private JsonNode findNode(List<JsonNode> nodes, String id) {
        return nodes.stream()
                .filter(node -> id.equals(node.path("id").asText()))
                .findFirst()
                .orElseThrow();
    }
}
