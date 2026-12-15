CREATE TABLE ai_rule_version (
    version_no BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    source_description TEXT NOT NULL,
    definition_json JSONB NOT NULL,
    drl_content TEXT NOT NULL,
    model_name VARCHAR(120) NOT NULL,
    prompt_version VARCHAR(80) NOT NULL,
    contract_version VARCHAR(40) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
