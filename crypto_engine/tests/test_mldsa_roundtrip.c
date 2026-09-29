#include "pqc_signature.h"

#include <oqs/oqs.h>

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(void) {
    const char *algorithm = OQS_SIG_alg_ml_dsa_65;
    const uint8_t message[] = "ML-DSA-65 test mesaji";
    uint8_t changed_message[] = "ML-DSA-65 test mesaji";

    uint8_t *public_key = NULL;
    uint8_t *secret_key = NULL;
    uint8_t *signature = NULL;
    uint8_t *invalid_signature = NULL;
    size_t public_key_len = 0;
    size_t secret_key_len = 0;
    size_t signature_len = 0;
    uint64_t keypair_us = 0;
    uint64_t sign_us = 0;
    uint64_t verify_us = 0;
    int is_valid = 0;
    int result = EXIT_FAILURE;

    if (!pqc_signature_is_supported_algorithm(algorithm)) {
        fprintf(stderr, "ML-DSA-65 allowlist kontrolu basarisiz\n");
        goto cleanup;
    }

    if (pqc_signature_generate_keypair(
            algorithm,
            &public_key,
            &public_key_len,
            &secret_key,
            &secret_key_len,
            &keypair_us
        ) != 0) {
        fprintf(stderr, "ML-DSA-65 anahtar cifti uretilemedi\n");
        goto cleanup;
    }

    if (pqc_signature_sign(
            algorithm,
            message,
            sizeof(message) - 1,
            secret_key,
            secret_key_len - 1,
            &invalid_signature,
            &signature_len,
            &sign_us
        ) == 0 || invalid_signature != NULL) {
        fprintf(stderr, "Hatali secret key uzunlugu reddedilmedi\n");
        goto cleanup;
    }

    if (pqc_signature_sign(
            algorithm,
            message,
            sizeof(message) - 1,
            secret_key,
            secret_key_len,
            &signature,
            &signature_len,
            &sign_us
        ) != 0) {
        fprintf(stderr, "ML-DSA-65 imza uretilemedi\n");
        goto cleanup;
    }

    if (pqc_signature_verify(
            algorithm,
            message,
            sizeof(message) - 1,
            signature,
            signature_len,
            public_key,
            public_key_len,
            &is_valid,
            &verify_us
        ) != 0 || !is_valid) {
        fprintf(stderr, "Dogru mesaj icin imza dogrulanamadi\n");
        goto cleanup;
    }

    if (pqc_signature_verify(
            algorithm,
            message,
            sizeof(message) - 1,
            signature,
            signature_len,
            public_key,
            public_key_len - 1,
            &is_valid,
            &verify_us
        ) == 0) {
        fprintf(stderr, "Hatali public key uzunlugu reddedilmedi\n");
        goto cleanup;
    }

    signature[0] ^= 0x01;
    if (pqc_signature_verify(
            algorithm,
            message,
            sizeof(message) - 1,
            signature,
            signature_len,
            public_key,
            public_key_len,
            &is_valid,
            &verify_us
        ) != 0 || is_valid) {
        fprintf(stderr, "Degistirilmis imza reddedilmedi\n");
        goto cleanup;
    }
    signature[0] ^= 0x01;

    changed_message[0] = 'X';
    if (pqc_signature_verify(
            algorithm,
            changed_message,
            sizeof(changed_message) - 1,
            signature,
            signature_len,
            public_key,
            public_key_len,
            &is_valid,
            &verify_us
        ) != 0 || is_valid) {
        fprintf(stderr, "Degistirilmis mesaj reddedilmedi\n");
        goto cleanup;
    }

    printf(
        "ML-DSA-65 round-trip: BASARILI (pk=%zu, sk=%zu, signature=%zu byte)\n",
        public_key_len,
        secret_key_len,
        signature_len
    );
    result = EXIT_SUCCESS;

cleanup:
    if (secret_key != NULL) {
        OQS_MEM_cleanse(secret_key, secret_key_len);
    }
    free(public_key);
    free(secret_key);
    free(signature);
    free(invalid_signature);
    return result;
}
