package com.keyline.common;

public record ErrorResponse(String code, String message, Object details) {
}
