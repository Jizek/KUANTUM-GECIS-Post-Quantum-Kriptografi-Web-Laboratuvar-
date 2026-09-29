#include "pqc_kem.h"
#include "base64_util.h"

#include <oqs/oqs.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

static const char B64_TABLE[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

static const char *resolve_algorithm(const char *algorithm) {
    if (algorithm == NULL) {
        return NULL;
    }
    if (strcmp(algorithm, OQS_KEM_alg_ml_kem_512) == 0) {
        return OQS_KEM_alg_ml_kem_512;
    }
    if (strcmp(algorithm, OQS_KEM_alg_ml_kem_768) == 0) {
        return OQS_KEM_alg_ml_kem_768;
    }
    if (strcmp(algorithm, OQS_KEM_alg_ml_kem_1024) == 0) {
        return OQS_KEM_alg_ml_kem_1024;
    }
    return NULL;
}

int pqc_is_supported_algorithm(const char *algorithm) {
    return resolve_algorithm(algorithm) != NULL;
}

char *base64_encode(const uint8_t *data, size_t input_length) {
    size_t output_length = 4 * ((input_length + 2) / 3);
    char *encoded = malloc(output_length + 1);
    if (!encoded) {
        return NULL;
    }

    size_t i = 0;
    size_t j = 0;

    while (i < input_length) {
        size_t remaining = input_length - i;

        uint32_t octet_a = data[i++];
        uint32_t octet_b = remaining > 1 ? data[i++] : 0;
        uint32_t octet_c = remaining > 2 ? data[i++] : 0;

        uint32_t triple = (octet_a << 16) | (octet_b << 8) | octet_c;

        encoded[j++] = B64_TABLE[(triple >> 18) & 0x3F];
        encoded[j++] = B64_TABLE[(triple >> 12) & 0x3F];
        encoded[j++] = remaining > 1 ? B64_TABLE[(triple >> 6) & 0x3F] : '=';
        encoded[j++] = remaining > 2 ? B64_TABLE[triple & 0x3F] : '=';
    }

    encoded[output_length] = '\0';
    return encoded;
}

uint8_t *base64_decode(const char *data, size_t *output_length) {
    size_t input_length = strlen(data);
    if (input_length % 4 != 0) {
        return NULL;
    }

    size_t padding = 0;
    if (input_length >= 2) {
        if (data[input_length - 1] == '=') {
            padding++;
        }
        if (data[input_length - 2] == '=') {
            padding++;
        }
    }

    *output_length = (input_length / 4) * 3 - padding;
    uint8_t *decoded = malloc(*output_length);
    if (!decoded) {
        return NULL;
    }

    int decoding_table[256];
    for (int i = 0; i < 256; i++) {
        decoding_table[i] = -1;
    }
    for (int i = 0; i < 64; i++) {
        decoding_table[(unsigned char)B64_TABLE[i]] = i;
    }

    size_t i = 0;
    size_t j = 0;

    while (i < input_length) {
        int a = decoding_table[(unsigned char)data[i++]];
        int b = decoding_table[(unsigned char)data[i++]];
        char c_char = data[i++];
        char d_char = data[i++];
        int c = (c_char == '=') ? 0 : decoding_table[(unsigned char)c_char];
        int d = (d_char == '=') ? 0 : decoding_table[(unsigned char)d_char];

        if (a < 0 || b < 0 || (c_char != '=' && c < 0) || (d_char != '=' && d < 0)) {
            free(decoded);
            return NULL;
        }

        uint32_t triple = (a << 18) | (b << 12) | (c << 6) | d;

        if (j < *output_length) {
            decoded[j++] = (triple >> 16) & 0xFF;
        }
        if (j < *output_length) {
            decoded[j++] = (triple >> 8) & 0xFF;
        }
        if (j < *output_length) {
            decoded[j++] = triple & 0xFF;
        }
    }

    return decoded;
}

int pqc_generate_keypair(const char *algorithm, char **pk_b64, char **sk_b64, uint64_t *latency_us) {
    const char *oqs_algorithm = resolve_algorithm(algorithm);
    if (!oqs_algorithm || !pk_b64 || !sk_b64 || !latency_us) {
        return -1;
    }

    OQS_KEM *kem = OQS_KEM_new(oqs_algorithm);
    if (!kem) {
        return -1;
    }

    uint8_t *public_key = malloc(kem->length_public_key);
    uint8_t *secret_key = malloc(kem->length_secret_key);
    if (!public_key || !secret_key) {
        free(public_key);
        free(secret_key);
        OQS_KEM_free(kem);
        return -1;
    }

    struct timespec start;
    struct timespec end;
    clock_gettime(CLOCK_MONOTONIC, &start);
    OQS_STATUS rc = OQS_KEM_keypair(kem, public_key, secret_key);
    clock_gettime(CLOCK_MONOTONIC, &end);

    if (rc != OQS_SUCCESS) {
        OQS_MEM_cleanse(secret_key, kem->length_secret_key);
        free(public_key);
        free(secret_key);
        OQS_KEM_free(kem);
        return -1;
    }

    *latency_us = (uint64_t)((end.tv_sec - start.tv_sec) * 1000000 + (end.tv_nsec - start.tv_nsec) / 1000);
    *pk_b64 = base64_encode(public_key, kem->length_public_key);
    *sk_b64 = base64_encode(secret_key, kem->length_secret_key);

    OQS_MEM_cleanse(secret_key, kem->length_secret_key);
    free(public_key);
    free(secret_key);
    OQS_KEM_free(kem);

    if (!*pk_b64 || !*sk_b64) {
        free(*pk_b64);
        free(*sk_b64);
        *pk_b64 = NULL;
        *sk_b64 = NULL;
        return -1;
    }

    return 0;
}

int pqc_encapsulate(
    const char *algorithm,
    const char *pk_b64,
    char **ct_b64,
    char **ss_b64,
    uint64_t *latency_us
) {
    const char *oqs_algorithm = resolve_algorithm(algorithm);
    if (!oqs_algorithm || !pk_b64 || !ct_b64 || !ss_b64 || !latency_us) {
        return -1;
    }

    size_t pk_len = 0;
    uint8_t *public_key = base64_decode(pk_b64, &pk_len);
    if (!public_key) {
        return -1;
    }

    OQS_KEM *kem = OQS_KEM_new(oqs_algorithm);
    if (!kem) {
        free(public_key);
        return -1;
    }

    if (pk_len != kem->length_public_key) {
        free(public_key);
        OQS_KEM_free(kem);
        return -1;
    }

    uint8_t *ciphertext = malloc(kem->length_ciphertext);
    uint8_t *shared_secret = malloc(kem->length_shared_secret);
    if (!ciphertext || !shared_secret) {
        free(public_key);
        free(ciphertext);
        free(shared_secret);
        OQS_KEM_free(kem);
        return -1;
    }

    struct timespec start;
    struct timespec end;
    clock_gettime(CLOCK_MONOTONIC, &start);
    OQS_STATUS rc = OQS_KEM_encaps(kem, ciphertext, shared_secret, public_key);
    clock_gettime(CLOCK_MONOTONIC, &end);

    free(public_key);

    if (rc != OQS_SUCCESS) {
        OQS_MEM_cleanse(shared_secret, kem->length_shared_secret);
        free(ciphertext);
        free(shared_secret);
        OQS_KEM_free(kem);
        return -1;
    }

    *latency_us = (uint64_t)((end.tv_sec - start.tv_sec) * 1000000 + (end.tv_nsec - start.tv_nsec) / 1000);
    *ct_b64 = base64_encode(ciphertext, kem->length_ciphertext);
    *ss_b64 = base64_encode(shared_secret, kem->length_shared_secret);

    OQS_MEM_cleanse(shared_secret, kem->length_shared_secret);
    free(ciphertext);
    free(shared_secret);
    OQS_KEM_free(kem);

    if (!*ct_b64 || !*ss_b64) {
        free(*ct_b64);
        free(*ss_b64);
        *ct_b64 = NULL;
        *ss_b64 = NULL;
        return -1;
    }

    return 0;
}

int pqc_decapsulate(
    const char *algorithm,
    const char *ct_b64,
    const char *sk_b64,
    char **ss_b64,
    uint64_t *latency_us
) {
    const char *oqs_algorithm = resolve_algorithm(algorithm);
    if (!oqs_algorithm || !ct_b64 || !sk_b64 || !ss_b64 || !latency_us) {
        return -1;
    }

    size_t ct_len = 0;
    size_t sk_len = 0;
    uint8_t *ciphertext = base64_decode(ct_b64, &ct_len);
    uint8_t *secret_key = base64_decode(sk_b64, &sk_len);
    if (!ciphertext || !secret_key) {
        free(ciphertext);
        if (secret_key) {
            OQS_MEM_cleanse(secret_key, sk_len);
            free(secret_key);
        }
        return -1;
    }

    OQS_KEM *kem = OQS_KEM_new(oqs_algorithm);
    if (!kem) {
        free(ciphertext);
        OQS_MEM_cleanse(secret_key, sk_len);
        free(secret_key);
        return -1;
    }

    if (ct_len != kem->length_ciphertext || sk_len != kem->length_secret_key) {
        free(ciphertext);
        OQS_MEM_cleanse(secret_key, sk_len);
        free(secret_key);
        OQS_KEM_free(kem);
        return -1;
    }

    uint8_t *shared_secret = malloc(kem->length_shared_secret);
    if (!shared_secret) {
        free(ciphertext);
        OQS_MEM_cleanse(secret_key, sk_len);
        free(secret_key);
        OQS_KEM_free(kem);
        return -1;
    }

    struct timespec start;
    struct timespec end;
    clock_gettime(CLOCK_MONOTONIC, &start);
    OQS_STATUS rc = OQS_KEM_decaps(kem, shared_secret, ciphertext, secret_key);
    clock_gettime(CLOCK_MONOTONIC, &end);

    free(ciphertext);
    OQS_MEM_cleanse(secret_key, sk_len);
    free(secret_key);

    if (rc != OQS_SUCCESS) {
        OQS_MEM_cleanse(shared_secret, kem->length_shared_secret);
        free(shared_secret);
        OQS_KEM_free(kem);
        return -1;
    }

    *latency_us = (uint64_t)((end.tv_sec - start.tv_sec) * 1000000 + (end.tv_nsec - start.tv_nsec) / 1000);
    *ss_b64 = base64_encode(shared_secret, kem->length_shared_secret);

    OQS_MEM_cleanse(shared_secret, kem->length_shared_secret);
    free(shared_secret);
    OQS_KEM_free(kem);

    if (!*ss_b64) {
        return -1;
    }

    return 0;
}
