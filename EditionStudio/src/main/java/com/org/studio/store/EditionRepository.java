package com.org.studio.store;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface EditionRepository extends JpaRepository<EditionEntity, Long> {
    Optional<EditionEntity> findBySlug(String slug);
}
