package com.mzansiledger.backend.dto;

import com.mzansiledger.backend.entity.InvoiceStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public record InvoiceRequest(
    @NotNull(message = "Client ID is required")
    UUID clientId,

    @Size(max = 50, message = "Invoice number must not exceed 50 characters")
    String invoiceNumber,

    @NotNull(message = "Issue date is required")
    LocalDate issueDate,

    @NotNull(message = "Due date is required")
    LocalDate dueDate,

    InvoiceStatus status,

    String notes,

    @NotEmpty(message = "At least one line item is required")
    @Valid
    List<LineItemRequest> lineItems
) {
}