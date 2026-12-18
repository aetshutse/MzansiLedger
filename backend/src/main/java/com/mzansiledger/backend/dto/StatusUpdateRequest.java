package com.mzansiledger.backend.dto;

import com.mzansiledger.backend.entity.InvoiceStatus;
import jakarta.validation.constraints.NotNull;

public record StatusUpdateRequest(
    @NotNull(message = "Status is required")
    InvoiceStatus status
) {
}