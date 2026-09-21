#include "aes_gcm.h"

#include <openssl/crypto.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(void) {
    uint8_t key[AES_GCM_KEY_BYTES];
    for (size_t i = 0; i < sizeof(key); i++) {
        key[i] = (uint8_t)i;
    }

    const uint8_t plaintext[] = "Merhaba kuantum";
    const size_t plaintext_length = sizeof(plaintext) - 1;
    uint8_t nonce[AES_GCM_NONCE_BYTES];
    uint8_t tag[AES_GCM_TAG_BYTES];
    uint8_t *ciphertext = NULL;
    size_t ciphertext_length = 0;
    uint8_t *decrypted = NULL;
    size_t decrypted_length = 0;
    int result = EXIT_FAILURE;

    if (aes_gcm_encrypt(
            key,
            plaintext,
            plaintext_length,
            nonce,
            &ciphertext,
            &ciphertext_length,
            tag
        ) != 0) {
        fprintf(stderr, "AES-256-GCM sifreleme basarisiz\n");
        goto cleanup;
    }

    if (aes_gcm_decrypt(
            key,
            nonce,
            ciphertext,
            ciphertext_length,
            tag,
            &decrypted,
            &decrypted_length
        ) != 0) {
        fprintf(stderr, "AES-256-GCM sifre cozme basarisiz\n");
        goto cleanup;
    }

    if (decrypted_length != plaintext_length ||
        memcmp(decrypted, plaintext, plaintext_length) != 0) {
        fprintf(stderr, "Cozulen veri orijinal metinle eslesmedi\n");
        goto cleanup;
    }

    OPENSSL_cleanse(decrypted, decrypted_length);
    free(decrypted);
    decrypted = NULL;
    decrypted_length = 0;

    tag[0] ^= 0x01;

    if (aes_gcm_decrypt(
            key,
            nonce,
            ciphertext,
            ciphertext_length,
            tag,
            &decrypted,
            &decrypted_length
        ) == 0) {
        fprintf(stderr, "Bozuk GCM tag kabul edildi\n");
        goto cleanup;
    }

    if (decrypted != NULL || decrypted_length != 0) {
        fprintf(stderr, "Basarisiz sifre cozme veri dondurdu\n");
        goto cleanup;
    }

    printf("AES-256-GCM round-trip ve bozuk tag reddi: BASARILI\n");
    result = EXIT_SUCCESS;

cleanup:
    OPENSSL_cleanse(key, sizeof(key));
    if (decrypted != NULL) {
        OPENSSL_cleanse(decrypted, decrypted_length);
    }
    free(ciphertext);
    free(decrypted);
    return result;
}
