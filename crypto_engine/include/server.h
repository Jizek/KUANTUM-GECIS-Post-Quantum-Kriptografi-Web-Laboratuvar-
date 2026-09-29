#ifndef SERVER_H
#define SERVER_H

#define DEFAULT_SOCKET_PATH "/tmp/pqc_engine.sock"
#define SOCKET_BUFFER_SIZE 65536
#define SIGNATURE_MAX_MESSAGE_BYTES 32768

int start_server(const char *socket_path);

#endif
