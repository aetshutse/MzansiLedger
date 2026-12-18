package com.mzansiledger.backend.dto;

import com.mzansiledger.backend.entity.InvoiceStatus;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record InvoiceResponse(
    UUID id,
    UUID clientId,
    String clientName,
    String invoiceNumber,
    InvoiceStatus status,
    LocalDate issueDate,
    LocalDate dueDate,
    BigDecimal subtotal,
    BigDecimal vatAmount,
    BigDecimal totalAmount,
    String notes,
    List<LineItemResponse> lineItems,
    OffsetDateTime createdAt,
    OffsetDateTime updatedAt
) {
}