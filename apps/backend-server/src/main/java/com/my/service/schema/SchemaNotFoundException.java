package com.my.service.schema;

public class SchemaNotFoundException extends RuntimeException {
    public SchemaNotFoundException() {
        super("No schema is associated with an active rule version");
    }
}
