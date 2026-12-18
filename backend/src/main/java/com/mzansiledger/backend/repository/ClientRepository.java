package com.mzansiledger.backend.repository;

import com.mzansiledger.backend.entity.Client;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ClientRepository extends JpaRepository<Client, UUID> {

    List<Client> findAllByUserIdOrderByCreatedAtDesc(UUID userId);

    Optional<Client> findByIdAndUserId(UUID id, UUID userId);
}