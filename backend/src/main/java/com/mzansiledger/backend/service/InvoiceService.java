package com.mzansiledger.backend.service;

import com.mzansiledger.backend.dto.InvoiceRequest;
import com.mzansiledger.backend.dto.InvoiceResponse;
import com.mzansiledger.backend.dto.LineItemRequest;
import com.mzansiledger.backend.dto.LineItemResponse;
import com.mzansiledger.backend.dto.StatusUpdateRequest;
import com.mzansiledger.backend.entity.Client;
import com.mzansiledger.backend.entity.Invoice;
import com.mzansiledger.backend.entity.InvoiceStatus;
import com.mzansiledger.backend.entity.LineItem;
import com.mzansiledger.backend.entity.User;
import com.mzansiledger.backend.repository.ClientRepository;
import com.mzansiledger.backend.repository.InvoiceRepository;
import com.mzansiledger.backend.repository.UserRepository;
import jakarta.persistence.EntityNotFoundException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class InvoiceService {

    public static final UUID DEV_USER_ID = ClientService.DEV_USER_ID;
    private static final BigDecimal VAT_RATE = new BigDecimal("0.15");

    private final InvoiceRepository invoiceRepository;
    private final ClientRepository clientRepository;
    private final UserRepository userRepository;

    public InvoiceService(
        InvoiceRepository invoiceRepository,
        ClientRepository clientRepository,
        UserRepository userRepository
    ) {
        this.invoiceRepository = invoiceRepository;
        this.clientRepository = clientRepository;
        this.userRepository = userRepository;
    }

    @Transactional(readOnly = true)
    public List<InvoiceResponse> getAllInvoices() {
        return invoiceRepository.findAllByUserIdOrderByCreatedAtDesc(DEV_USER_ID)
            .stream()
            .map(this::toResponse)
            .toList();
    }

    @Transactional(readOnly = true)
    public InvoiceResponse getInvoiceById(UUID id) {
        Invoice invoice = invoiceRepository.findByIdAndUserId(id, DEV_USER_ID)
            .orElseThrow(() -> new EntityNotFoundException("Invoice not found with id: " + id));
        return toResponse(invoice);
    }

    @Transactional
    public InvoiceResponse createInvoice(InvoiceRequest request) {
        validateDates(request);

        User devUser = userRepository.findById(DEV_USER_ID)
            .orElseThrow(() -> new EntityNotFoundException("Seeded dev user not found"));

        Client client = clientRepository.findByIdAndUserId(request.clientId(), DEV_USER_ID)
            .orElseThrow(() -> new EntityNotFoundException("Client not found with id: " + request.clientId()));

        String invoiceNumber = resolveInvoiceNumber(request.invoiceNumber(), null);

        Invoice invoice = new Invoice();
        invoice.setUser(devUser);
        invoice.setClient(client);
        invoice.setInvoiceNumber(invoiceNumber);
        invoice.setStatus(request.status() != null ? request.status() : InvoiceStatus.DRAFT);
        invoice.setIssueDate(request.issueDate());
        invoice.setDueDate(request.dueDate());
        invoice.setNotes(request.notes() != null && !request.notes().isBlank() ? request.notes().trim() : null);

        populateLineItemsAndTotals(invoice, request.lineItems());

        Invoice saved = invoiceRepository.save(invoice);
        return toResponse(saved);
    }

    @Transactional
    public InvoiceResponse updateInvoice(UUID id, InvoiceRequest request) {
        validateDates(request);

        Invoice invoice = invoiceRepository.findByIdAndUserId(id, DEV_USER_ID)
            .orElseThrow(() -> new EntityNotFoundException("Invoice not found with id: " + id));

        Client client = clientRepository.findByIdAndUserId(request.clientId(), DEV_USER_ID)
            .orElseThrow(() -> new EntityNotFoundException("Client not found with id: " + request.clientId()));

        String invoiceNumber = resolveInvoiceNumber(request.invoiceNumber(), invoice.getInvoiceNumber());

        invoice.setClient(client);
        invoice.setInvoiceNumber(invoiceNumber);
        if (request.status() != null) {
            invoice.setStatus(request.status());
        }
        invoice.setIssueDate(request.issueDate());
        invoice.setDueDate(request.dueDate());
        invoice.setNotes(request.notes() != null && !request.notes().isBlank() ? request.notes().trim() : null);

        invoice.clearLineItems();
        populateLineItemsAndTotals(invoice, request.lineItems());

        Invoice saved = invoiceRepository.save(invoice);
        return toResponse(saved);
    }

    @Transactional
    public InvoiceResponse updateInvoiceStatus(UUID id, StatusUpdateRequest request) {
        Invoice invoice = invoiceRepository.findByIdAndUserId(id, DEV_USER_ID)
            .orElseThrow(() -> new EntityNotFoundException("Invoice not found with id: " + id));

        invoice.setStatus(request.status());
        Invoice saved = invoiceRepository.save(invoice);
        return toResponse(saved);
    }

    @Transactional
    public void deleteInvoice(UUID id) {
        Invoice invoice = invoiceRepository.findByIdAndUserId(id, DEV_USER_ID)
            .orElseThrow(() -> new EntityNotFoundException("Invoice not found with id: " + id));
        invoiceRepository.delete(invoice);
    }

    private void validateDates(InvoiceRequest request) {
        if (request.dueDate().isBefore(request.issueDate())) {
            throw new IllegalArgumentException("Due date cannot be earlier than issue date");
        }
    }

    private String resolveInvoiceNumber(String requestedNumber, String currentNumber) {
        if (requestedNumber != null && !requestedNumber.isBlank()) {
            String trimmed = requestedNumber.trim();
            if (!trimmed.equals(currentNumber)
                && invoiceRepository.existsByUserIdAndInvoiceNumber(DEV_USER_ID, trimmed)) {
                throw new DataIntegrityViolationException(
                    "Invoice number '" + trimmed + "' already exists"
                );
            }
            return trimmed;
        }
        if (currentNumber != null) {
            return currentNumber;
        }
        long seq = invoiceRepository.countByUserId(DEV_USER_ID) + 1;
        String candidate = String.format("INV-%04d", seq);
        while (invoiceRepository.existsByUserIdAndInvoiceNumber(DEV_USER_ID, candidate)) {
            seq++;
            candidate = String.format("INV-%04d", seq);
        }
        return candidate;
    }

    private void populateLineItemsAndTotals(Invoice invoice, List<LineItemRequest> itemRequests) {
        BigDecimal subtotal = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        BigDecimal taxableSubtotal = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);

        for (LineItemRequest itemReq : itemRequests) {
            BigDecimal quantity = itemReq.quantity().setScale(2, RoundingMode.HALF_UP);
            BigDecimal unitPrice = itemReq.unitPrice().setScale(2, RoundingMode.HALF_UP);
            BigDecimal lineTotal = quantity.multiply(unitPrice).setScale(2, RoundingMode.HALF_UP);

            LineItem item = new LineItem();
            item.setDescription(itemReq.description().trim());
            item.setQuantity(quantity);
            item.setUnitPrice(unitPrice);
            item.setVatApplicable(itemReq.vatApplicable());
            item.setLineTotal(lineTotal);
            invoice.addLineItem(item);

            subtotal = subtotal.add(lineTotal);
            if (itemReq.vatApplicable()) {
                taxableSubtotal = taxableSubtotal.add(lineTotal);
            }
        }

        BigDecimal vatAmount = taxableSubtotal.multiply(VAT_RATE).setScale(2, RoundingMode.HALF_UP);
        BigDecimal totalAmount = subtotal.add(vatAmount).setScale(2, RoundingMode.HALF_UP);

        invoice.setSubtotal(subtotal);
        invoice.setVatAmount(vatAmount);
        invoice.setTotalAmount(totalAmount);
    }

    private InvoiceResponse toResponse(Invoice invoice) {
        List<LineItemResponse> items = invoice.getLineItems()
            .stream()
            .map(item -> new LineItemResponse(
                item.getId(),
                item.getDescription(),
                item.getQuantity(),
                item.getUnitPrice(),
                item.isVatApplicable(),
                item.getLineTotal()
            ))
            .toList();

        return new InvoiceResponse(
            invoice.getId(),
            invoice.getClient().getId(),
            invoice.getClient().getName(),
            invoice.getInvoiceNumber(),
            invoice.getStatus(),
            invoice.getIssueDate(),
            invoice.getDueDate(),
            invoice.getSubtotal(),
            invoice.getVatAmount(),
            invoice.getTotalAmount(),
            invoice.getNotes(),
            items,
            invoice.getCreatedAt(),
            invoice.getUpdatedAt()
        );
    }
}