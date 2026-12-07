package com.org.studio.store;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface BuildRepository extends JpaRepository<BuildEntity, Long> {
    List<BuildEntity> findTop50ByOrderByIdDesc();
}
