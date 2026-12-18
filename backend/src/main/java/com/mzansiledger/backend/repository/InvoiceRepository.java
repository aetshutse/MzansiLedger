package com.mzansiledger.backend.repository;

import com.mzansiledger.backend.entity.Invoice;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InvoiceRepository extends JpaRepository<Invoice, UUID> {

    @EntityGraph(attributePaths = {"client", "lineItems"})
    List<Invoice> findAllByUserIdOrderByCreatedAtDesc(UUID userId);

    @EntityGraph(attributePaths = {"client", "lineItems"})
    Optional<Invoice> findByIdAndUserId(UUID id, UUID userId);

    long countByUserId(UUID userId);

    boolean existsByUserIdAndInvoiceNumber(UUID userId, String invoiceNumber);

    boolean existsByClientIdAndUserId(UUID clientId, UUID userId);
}