package com.mzansiledger.backend.service;

import com.mzansiledger.backend.dto.ClientRequest;
import com.mzansiledger.backend.dto.ClientResponse;
import com.mzansiledger.backend.entity.Client;
import com.mzansiledger.backend.entity.User;
import com.mzansiledger.backend.repository.ClientRepository;
import com.mzansiledger.backend.repository.InvoiceRepository;
import com.mzansiledger.backend.repository.UserRepository;
import jakarta.persistence.EntityNotFoundException;
import java.util.List;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ClientService {

    public static final UUID DEV_USER_ID = UUID.fromString("00000000-0000-0000-0000-000000000001");

    private final ClientRepository clientRepository;
    private final UserRepository userRepository;
    private final InvoiceRepository invoiceRepository;

    public ClientService(
        ClientRepository clientRepository,
        UserRepository userRepository,
        InvoiceRepository invoiceRepository
    ) {
        this.clientRepository = clientRepository;
        this.userRepository = userRepository;
        this.invoiceRepository = invoiceRepository;
    }

    @Transactional(readOnly = true)
    public List<ClientResponse> getAllClients() {
        return clientRepository.findAllByUserIdOrderByCreatedAtDesc(DEV_USER_ID)
            .stream()
            .map(this::toResponse)
            .toList();
    }

    @Transactional(readOnly = true)
    public ClientResponse getClientById(UUID id) {
        Client client = clientRepository.findByIdAndUserId(id, DEV_USER_ID)
            .orElseThrow(() -> new EntityNotFoundException("Client not found with id: " + id));
        return toResponse(client);
    }

    @Transactional
    public ClientResponse createClient(ClientRequest request) {
        User devUser = userRepository.findById(DEV_USER_ID)
            .orElseThrow(() -> new EntityNotFoundException("Seeded dev user not found"));

        Client client = new Client();
        client.setUser(devUser);
        applyRequest(client, request);

        Client saved = clientRepository.save(client);
        return toResponse(saved);
    }

    @Transactional
    public ClientResponse updateClient(UUID id, ClientRequest request) {
        Client client = clientRepository.findByIdAndUserId(id, DEV_USER_ID)
            .orElseThrow(() -> new EntityNotFoundException("Client not found with id: " + id));

        applyRequest(client, request);
        Client saved = clientRepository.save(client);
        return toResponse(saved);
    }

    @Transactional
    public void deleteClient(UUID id) {
        Client client = clientRepository.findByIdAndUserId(id, DEV_USER_ID)
            .orElseThrow(() -> new EntityNotFoundException("Client not found with id: " + id));

        if (invoiceRepository.existsByClientIdAndUserId(id, DEV_USER_ID)) {
            throw new DataIntegrityViolationException("Cannot delete client with existing invoices");
        }

        clientRepository.delete(client);
    }

    private void applyRequest(Client client, ClientRequest request) {
        client.setName(request.name().trim());
        client.setEmail(request.email() != null && !request.email().isBlank() ? request.email().trim() : null);
        client.setPhone(request.phone() != null && !request.phone().isBlank() ? request.phone().trim() : null);
        client.setAddress(request.address() != null && !request.address().isBlank() ? request.address().trim() : null);
        client.setVatNumber(request.vatNumber() != null && !request.vatNumber().isBlank() ? request.vatNumber().trim() : null);
    }

    private ClientResponse toResponse(Client client) {
        return new ClientResponse(
            client.getId(),
            client.getName(),
            client.getEmail(),
            client.getPhone(),
            client.getAddress(),
            client.getVatNumber(),
            client.getCreatedAt()
        );
    }
}