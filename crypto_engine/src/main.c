#include "server.h"

int main(int argc, char *argv[]) {
    const char *socket_path = DEFAULT_SOCKET_PATH;
    if (argc > 1) {
        socket_path = argv[1];
    }
    return start_server(socket_path);
}
