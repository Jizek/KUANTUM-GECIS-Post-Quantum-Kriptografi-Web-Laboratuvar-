#include "aes_gcm.h"

#include <limits.h>
#include <openssl/crypto.h>
#include <openssl/evp.h>
#include <openssl/rand.h>
#include <stdlib.h>

static uint8_t *allocate_output(size_t length) {
    return malloc(length > 0 ? length : 1);
}

int aes_gcm_encrypt(
    const uint8_t key[AES_GCM_KEY_BYTES],
    const uint8_t *plaintext,
    size_t plaintext_length,
    uint8_t nonce[AES_GCM_NONCE_BYTES],
    uint8_t **ciphertext,
    size_t *ciphertext_length,
    uint8_t tag[AES_GCM_TAG_BYTES]
) {
    if (key == NULL || (plaintext == NULL && plaintext_length > 0) || nonce == NULL ||
        ciphertext == NULL || ciphertext_length == NULL || tag == NULL || plaintext_length > INT_MAX) {
        return -1;
    }

    *ciphertext = NULL;
    *ciphertext_length = 0;

    uint8_t *output = allocate_output(plaintext_length);
    EVP_CIPHER_CTX *context = EVP_CIPHER_CTX_new();
    if (output == NULL || context == NULL) {
        free(output);
        EVP_CIPHER_CTX_free(context);
        return -1;
    }

    int written = 0;
    int final_written = 0;
    int success = RAND_bytes(nonce, AES_GCM_NONCE_BYTES) == 1 &&
        EVP_EncryptInit_ex(context, EVP_aes_256_gcm(), NULL, NULL, NULL) == 1 &&
        EVP_CIPHER_CTX_ctrl(context, EVP_CTRL_GCM_SET_IVLEN, AES_GCM_NONCE_BYTES, NULL) == 1 &&
        EVP_EncryptInit_ex(context, NULL, NULL, key, nonce) == 1 &&
        EVP_EncryptUpdate(context, output, &written, plaintext, (int)plaintext_length) == 1 &&
        EVP_EncryptFinal_ex(context, output + written, &final_written) == 1 &&
        EVP_CIPHER_CTX_ctrl(context, EVP_CTRL_GCM_GET_TAG, AES_GCM_TAG_BYTES, tag) == 1;

    EVP_CIPHER_CTX_free(context);

    if (!success) {
        OPENSSL_cleanse(output, plaintext_length);
        free(output);
        return -1;
    }

    *ciphertext = output;
    *ciphertext_length = (size_t)(written + final_written);
    return 0;
}

int aes_gcm_decrypt(
    const uint8_t key[AES_GCM_KEY_BYTES],
    const uint8_t nonce[AES_GCM_NONCE_BYTES],
    const uint8_t *ciphertext,
    size_t ciphertext_length,
    const uint8_t tag[AES_GCM_TAG_BYTES],
    uint8_t **plaintext,
    size_t *plaintext_length
) {
    if (key == NULL || nonce == NULL || (ciphertext == NULL && ciphertext_length > 0) ||
        tag == NULL || plaintext == NULL || plaintext_length == NULL || ciphertext_length > INT_MAX) {
        return -1;
    }

    *plaintext = NULL;
    *plaintext_length = 0;

    uint8_t *output = allocate_output(ciphertext_length);
    EVP_CIPHER_CTX *context = EVP_CIPHER_CTX_new();
    if (output == NULL || context == NULL) {
        free(output);
        EVP_CIPHER_CTX_free(context);
        return -1;
    }

    int written = 0;
    int final_written = 0;
    int success = EVP_DecryptInit_ex(context, EVP_aes_256_gcm(), NULL, NULL, NULL) == 1 &&
        EVP_CIPHER_CTX_ctrl(context, EVP_CTRL_GCM_SET_IVLEN, AES_GCM_NONCE_BYTES, NULL) == 1 &&
        EVP_DecryptInit_ex(context, NULL, NULL, key, nonce) == 1 &&
        EVP_DecryptUpdate(context, output, &written, ciphertext, (int)ciphertext_length) == 1 &&
        EVP_CIPHER_CTX_ctrl(context, EVP_CTRL_GCM_SET_TAG, AES_GCM_TAG_BYTES, (void *)tag) == 1 &&
        EVP_DecryptFinal_ex(context, output + written, &final_written) == 1;

    EVP_CIPHER_CTX_free(context);

    if (!success) {
        OPENSSL_cleanse(output, ciphertext_length);
        free(output);
        return -1;
    }

    *plaintext = output;
    *plaintext_length = (size_t)(written + final_written);
    return 0;
}
