package com.my.repository;

import com.my.entity.AiRuleVersion;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AiRuleVersionRepository extends JpaRepository<AiRuleVersion, Long> {
    List<AiRuleVersion> findAllByOrderByVersionNoDesc();
}
