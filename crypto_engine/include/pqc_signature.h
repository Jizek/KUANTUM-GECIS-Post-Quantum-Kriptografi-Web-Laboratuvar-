#ifndef PQC_SIGNATURE_H
#define PQC_SIGNATURE_H

#include <stddef.h>
#include <stdint.h>

#define PQC_DEFAULT_SIGNATURE_ALGORITHM "ML-DSA-65"

int pqc_signature_is_supported_algorithm(const char *algorithm);

int pqc_signature_generate_keypair(
    const char *algorithm,
    uint8_t **public_key,
    size_t *public_key_len,
    uint8_t **secret_key,
    size_t *secret_key_len,
    uint64_t *latency_us
);

int pqc_signature_sign(
    const char *algorithm,
    const uint8_t *message,
    size_t message_len,
    const uint8_t *secret_key,
    size_t secret_key_len,
    uint8_t **signature,
    size_t *signature_len,
    uint64_t *latency_us
);

int pqc_signature_verify(
    const char *algorithm,
    const uint8_t *message,
    size_t message_len,
    const uint8_t *signature,
    size_t signature_len,
    const uint8_t *public_key,
    size_t public_key_len,
    int *is_valid,
    uint64_t *latency_us
);

#endif
