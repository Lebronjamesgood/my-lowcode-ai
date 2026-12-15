CREATE TABLE ai_schema_version (
    version_no BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    title VARCHAR(120) NOT NULL,
    schema_json JSONB NOT NULL,
    model_name VARCHAR(120) NOT NULL,
    prompt_version VARCHAR(80) NOT NULL,
    contract_version VARCHAR(40) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX ix_ai_schema_version_created_at
    ON ai_schema_version (created_at DESC, version_no DESC);
