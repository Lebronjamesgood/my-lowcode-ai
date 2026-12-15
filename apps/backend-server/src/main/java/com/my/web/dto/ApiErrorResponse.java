package com.my.web.dto;

import java.time.Instant;
import java.util.List;

public record ApiErrorResponse(Instant timestamp, String message, List<String> details) {
}
