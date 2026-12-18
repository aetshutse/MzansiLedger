package com.mzansiledger.backend.dto;

import java.math.BigDecimal;
import java.util.UUID;

public record LineItemResponse(
    UUID id,
    String description,
    BigDecimal quantity,
    BigDecimal unitPrice,
    boolean vatApplicable,
    BigDecimal lineTotal
) {
}