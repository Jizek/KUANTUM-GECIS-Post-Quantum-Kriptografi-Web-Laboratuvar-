#ifndef PQC_KEM_H
#define PQC_KEM_H

#include <stddef.h>
#include <stdint.h>

#define PQC_DEFAULT_ALGORITHM "ML-KEM-768"

int pqc_is_supported_algorithm(const char *algorithm);
int pqc_generate_keypair(const char *algorithm, char **pk_b64, char **sk_b64, uint64_t *latency_us);
int pqc_encapsulate(
    const char *algorithm,
    const char *pk_b64,
    char **ct_b64,
    char **ss_b64,
    uint64_t *latency_us
);
int pqc_decapsulate(
    const char *algorithm,
    const char *ct_b64,
    const char *sk_b64,
    char **ss_b64,
    uint64_t *latency_us
);

#endif
