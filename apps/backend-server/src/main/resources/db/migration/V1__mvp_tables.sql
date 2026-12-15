CREATE TABLE rule_version (
    version_no BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    excel_file_name VARCHAR(255) NOT NULL,
    excel_content BYTEA NOT NULL,
    drl_content TEXT NOT NULL,
    status VARCHAR(16) NOT NULL CHECK (status IN ('DRAFT', 'ACTIVE')),
    effective_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX uq_rule_version_single_active
    ON rule_version (status)
    WHERE status = 'ACTIVE';

CREATE TABLE schema_version (
    schema_version_no BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    rule_version_no BIGINT NOT NULL REFERENCES rule_version (version_no),
    schema_json JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_schema_version_rule UNIQUE (rule_version_no)
);

CREATE INDEX ix_schema_version_rule_version
    ON schema_version (rule_version_no);
