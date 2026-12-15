package com.my.web;

import com.my.service.rule.NoActiveRuleException;
import com.my.service.rule.RuleUploadException;
import com.my.service.rule.AiProviderUnavailableException;
import com.my.service.rule.AiRuleDraftValidationException;
import com.my.service.schema.SchemaNotFoundException;
import com.my.service.schema.AiSchemaValidationException;
import com.my.web.dto.ApiErrorResponse;
import jakarta.validation.ConstraintViolationException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

import java.time.Instant;
import java.util.List;

@RestControllerAdvice
public class ApiExceptionHandler {
    private static final Logger LOGGER = LoggerFactory.getLogger(ApiExceptionHandler.class);

    @ExceptionHandler(RuleUploadException.class)
    public ResponseEntity<ApiErrorResponse> handleRuleUpload(RuleUploadException exception) {
        LOGGER.warn("Rule upload rejected: {}", exception.getMessage());
        return error(HttpStatus.BAD_REQUEST, exception.getMessage(), List.of());
    }

    @ExceptionHandler(AiRuleDraftValidationException.class)
    public ResponseEntity<ApiErrorResponse> handleAiRuleDraftValidation(
            AiRuleDraftValidationException exception
    ) {
        return error(HttpStatus.BAD_REQUEST, exception.getMessage(), exception.getIssues());
    }

    @ExceptionHandler(AiSchemaValidationException.class)
    public ResponseEntity<ApiErrorResponse> handleAiSchemaValidation(AiSchemaValidationException exception) {
        return error(HttpStatus.BAD_REQUEST, exception.getMessage(), exception.getIssues());
    }

    @ExceptionHandler(AiProviderUnavailableException.class)
    public ResponseEntity<ApiErrorResponse> handleAiProviderUnavailable(
            AiProviderUnavailableException exception
    ) {
        return error(HttpStatus.SERVICE_UNAVAILABLE, exception.getMessage(), List.of());
    }

    @ExceptionHandler(SchemaNotFoundException.class)
    public ResponseEntity<ApiErrorResponse> handleSchemaNotFound(SchemaNotFoundException exception) {
        return error(HttpStatus.NOT_FOUND, exception.getMessage(), List.of());
    }

    @ExceptionHandler(NoActiveRuleException.class)
    public ResponseEntity<ApiErrorResponse> handleNoActiveRule(NoActiveRuleException exception) {
        return error(HttpStatus.SERVICE_UNAVAILABLE, exception.getMessage(), List.of());
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiErrorResponse> handleValidation(MethodArgumentNotValidException exception) {
        List<String> details = exception.getBindingResult().getFieldErrors().stream()
                .map(this::formatFieldError)
                .toList();
        return error(HttpStatus.BAD_REQUEST, "Request validation failed", details);
    }

    @ExceptionHandler({
            ConstraintViolationException.class,
            HttpMessageNotReadableException.class,
            MissingServletRequestParameterException.class
    })
    public ResponseEntity<ApiErrorResponse> handleBadRequest(Exception exception) {
        return error(HttpStatus.BAD_REQUEST, "Invalid request", List.of(exception.getMessage()));
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<ApiErrorResponse> handleUploadTooLarge(MaxUploadSizeExceededException exception) {
        return error(HttpStatus.PAYLOAD_TOO_LARGE, "Uploaded file exceeds the 5 MB limit", List.of());
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiErrorResponse> handleUnexpected(Exception exception) {
        LOGGER.error("Unhandled API error", exception);
        return error(HttpStatus.INTERNAL_SERVER_ERROR, "An unexpected server error occurred", List.of());
    }

    private String formatFieldError(FieldError error) {
        return error.getField() + ": " + error.getDefaultMessage();
    }

    private ResponseEntity<ApiErrorResponse> error(
            HttpStatus status,
            String message,
            List<String> details
    ) {
        return ResponseEntity.status(status).body(
                new ApiErrorResponse(Instant.now(), message, details)
        );
    }
}
