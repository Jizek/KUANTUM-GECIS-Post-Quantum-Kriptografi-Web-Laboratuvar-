#include "pqc_kem.h"

#include <oqs/oqs.h>

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static int test_algorithm(const char *algorithm) {
    int result = EXIT_FAILURE;
    OQS_KEM *kem = OQS_KEM_new(algorithm);
    if (kem == NULL) {
        fprintf(stderr, "%s baslatilamadi\n", algorithm);
        return result;
    }

    uint8_t *public_key = malloc(kem->length_public_key);
    uint8_t *secret_key = malloc(kem->length_secret_key);
    uint8_t *ciphertext = malloc(kem->length_ciphertext);
    uint8_t *shared_secret_enc = malloc(kem->length_shared_secret);
    uint8_t *shared_secret_dec = malloc(kem->length_shared_secret);

    if (public_key == NULL || secret_key == NULL || ciphertext == NULL ||
        shared_secret_enc == NULL || shared_secret_dec == NULL) {
        fprintf(stderr, "Test buffer'lari ayrilamadi\n");
        goto cleanup;
    }

    if (OQS_KEM_keypair(kem, public_key, secret_key) != OQS_SUCCESS) {
        fprintf(stderr, "Anahtar cifti uretilemedi\n");
        goto cleanup;
    }

    if (OQS_KEM_encaps(kem, ciphertext, shared_secret_enc, public_key) != OQS_SUCCESS) {
        fprintf(stderr, "Encapsulation basarisiz\n");
        goto cleanup;
    }

    if (OQS_KEM_decaps(kem, shared_secret_dec, ciphertext, secret_key) != OQS_SUCCESS) {
        fprintf(stderr, "Decapsulation basarisiz\n");
        goto cleanup;
    }

    if (memcmp(shared_secret_enc, shared_secret_dec, kem->length_shared_secret) != 0) {
        fprintf(stderr, "Shared secret degerleri eslesmedi\n");
        goto cleanup;
    }

    printf("%s round-trip: BASARILI\n", algorithm);
    result = EXIT_SUCCESS;

cleanup:
    if (secret_key != NULL) {
        OQS_MEM_cleanse(secret_key, kem->length_secret_key);
    }
    if (shared_secret_enc != NULL) {
        OQS_MEM_cleanse(shared_secret_enc, kem->length_shared_secret);
    }
    if (shared_secret_dec != NULL) {
        OQS_MEM_cleanse(shared_secret_dec, kem->length_shared_secret);
    }

    free(public_key);
    free(secret_key);
    free(ciphertext);
    free(shared_secret_enc);
    free(shared_secret_dec);
    OQS_KEM_free(kem);

    return result;
}

int main(void) {
    if (!pqc_is_supported_algorithm(OQS_KEM_alg_ml_kem_512) ||
        !pqc_is_supported_algorithm(OQS_KEM_alg_ml_kem_768) ||
        !pqc_is_supported_algorithm(OQS_KEM_alg_ml_kem_1024)) {
        fprintf(stderr, "ML-KEM algoritma allowlist kontrolu basarisiz\n");
        return EXIT_FAILURE;
    }

    if (test_algorithm(OQS_KEM_alg_ml_kem_512) != EXIT_SUCCESS) {
        return EXIT_FAILURE;
    }
    if (test_algorithm(OQS_KEM_alg_ml_kem_768) != EXIT_SUCCESS) {
        return EXIT_FAILURE;
    }
    if (test_algorithm(OQS_KEM_alg_ml_kem_1024) != EXIT_SUCCESS) {
        return EXIT_FAILURE;
    }
    return EXIT_SUCCESS;
}
