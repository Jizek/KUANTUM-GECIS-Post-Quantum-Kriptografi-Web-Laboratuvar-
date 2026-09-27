#include "server.h"
#include "aes_gcm.h"
#include "base64_util.h"
#include "pqc_kem.h"
#include "pqc_signature.h"

#include <cjson/cJSON.h>
#include <errno.h>
#include <openssl/crypto.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/un.h>
#include <unistd.h>

static volatile sig_atomic_t g_running = 1;
static const char *g_socket_path = NULL;

static void handle_signal(int sig) {
    (void)sig;
    g_running = 0;
    if (g_socket_path) {
        unlink(g_socket_path);
    }
}

static void send_json_response(int client_fd, cJSON *response) {
    char *rendered = cJSON_PrintUnformatted(response);
    if (rendered) {
        size_t len = strlen(rendered);
        send(client_fd, rendered, len, 0);
        send(client_fd, "\n", 1, 0);
        free(rendered);
    }
}

static void send_error_response(int client_fd, const char *message) {
    cJSON *resp = cJSON_CreateObject();
    cJSON_AddStringToObject(resp, "status", "error");
    cJSON_AddStringToObject(resp, "error_message", message);
    send_json_response(client_fd, resp);
    cJSON_Delete(resp);
}

static void handle_encrypt(int client_fd, cJSON *req) {
    cJSON *pt_item = cJSON_GetObjectItemCaseSensitive(req, "plaintext_b64");
    cJSON *key_item = cJSON_GetObjectItemCaseSensitive(req, "key_b64");

    if (!pt_item || !cJSON_IsString(pt_item) || !pt_item->valuestring ||
        !key_item || !cJSON_IsString(key_item) || !key_item->valuestring) {
        send_error_response(client_fd, "missing plaintext_b64 or key_b64 for encrypt");
        return;
    }

    size_t key_len = 0;
    uint8_t *key = base64_decode(key_item->valuestring, &key_len);
    if (!key) {
        send_error_response(client_fd, "invalid base64 key");
        return;
    }
    if (key_len != AES_GCM_KEY_BYTES) {
        OPENSSL_cleanse(key, key_len);
        free(key);
        send_error_response(client_fd, "key must be 32 bytes for AES-256-GCM");
        return;
    }

    size_t pt_len = 0;
    uint8_t *plaintext = base64_decode(pt_item->valuestring, &pt_len);
    if (!plaintext) {
        OPENSSL_cleanse(key, key_len);
        free(key);
        send_error_response(client_fd, "invalid base64 plaintext");
        return;
    }

    uint8_t nonce[AES_GCM_NONCE_BYTES];
    uint8_t tag[AES_GCM_TAG_BYTES];
    uint8_t *ciphertext = NULL;
    size_t ct_len = 0;

    int rc = aes_gcm_encrypt(key, plaintext, pt_len, nonce, &ciphertext, &ct_len, tag);

    OPENSSL_cleanse(key, key_len);
    free(key);
    free(plaintext);

    if (rc != 0) {
        send_error_response(client_fd, "AES-GCM encryption failed");
        return;
    }

    char *ct_b64 = base64_encode(ciphertext, ct_len);
    char *nonce_b64 = base64_encode(nonce, AES_GCM_NONCE_BYTES);
    char *tag_b64 = base64_encode(tag, AES_GCM_TAG_BYTES);

    free(ciphertext);

    if (!ct_b64 || !nonce_b64 || !tag_b64) {
        free(ct_b64);
        free(nonce_b64);
        free(tag_b64);
        send_error_response(client_fd, "base64 encoding failed");
        return;
    }

    cJSON *resp = cJSON_CreateObject();
    cJSON_AddStringToObject(resp, "status", "ok");
    cJSON_AddStringToObject(resp, "ciphertext_b64", ct_b64);
    cJSON_AddStringToObject(resp, "nonce_b64", nonce_b64);
    cJSON_AddStringToObject(resp, "tag_b64", tag_b64);

    send_json_response(client_fd, resp);

    free(ct_b64);
    free(nonce_b64);
    free(tag_b64);
    cJSON_Delete(resp);
}

static void handle_decrypt(int client_fd, cJSON *req) {
    cJSON *ct_item = cJSON_GetObjectItemCaseSensitive(req, "ciphertext_b64");
    cJSON *nonce_item = cJSON_GetObjectItemCaseSensitive(req, "nonce_b64");
    cJSON *tag_item = cJSON_GetObjectItemCaseSensitive(req, "tag_b64");
    cJSON *key_item = cJSON_GetObjectItemCaseSensitive(req, "key_b64");

    if (!ct_item || !cJSON_IsString(ct_item) || !ct_item->valuestring ||
        !nonce_item || !cJSON_IsString(nonce_item) || !nonce_item->valuestring ||
        !tag_item || !cJSON_IsString(tag_item) || !tag_item->valuestring ||
        !key_item || !cJSON_IsString(key_item) || !key_item->valuestring) {
        send_error_response(client_fd, "missing ciphertext_b64, nonce_b64, tag_b64, or key_b64 for decrypt");
        return;
    }

    size_t key_len = 0;
    uint8_t *key = base64_decode(key_item->valuestring, &key_len);
    if (!key) {
        send_error_response(client_fd, "invalid base64 key");
        return;
    }
    if (key_len != AES_GCM_KEY_BYTES) {
        OPENSSL_cleanse(key, key_len);
        free(key);
        send_error_response(client_fd, "key must be 32 bytes for AES-256-GCM");
        return;
    }

    size_t nonce_len = 0;
    uint8_t *nonce = base64_decode(nonce_item->valuestring, &nonce_len);
    if (!nonce || nonce_len != AES_GCM_NONCE_BYTES) {
        free(nonce);
        OPENSSL_cleanse(key, key_len);
        free(key);
        send_error_response(client_fd, "nonce must be 12 bytes");
        return;
    }

    size_t tag_len = 0;
    uint8_t *tag = base64_decode(tag_item->valuestring, &tag_len);
    if (!tag || tag_len != AES_GCM_TAG_BYTES) {
        free(tag);
        free(nonce);
        OPENSSL_cleanse(key, key_len);
        free(key);
        send_error_response(client_fd, "tag must be 16 bytes");
        return;
    }

    size_t ct_len = 0;
    uint8_t *ciphertext = base64_decode(ct_item->valuestring, &ct_len);
    if (!ciphertext) {
        free(tag);
        free(nonce);
        OPENSSL_cleanse(key, key_len);
        free(key);
        send_error_response(client_fd, "invalid base64 ciphertext");
        return;
    }

    uint8_t *plaintext = NULL;
    size_t pt_len = 0;

    int rc = aes_gcm_decrypt(key, nonce, ciphertext, ct_len, tag, &plaintext, &pt_len);

    OPENSSL_cleanse(key, key_len);
    free(key);
    free(nonce);
    free(tag);
    free(ciphertext);

    if (rc != 0) {
        send_error_response(client_fd, "AES-GCM decryption failed");
        return;
    }

    char *pt_b64 = base64_encode(plaintext, pt_len);
    OPENSSL_cleanse(plaintext, pt_len);
    free(plaintext);

    if (!pt_b64) {
        send_error_response(client_fd, "base64 encoding failed");
        return;
    }

    cJSON *resp = cJSON_CreateObject();
    cJSON_AddStringToObject(resp, "status", "ok");
    cJSON_AddStringToObject(resp, "plaintext_b64", pt_b64);

    send_json_response(client_fd, resp);

    free(pt_b64);
    cJSON_Delete(resp);
}

static void handle_signature_keypair(int client_fd, const char *algorithm) {
    uint8_t *public_key = NULL;
    uint8_t *secret_key = NULL;
    size_t public_key_len = 0;
    size_t secret_key_len = 0;
    uint64_t latency = 0;

    if (pqc_signature_generate_keypair(
            algorithm,
            &public_key,
            &public_key_len,
            &secret_key,
            &secret_key_len,
            &latency
        ) != 0) {
        send_error_response(client_fd, "signature keypair generation failed");
        return;
    }

    char *pk_b64 = base64_encode(public_key, public_key_len);
    char *sk_b64 = base64_encode(secret_key, secret_key_len);

    free(public_key);
    OPENSSL_cleanse(secret_key, secret_key_len);
    free(secret_key);

    if (pk_b64 == NULL || sk_b64 == NULL) {
        free(pk_b64);
        if (sk_b64 != NULL) {
            OPENSSL_cleanse(sk_b64, strlen(sk_b64));
            free(sk_b64);
        }
        send_error_response(client_fd, "base64 encoding failed");
        return;
    }

    cJSON *resp = cJSON_CreateObject();
    cJSON_AddStringToObject(resp, "status", "ok");
    cJSON_AddStringToObject(resp, "algorithm", algorithm);
    cJSON_AddStringToObject(resp, "public_key", pk_b64);
    cJSON_AddStringToObject(resp, "secret_key", sk_b64);
    cJSON_AddNumberToObject(resp, "execution_time_us", (double)latency);

    send_json_response(client_fd, resp);

    free(pk_b64);
    OPENSSL_cleanse(sk_b64, strlen(sk_b64));
    free(sk_b64);
    cJSON *secret_key_item = cJSON_GetObjectItemCaseSensitive(resp, "secret_key");
    if (secret_key_item != NULL && cJSON_IsString(secret_key_item) &&
        secret_key_item->valuestring != NULL) {
        OPENSSL_cleanse(secret_key_item->valuestring, strlen(secret_key_item->valuestring));
    }
    cJSON_Delete(resp);
}

static void handle_sign(int client_fd, cJSON *req, const char *algorithm) {
    cJSON *message_item = cJSON_GetObjectItemCaseSensitive(req, "message_b64");
    cJSON *secret_key_item = cJSON_GetObjectItemCaseSensitive(req, "secret_key");

    if (message_item == NULL || !cJSON_IsString(message_item) ||
        message_item->valuestring == NULL || secret_key_item == NULL ||
        !cJSON_IsString(secret_key_item) || secret_key_item->valuestring == NULL) {
        send_error_response(client_fd, "missing message_b64 or secret_key for signing");
        return;
    }

    size_t message_len = 0;
    size_t secret_key_len = 0;
    uint8_t *message = base64_decode(message_item->valuestring, &message_len);
    uint8_t *secret_key = base64_decode(secret_key_item->valuestring, &secret_key_len);

    if (message == NULL || secret_key == NULL) {
        free(message);
        if (secret_key != NULL) {
            OPENSSL_cleanse(secret_key, secret_key_len);
            free(secret_key);
        }
        send_error_response(client_fd, "invalid base64 message or secret_key");
        return;
    }

    if (message_len == 0 || message_len > SIGNATURE_MAX_MESSAGE_BYTES) {
        free(message);
        OPENSSL_cleanse(secret_key, secret_key_len);
        free(secret_key);
        send_error_response(client_fd, "message must be between 1 and 32768 bytes");
        return;
    }

    uint8_t *signature = NULL;
    size_t signature_len = 0;
    uint64_t latency = 0;
    int result = pqc_signature_sign(
        algorithm,
        message,
        message_len,
        secret_key,
        secret_key_len,
        &signature,
        &signature_len,
        &latency
    );

    free(message);
    OPENSSL_cleanse(secret_key, secret_key_len);
    free(secret_key);

    if (result != 0) {
        send_error_response(client_fd, "signature generation failed");
        return;
    }

    char *signature_b64 = base64_encode(signature, signature_len);
    free(signature);

    if (signature_b64 == NULL) {
        send_error_response(client_fd, "base64 encoding failed");
        return;
    }

    cJSON *resp = cJSON_CreateObject();
    cJSON_AddStringToObject(resp, "status", "ok");
    cJSON_AddStringToObject(resp, "algorithm", algorithm);
    cJSON_AddStringToObject(resp, "signature", signature_b64);
    cJSON_AddNumberToObject(resp, "execution_time_us", (double)latency);

    send_json_response(client_fd, resp);

    free(signature_b64);
    cJSON_Delete(resp);
}

static void handle_verify(int client_fd, cJSON *req, const char *algorithm) {
    cJSON *message_item = cJSON_GetObjectItemCaseSensitive(req, "message_b64");
    cJSON *signature_item = cJSON_GetObjectItemCaseSensitive(req, "signature");
    cJSON *public_key_item = cJSON_GetObjectItemCaseSensitive(req, "public_key");

    if (message_item == NULL || !cJSON_IsString(message_item) ||
        message_item->valuestring == NULL || signature_item == NULL ||
        !cJSON_IsString(signature_item) || signature_item->valuestring == NULL ||
        public_key_item == NULL || !cJSON_IsString(public_key_item) ||
        public_key_item->valuestring == NULL) {
        send_error_response(client_fd, "missing message_b64, signature, or public_key for verification");
        return;
    }

    size_t message_len = 0;
    size_t signature_len = 0;
    size_t public_key_len = 0;
    uint8_t *message = base64_decode(message_item->valuestring, &message_len);
    uint8_t *signature = base64_decode(signature_item->valuestring, &signature_len);
    uint8_t *public_key = base64_decode(public_key_item->valuestring, &public_key_len);

    if (message == NULL || signature == NULL || public_key == NULL) {
        free(message);
        free(signature);
        free(public_key);
        send_error_response(client_fd, "invalid base64 message, signature, or public_key");
        return;
    }

    if (message_len == 0 || message_len > SIGNATURE_MAX_MESSAGE_BYTES) {
        free(message);
        free(signature);
        free(public_key);
        send_error_response(client_fd, "message must be between 1 and 32768 bytes");
        return;
    }

    int is_valid = 0;
    uint64_t latency = 0;
    int result = pqc_signature_verify(
        algorithm,
        message,
        message_len,
        signature,
        signature_len,
        public_key,
        public_key_len,
        &is_valid,
        &latency
    );

    free(message);
    free(signature);
    free(public_key);

    if (result != 0) {
        send_error_response(client_fd, "signature verification failed");
        return;
    }

    cJSON *resp = cJSON_CreateObject();
    cJSON_AddStringToObject(resp, "status", "ok");
    cJSON_AddStringToObject(resp, "algorithm", algorithm);
    cJSON_AddBoolToObject(resp, "valid", is_valid);
    cJSON_AddNumberToObject(resp, "execution_time_us", (double)latency);

    send_json_response(client_fd, resp);
    cJSON_Delete(resp);
}

static void process_request(int client_fd, const char *raw_json) {
    cJSON *req = cJSON_Parse(raw_json);
    if (!req) {
        send_error_response(client_fd, "invalid JSON payload");
        return;
    }

    cJSON *op_item = cJSON_GetObjectItemCaseSensitive(req, "op");
    if (!op_item || !cJSON_IsString(op_item) || !op_item->valuestring) {
        send_error_response(client_fd, "missing or invalid 'op' field");
        cJSON_Delete(req);
        return;
    }

    const char *op = op_item->valuestring;
    int is_signature_operation = strcmp(op, "signature_keypair") == 0 ||
                                 strcmp(op, "sign") == 0 ||
                                 strcmp(op, "verify") == 0;
    const char *algorithm = is_signature_operation
        ? PQC_DEFAULT_SIGNATURE_ALGORITHM
        : PQC_DEFAULT_ALGORITHM;

    /* encrypt / decrypt ops do not require the "algorithm" field */
    if (strcmp(op, "encrypt") != 0 && strcmp(op, "decrypt") != 0) {
        cJSON *alg_item = cJSON_GetObjectItemCaseSensitive(req, "algorithm");
        if (alg_item && cJSON_IsString(alg_item) && alg_item->valuestring) {
            algorithm = alg_item->valuestring;
        }
        int is_supported = is_signature_operation
            ? pqc_signature_is_supported_algorithm(algorithm)
            : pqc_is_supported_algorithm(algorithm);
        if (!is_supported) {
            send_error_response(client_fd, "unsupported algorithm");
            cJSON_Delete(req);
            return;
        }
    }

    if (strcmp(op, "signature_keypair") == 0) {
        handle_signature_keypair(client_fd, algorithm);
    } else if (strcmp(op, "sign") == 0) {
        handle_sign(client_fd, req, algorithm);
    } else if (strcmp(op, "verify") == 0) {
        handle_verify(client_fd, req, algorithm);
    } else if (strcmp(op, "keypair") == 0) {
        char *pk_b64 = NULL;
        char *sk_b64 = NULL;
        uint64_t latency = 0;

        if (pqc_generate_keypair(algorithm, &pk_b64, &sk_b64, &latency) != 0) {
            send_error_response(client_fd, "keypair generation failed");
            cJSON_Delete(req);
            return;
        }

        cJSON *resp = cJSON_CreateObject();
        cJSON_AddStringToObject(resp, "status", "ok");
        cJSON_AddStringToObject(resp, "algorithm", algorithm);
        cJSON_AddStringToObject(resp, "public_key", pk_b64);
        cJSON_AddStringToObject(resp, "secret_key", sk_b64);
        cJSON_AddNumberToObject(resp, "execution_time_us", (double)latency);

        send_json_response(client_fd, resp);

        free(pk_b64);
        free(sk_b64);
        cJSON_Delete(resp);
    } else if (strcmp(op, "encapsulate") == 0) {
        cJSON *pk_item = cJSON_GetObjectItemCaseSensitive(req, "public_key");
        if (!pk_item || !cJSON_IsString(pk_item) || !pk_item->valuestring) {
            send_error_response(client_fd, "missing public_key for encapsulation");
            cJSON_Delete(req);
            return;
        }

        char *ct_b64 = NULL;
        char *ss_b64 = NULL;
        uint64_t latency = 0;

        if (pqc_encapsulate(algorithm, pk_item->valuestring, &ct_b64, &ss_b64, &latency) != 0) {
            send_error_response(client_fd, "encapsulation failed");
            cJSON_Delete(req);
            return;
        }

        cJSON *resp = cJSON_CreateObject();
        cJSON_AddStringToObject(resp, "status", "ok");
        cJSON_AddStringToObject(resp, "algorithm", algorithm);
        cJSON_AddStringToObject(resp, "ciphertext", ct_b64);
        cJSON_AddStringToObject(resp, "shared_secret", ss_b64);
        cJSON_AddNumberToObject(resp, "execution_time_us", (double)latency);

        send_json_response(client_fd, resp);

        free(ct_b64);
        free(ss_b64);
        cJSON_Delete(resp);
    } else if (strcmp(op, "decapsulate") == 0) {
        cJSON *ct_item = cJSON_GetObjectItemCaseSensitive(req, "ciphertext");
        cJSON *sk_item = cJSON_GetObjectItemCaseSensitive(req, "secret_key");

        if (!ct_item || !cJSON_IsString(ct_item) || !ct_item->valuestring ||
            !sk_item || !cJSON_IsString(sk_item) || !sk_item->valuestring) {
            send_error_response(client_fd, "missing ciphertext or secret_key for decapsulation");
            cJSON_Delete(req);
            return;
        }

        char *ss_b64 = NULL;
        uint64_t latency = 0;

        if (pqc_decapsulate(algorithm, ct_item->valuestring, sk_item->valuestring, &ss_b64, &latency) != 0) {
            send_error_response(client_fd, "decapsulation failed");
            cJSON_Delete(req);
            return;
        }

        cJSON *resp = cJSON_CreateObject();
        cJSON_AddStringToObject(resp, "status", "ok");
        cJSON_AddStringToObject(resp, "algorithm", algorithm);
        cJSON_AddStringToObject(resp, "shared_secret", ss_b64);
        cJSON_AddNumberToObject(resp, "execution_time_us", (double)latency);

        send_json_response(client_fd, resp);

        free(ss_b64);
        cJSON_Delete(resp);
    } else if (strcmp(op, "encrypt") == 0) {
        handle_encrypt(client_fd, req);
    } else if (strcmp(op, "decrypt") == 0) {
        handle_decrypt(client_fd, req);
    } else {
        send_error_response(client_fd, "unknown operation");
    }

    cJSON_Delete(req);
}

static void handle_client(int client_fd) {
    char buffer[SOCKET_BUFFER_SIZE];
    size_t total_read = 0;

    while (g_running) {
        ssize_t bytes_read = recv(client_fd, buffer + total_read, sizeof(buffer) - total_read - 1, 0);
        if (bytes_read <= 0) {
            break;
        }

        total_read += (size_t)bytes_read;
        buffer[total_read] = '\0';

        char *newline_pos = strchr(buffer, '\n');
        while (newline_pos != NULL) {
            *newline_pos = '\0';
            if (strlen(buffer) > 0) {
                process_request(client_fd, buffer);
            }

            size_t processed_len = (size_t)(newline_pos - buffer) + 1;
            size_t remaining = total_read - processed_len;
            memmove(buffer, newline_pos + 1, remaining);
            total_read = remaining;
            buffer[total_read] = '\0';

            newline_pos = strchr(buffer, '\n');
        }
    }

    close(client_fd);
}

int start_server(const char *socket_path) {
    g_socket_path = socket_path;

    struct sigaction sa;
    memset(&sa, 0, sizeof(sa));
    sa.sa_handler = handle_signal;
    sigaction(SIGINT, &sa, NULL);
    sigaction(SIGTERM, &sa, NULL);

    unlink(socket_path);

    int server_fd = socket(AF_UNIX, SOCK_STREAM, 0);
    if (server_fd < 0) {
        perror("socket");
        return -1;
    }

    struct sockaddr_un addr;
    memset(&addr, 0, sizeof(addr));
    addr.sun_family = AF_UNIX;
    strncpy(addr.sun_path, socket_path, sizeof(addr.sun_path) - 1);

    if (bind(server_fd, (struct sockaddr *)&addr, sizeof(addr)) < 0) {
        perror("bind");
        close(server_fd);
        return -1;
    }

    if (listen(server_fd, 128) < 0) {
        perror("listen");
        close(server_fd);
        unlink(socket_path);
        return -1;
    }

    while (g_running) {
        int client_fd = accept(server_fd, NULL, NULL);
        if (client_fd < 0) {
            if (!g_running || errno == EINTR) {
                break;
            }
            perror("accept");
            continue;
        }

        handle_client(client_fd);
    }

    close(server_fd);
    unlink(socket_path);
    return 0;
}
