package com.my.repository;

import com.my.entity.AiSchemaVersion;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AiSchemaVersionRepository extends JpaRepository<AiSchemaVersion, Long> {
    List<AiSchemaVersion> findAllByOrderByCreatedAtDescVersionNoDesc();
}
