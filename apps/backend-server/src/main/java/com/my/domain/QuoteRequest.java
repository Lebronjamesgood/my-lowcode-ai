package com.my.domain;

import java.math.BigDecimal;
import java.util.HashSet;
import java.util.Set;

public class QuoteRequest {
    private int age;
    private BigDecimal coverageAmount;
    private String productType = "";
    private boolean smoker;
    private String occupationRisk = "";
    private BigDecimal premium = BigDecimal.ZERO;
    private BigDecimal premiumRate;
    private BigDecimal premiumMultiplier = BigDecimal.ONE;
    private final Set<String> appliedPremiumModifiers = new HashSet<>();
    private String underwritingResult = "NO_MATCH";
    private String matchedRuleId = "";
    private boolean ruleMatched;

    public QuoteRequest() {
    }

    public QuoteRequest(int age, BigDecimal coverageAmount) {
        this.age = age;
        this.coverageAmount = coverageAmount;
    }

    public int getAge() {
        return age;
    }

    public void setAge(int age) {
        this.age = age;
    }

    public BigDecimal getCoverageAmount() {
        return coverageAmount;
    }

    public void setCoverageAmount(BigDecimal coverageAmount) {
        this.coverageAmount = coverageAmount;
    }

    public String getProductType() {
        return productType;
    }

    public void setProductType(String productType) {
        this.productType = productType == null ? "" : productType;
    }

    public boolean isSmoker() {
        return smoker;
    }

    public void setSmoker(boolean smoker) {
        this.smoker = smoker;
    }

    public String getOccupationRisk() {
        return occupationRisk;
    }

    public void setOccupationRisk(String occupationRisk) {
        this.occupationRisk = occupationRisk == null ? "" : occupationRisk;
    }

    public BigDecimal getPremium() {
        return premium;
    }

    public void setPremium(BigDecimal premium) {
        this.premium = premium;
    }

    public BigDecimal getPremiumRate() {
        return premiumRate;
    }

    public void setPremiumRate(BigDecimal premiumRate) {
        this.premiumRate = premiumRate;
    }

    public BigDecimal getPremiumMultiplier() {
        return premiumMultiplier;
    }

    public void applyPremiumModifier(BigDecimal multiplier, String ruleId) {
        if (appliedPremiumModifiers.add(ruleId)) {
            premiumMultiplier = premiumMultiplier.multiply(multiplier);
        }
    }

    public boolean hasAppliedModifier(String ruleId) {
        return appliedPremiumModifiers.contains(ruleId);
    }

    public String getUnderwritingResult() {
        return underwritingResult;
    }

    public void setUnderwritingResult(String underwritingResult) {
        this.underwritingResult = underwritingResult;
    }

    public String getMatchedRuleId() {
        return matchedRuleId;
    }

    public void setMatchedRuleId(String matchedRuleId) {
        this.matchedRuleId = matchedRuleId;
    }

    public boolean isRuleMatched() {
        return ruleMatched;
    }

    public void setRuleMatched(boolean ruleMatched) {
        this.ruleMatched = ruleMatched;
    }
}
