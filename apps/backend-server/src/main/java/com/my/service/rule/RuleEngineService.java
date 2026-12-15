package com.my.service.rule;

import com.fasterxml.jackson.databind.JsonNode;
import com.my.domain.QuoteRequest;
import org.apache.poi.EncryptedDocumentException;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.ss.usermodel.WorkbookFactory;
import org.kie.api.KieBase;
import org.kie.api.builder.Message;
import org.kie.api.builder.Results;
import org.kie.api.io.ResourceType;
import org.kie.api.runtime.KieSession;
import org.kie.internal.utils.KieHelper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;
import java.util.stream.Collectors;

@Service
public class RuleEngineService {
    private static final Logger LOGGER = LoggerFactory.getLogger(RuleEngineService.class);
    private static final List<String> REQUIRED_HEADERS =
            List.of("min_age", "max_age", "premium_rate", "underwriting_result");
    private static final int MAX_RULES = 500;
    private static final BigDecimal MAX_PREMIUM_RATE = BigDecimal.ONE;

    private final AtomicReference<ActiveRuleSet> activeRules = new AtomicReference<>();
    private final long maxUploadBytes;
    private final FormSchemaWorkbookReader formSchemaWorkbookReader;

    public RuleEngineService(
            @Value("${app.rules.max-upload-bytes:5242880}") long maxUploadBytes,
            FormSchemaWorkbookReader formSchemaWorkbookReader
    ) {
        this.maxUploadBytes = maxUploadBytes;
        this.formSchemaWorkbookReader = formSchemaWorkbookReader;
    }

    public PreparedRules prepareExcel(byte[] excelContent) {
        if (excelContent == null || excelContent.length == 0) {
            throw new RuleUploadException("Excel file is empty");
        }
        if (excelContent.length > maxUploadBytes) {
            throw new RuleUploadException("Excel file exceeds the configured upload limit");
        }

        List<RuleBand> rows = readExcel(excelContent);
        List<JsonNode> formNodes = formSchemaWorkbookReader.read(excelContent);
        String drl = generateDrl(rows);
        return new PreparedRules(drl, compileDrl(drl), rows.size(), rows, formNodes);
    }

    public KieBase compileDrl(String drlContent) {
        KieHelper helper = new KieHelper();
        helper.addContent(drlContent, ResourceType.DRL);

        Results verification = helper.verify();
        List<Message> errors = verification.getMessages(Message.Level.ERROR);
        if (!errors.isEmpty()) {
            String details = errors.stream()
                    .map(Message::getText)
                    .limit(10)
                    .collect(Collectors.joining("; "));
            throw new RuleUploadException("Generated Drools rules are invalid: " + details);
        }

        try {
            return helper.build();
        } catch (RuntimeException exception) {
            throw new RuleUploadException("Unable to build the Drools rule base", exception);
        }
    }

    public void activate(long versionNo, PreparedRules preparedRules) {
        activeRules.set(new ActiveRuleSet(versionNo, preparedRules.kieBase()));
        LOGGER.info("Activated rule version {} with {} rules", versionNo, preparedRules.ruleCount());
    }

    public void activate(long versionNo, KieBase kieBase) {
        activeRules.set(new ActiveRuleSet(versionNo, kieBase));
        LOGGER.info("Restored active rule version {}", versionNo);
    }

    public DryRunResult dryRun(int age, BigDecimal coverageAmount) {
        ActiveRuleSet current = activeRules.get();
        if (current == null) {
            throw new NoActiveRuleException();
        }

        return dryRun(current.versionNo(), current.kieBase(), new QuoteRequest(age, coverageAmount));
    }

    public DryRunResult dryRun(long versionNo, KieBase kieBase, QuoteRequest quote) {
        KieSession session = kieBase.newKieSession();
        int firedRules;
        try {
            session.insert(quote);
            firedRules = session.fireAllRules();
        } finally {
            session.dispose();
        }
        if (quote.getPremiumRate() != null) {
            quote.setPremium(quote.getCoverageAmount()
                    .multiply(quote.getPremiumRate())
                    .multiply(quote.getPremiumMultiplier())
                    .setScale(2, RoundingMode.HALF_UP));
        }

        return new DryRunResult(
                versionNo,
                quote.getPremium(),
                quote.getUnderwritingResult(),
                firedRules,
                quote.getMatchedRuleId()
        );
    }

    private List<RuleBand> readExcel(byte[] content) {
        Workbook workbook;
        try {
            workbook = WorkbookFactory.create(new ByteArrayInputStream(content));
        } catch (IOException | EncryptedDocumentException | IllegalArgumentException exception) {
            throw new RuleUploadException("Unable to read Excel workbook; upload a valid .xlsx file", exception);
        }

        try (workbook) {
            if (workbook.getNumberOfSheets() == 0) {
                throw new RuleUploadException("Excel workbook must contain a worksheet");
            }

            Sheet sheet = workbook.getSheetAt(0);
            Row headerRow = sheet.getRow(0);
            if (headerRow == null) {
                throw new RuleUploadException("Excel worksheet is missing the header row");
            }
            Map<String, Integer> headerIndexes = readHeaders(headerRow);
            List<RuleBand> rows = new ArrayList<>();

            for (int rowIndex = 1; rowIndex <= sheet.getLastRowNum(); rowIndex++) {
                Row row = sheet.getRow(rowIndex);
                if (isBlankRow(row, headerIndexes)) {
                    continue;
                }
                rows.add(parseRuleRow(row, rowIndex + 1, headerIndexes));
                if (rows.size() > MAX_RULES) {
                    throw new RuleUploadException("Excel workbook exceeds the maximum of " + MAX_RULES + " rules");
                }
            }

            if (rows.isEmpty()) {
                throw new RuleUploadException("Excel worksheet must contain at least one rule row");
            }
            validateNoOverlappingAgeRanges(rows);
            return List.copyOf(rows);
        } catch (IOException exception) {
            throw new RuleUploadException("Unable to close Excel workbook", exception);
        }
    }

    private Map<String, Integer> readHeaders(Row headerRow) {
        Map<String, Integer> headers = new HashMap<>();
        for (Cell cell : headerRow) {
            if (cell.getCellType() == CellType.FORMULA) {
                throw new RuleUploadException("Formula cells are not allowed in the header row");
            }
            if (cell.getCellType() != CellType.STRING) {
                throw new RuleUploadException("Excel header cells must contain text");
            }
            String header = cell.getStringCellValue().trim().toLowerCase(Locale.ROOT);
            if (header.isEmpty()) {
                continue;
            }
            if (headers.putIfAbsent(header, cell.getColumnIndex()) != null) {
                throw new RuleUploadException("Duplicate Excel column: " + header);
            }
        }

        List<String> missingHeaders = REQUIRED_HEADERS.stream()
                .filter(header -> !headers.containsKey(header))
                .toList();
        if (!missingHeaders.isEmpty()) {
            throw new RuleUploadException(
                    "Excel header must contain: " + String.join(", ", REQUIRED_HEADERS)
            );
        }
        return headers;
    }

    private boolean isBlankRow(Row row, Map<String, Integer> headers) {
        if (row == null) {
            return true;
        }
        return REQUIRED_HEADERS.stream()
                .map(headers::get)
                .map(column -> row.getCell(column, Row.MissingCellPolicy.RETURN_BLANK_AS_NULL))
                .allMatch(cell -> cell == null || cell.getCellType() == CellType.BLANK);
    }

    private RuleBand parseRuleRow(Row row, int excelRowNumber, Map<String, Integer> headers) {
        int minAge = readInteger(row, headers.get("min_age"), "min_age", excelRowNumber);
        int maxAge = readInteger(row, headers.get("max_age"), "max_age", excelRowNumber);
        BigDecimal premiumRate = readDecimal(row, headers.get("premium_rate"), "premium_rate", excelRowNumber);
        String underwritingResult = readText(
                row,
                headers.get("underwriting_result"),
                "underwriting_result",
                excelRowNumber
        ).toUpperCase(Locale.ROOT);

        if (minAge < 0 || maxAge > 120 || minAge > maxAge) {
            throw new RuleUploadException(
                    "Invalid age range on Excel row " + excelRowNumber + "; expected 0 <= min_age <= max_age <= 120"
            );
        }
        if (premiumRate.signum() <= 0 ||
                premiumRate.compareTo(MAX_PREMIUM_RATE) > 0 ||
                premiumRate.precision() > 10 ||
                premiumRate.scale() > 8) {
            throw new RuleUploadException(
                    "premium_rate on Excel row " + excelRowNumber + " must be greater than 0 and at most 1"
            );
        }
        if (!List.of("APPROVE", "REFER", "DECLINE").contains(underwritingResult)) {
            throw new RuleUploadException(
                    "underwriting_result on Excel row " + excelRowNumber +
                            " must be APPROVE, REFER, or DECLINE"
            );
        }

        return new RuleBand(minAge, maxAge, premiumRate, underwritingResult);
    }

    private int readInteger(Row row, int columnIndex, String columnName, int excelRowNumber) {
        BigDecimal value = readDecimal(row, columnIndex, columnName, excelRowNumber);
        try {
            return value.intValueExact();
        } catch (ArithmeticException exception) {
            throw new RuleUploadException(
                    columnName + " on Excel row " + excelRowNumber + " must be a whole number",
                    exception
            );
        }
    }

    private BigDecimal readDecimal(Row row, int columnIndex, String columnName, int excelRowNumber) {
        Cell cell = row.getCell(columnIndex, Row.MissingCellPolicy.RETURN_BLANK_AS_NULL);
        if (cell == null || cell.getCellType() == CellType.BLANK) {
            throw new RuleUploadException(columnName + " is required on Excel row " + excelRowNumber);
        }
        if (cell.getCellType() == CellType.FORMULA) {
            throw new RuleUploadException("Formula cells are not allowed on Excel row " + excelRowNumber);
        }

        try {
            if (cell.getCellType() == CellType.NUMERIC) {
                return BigDecimal.valueOf(cell.getNumericCellValue()).stripTrailingZeros();
            }
            if (cell.getCellType() == CellType.STRING) {
                return new BigDecimal(cell.getStringCellValue().trim());
            }
        } catch (NumberFormatException exception) {
            throw new RuleUploadException(
                    columnName + " on Excel row " + excelRowNumber + " must be numeric",
                    exception
            );
        }
        throw new RuleUploadException(columnName + " on Excel row " + excelRowNumber + " must be numeric");
    }

    private String readText(Row row, int columnIndex, String columnName, int excelRowNumber) {
        Cell cell = row.getCell(columnIndex, Row.MissingCellPolicy.RETURN_BLANK_AS_NULL);
        if (cell != null && cell.getCellType() == CellType.FORMULA) {
            throw new RuleUploadException("Formula cells are not allowed on Excel row " + excelRowNumber);
        }
        if (cell == null || cell.getCellType() != CellType.STRING || cell.getStringCellValue().isBlank()) {
            throw new RuleUploadException(columnName + " is required as text on Excel row " + excelRowNumber);
        }
        return cell.getStringCellValue().trim();
    }

    private void validateNoOverlappingAgeRanges(List<RuleBand> rows) {
        List<RuleBand> sorted = rows.stream()
                .sorted(Comparator.comparingInt(RuleBand::minAge))
                .toList();
        for (int index = 1; index < sorted.size(); index++) {
            RuleBand previous = sorted.get(index - 1);
            RuleBand current = sorted.get(index);
            if (current.minAge() <= previous.maxAge()) {
                throw new RuleUploadException(
                        "Excel rules contain overlapping age ranges: " +
                                previous.minAge() + "-" + previous.maxAge() + " and " +
                                current.minAge() + "-" + current.maxAge()
                );
            }
        }
    }

    private String generateDrl(List<RuleBand> rows) {
        StringBuilder drl = new StringBuilder("""
                package com.my.generated;

                import com.my.domain.QuoteRequest;
                import java.math.BigDecimal;
                import java.math.RoundingMode;

                """);

        for (int index = 0; index < rows.size(); index++) {
            RuleBand row = rows.get(index);
            drl.append("rule \"age_band_")
                    .append(String.format(Locale.ROOT, "%03d", index + 1))
                    .append("\"\n")
                    .append("    no-loop true\n")
                    .append("when\n")
                    .append("    $quote : QuoteRequest(age >= ")
                    .append(row.minAge())
                    .append(", age <= ")
                    .append(row.maxAge())
                    .append(")\n")
                    .append("then\n")
                    .append("    $quote.setPremium($quote.getCoverageAmount().multiply(new BigDecimal(\"")
                    .append(row.premiumRate().toPlainString())
                    .append("\")).setScale(2, RoundingMode.HALF_UP));\n")
                    .append("    $quote.setUnderwritingResult(\"")
                    .append(row.underwritingResult())
                    .append("\");\n")
                    .append("    $quote.setMatchedRuleId(\"age_band_")
                    .append(String.format(Locale.ROOT, "%03d", index + 1))
                    .append("\");\n")
                    .append("end\n\n");
        }
        return drl.toString();
    }

    public record PreparedRules(
            String drlContent,
            KieBase kieBase,
            int ruleCount,
            List<RuleBand> ruleBands,
            List<JsonNode> formNodes
    ) {
        public PreparedRules {
            ruleBands = List.copyOf(ruleBands);
            formNodes = formNodes.stream().map(node -> (JsonNode) node.deepCopy()).toList();
        }
    }

    public record DryRunResult(
            long ruleVersion,
            BigDecimal premium,
            String underwritingResult,
            int firedRules,
            String matchedRuleId
    ) {
    }

    private record ActiveRuleSet(long versionNo, KieBase kieBase) {
    }
}
