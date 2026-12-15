package com.my.repository;

import com.my.entity.RuleVersion;
import com.my.entity.RuleVersionStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface RuleVersionRepository extends JpaRepository<RuleVersion, Long> {
    List<RuleVersion> findAllByStatus(RuleVersionStatus status);

    List<RuleVersion> findAllByOrderByVersionNoDesc();

    Optional<RuleVersion> findFirstByStatusOrderByVersionNoDesc(RuleVersionStatus status);
}
