package com.mzansiledger.backend.dto;

import java.time.OffsetDateTime;
import java.util.UUID;

public record ClientResponse(
    UUID id,
    String name,
    String email,
    String phone,
    String address,
    String vatNumber,
    OffsetDateTime createdAt
) {
}