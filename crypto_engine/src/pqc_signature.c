#include "pqc_signature.h"

#include <oqs/oqs.h>

#include <stdlib.h>
#include <string.h>
#include <time.h>

static const char *resolve_signature_algorithm(const char *algorithm) {
    if (algorithm != NULL && strcmp(algorithm, OQS_SIG_alg_ml_dsa_65) == 0) {
        return OQS_SIG_alg_ml_dsa_65;
    }
    return NULL;
}

static uint64_t elapsed_us(const struct timespec *start, const struct timespec *end) {
    return (uint64_t)((end->tv_sec - start->tv_sec) * 1000000 +
                      (end->tv_nsec - start->tv_nsec) / 1000);
}

int pqc_signature_is_supported_algorithm(const char *algorithm) {
    return resolve_signature_algorithm(algorithm) != NULL;
}

int pqc_signature_generate_keypair(
    const char *algorithm,
    uint8_t **public_key,
    size_t *public_key_len,
    uint8_t **secret_key,
    size_t *secret_key_len,
    uint64_t *latency_us
) {
    const char *oqs_algorithm = resolve_signature_algorithm(algorithm);
    if (oqs_algorithm == NULL || public_key == NULL || public_key_len == NULL ||
        secret_key == NULL || secret_key_len == NULL || latency_us == NULL) {
        return -1;
    }

    *public_key = NULL;
    *secret_key = NULL;

    OQS_SIG *sig = OQS_SIG_new(oqs_algorithm);
    if (sig == NULL) {
        return -1;
    }

    uint8_t *pk = malloc(sig->length_public_key);
    uint8_t *sk = malloc(sig->length_secret_key);
    if (pk == NULL || sk == NULL) {
        free(pk);
        free(sk);
        OQS_SIG_free(sig);
        return -1;
    }

    struct timespec start;
    struct timespec end;
    clock_gettime(CLOCK_MONOTONIC, &start);
    OQS_STATUS status = OQS_SIG_keypair(sig, pk, sk);
    clock_gettime(CLOCK_MONOTONIC, &end);

    if (status != OQS_SUCCESS) {
        OQS_MEM_cleanse(sk, sig->length_secret_key);
        free(pk);
        free(sk);
        OQS_SIG_free(sig);
        return -1;
    }

    *public_key = pk;
    *public_key_len = sig->length_public_key;
    *secret_key = sk;
    *secret_key_len = sig->length_secret_key;
    *latency_us = elapsed_us(&start, &end);
    OQS_SIG_free(sig);
    return 0;
}

int pqc_signature_sign(
    const char *algorithm,
    const uint8_t *message,
    size_t message_len,
    const uint8_t *secret_key,
    size_t secret_key_len,
    uint8_t **signature,
    size_t *signature_len,
    uint64_t *latency_us
) {
    const char *oqs_algorithm = resolve_signature_algorithm(algorithm);
    if (oqs_algorithm == NULL || message == NULL || secret_key == NULL ||
        signature == NULL || signature_len == NULL || latency_us == NULL) {
        return -1;
    }

    *signature = NULL;

    OQS_SIG *sig = OQS_SIG_new(oqs_algorithm);
    if (sig == NULL || secret_key_len != sig->length_secret_key) {
        OQS_SIG_free(sig);
        return -1;
    }

    uint8_t *signature_buffer = malloc(sig->length_signature);
    if (signature_buffer == NULL) {
        OQS_SIG_free(sig);
        return -1;
    }

    size_t actual_signature_len = 0;
    struct timespec start;
    struct timespec end;
    clock_gettime(CLOCK_MONOTONIC, &start);
    OQS_STATUS status = OQS_SIG_sign(
        sig,
        signature_buffer,
        &actual_signature_len,
        message,
        message_len,
        secret_key
    );
    clock_gettime(CLOCK_MONOTONIC, &end);

    if (status != OQS_SUCCESS) {
        free(signature_buffer);
        OQS_SIG_free(sig);
        return -1;
    }

    *signature = signature_buffer;
    *signature_len = actual_signature_len;
    *latency_us = elapsed_us(&start, &end);
    OQS_SIG_free(sig);
    return 0;
}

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
) {
    const char *oqs_algorithm = resolve_signature_algorithm(algorithm);
    if (oqs_algorithm == NULL || message == NULL || signature == NULL ||
        public_key == NULL || is_valid == NULL || latency_us == NULL) {
        return -1;
    }

    OQS_SIG *sig = OQS_SIG_new(oqs_algorithm);
    if (sig == NULL || public_key_len != sig->length_public_key ||
        signature_len > sig->length_signature) {
        OQS_SIG_free(sig);
        return -1;
    }

    struct timespec start;
    struct timespec end;
    clock_gettime(CLOCK_MONOTONIC, &start);
    OQS_STATUS status = OQS_SIG_verify(
        sig,
        message,
        message_len,
        signature,
        signature_len,
        public_key
    );
    clock_gettime(CLOCK_MONOTONIC, &end);

    *is_valid = status == OQS_SUCCESS;
    *latency_us = elapsed_us(&start, &end);
    OQS_SIG_free(sig);
    return 0;
}
