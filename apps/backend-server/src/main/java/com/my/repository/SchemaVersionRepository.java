package com.my.repository;

import com.my.entity.RuleVersionStatus;
import com.my.entity.SchemaVersion;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface SchemaVersionRepository extends JpaRepository<SchemaVersion, Long> {
    Optional<SchemaVersion> findFirstByRuleVersion_StatusOrderBySchemaVersionNoDesc(
            RuleVersionStatus status
    );
}
