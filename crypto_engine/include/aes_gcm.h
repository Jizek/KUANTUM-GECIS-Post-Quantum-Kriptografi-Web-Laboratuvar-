#ifndef AES_GCM_H
#define AES_GCM_H

#include <stddef.h>
#include <stdint.h>

#define AES_GCM_KEY_BYTES 32
#define AES_GCM_NONCE_BYTES 12
#define AES_GCM_TAG_BYTES 16

int aes_gcm_encrypt(
    const uint8_t key[AES_GCM_KEY_BYTES],
    const uint8_t *plaintext,
    size_t plaintext_length,
    uint8_t nonce[AES_GCM_NONCE_BYTES],
    uint8_t **ciphertext,
    size_t *ciphertext_length,
    uint8_t tag[AES_GCM_TAG_BYTES]
);

int aes_gcm_decrypt(
    const uint8_t key[AES_GCM_KEY_BYTES],
    const uint8_t nonce[AES_GCM_NONCE_BYTES],
    const uint8_t *ciphertext,
    size_t ciphertext_length,
    const uint8_t tag[AES_GCM_TAG_BYTES],
    uint8_t **plaintext,
    size_t *plaintext_length
);

#endif
