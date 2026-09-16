cmake_minimum_required(VERSION 3.20)
project(crypto_engine C)

set(CMAKE_C_STANDARD 11)
set(CMAKE_C_STANDARD_REQUIRED ON)

set(CMAKE_C_FLAGS_RELEASE "-O3 -Wall -Wextra")

find_package(PkgConfig QUIET)

find_path(LIBOQS_INCLUDE_DIR oqs/oqs.h PATHS /usr/local/include /usr/include)
find_library(LIBOQS_LIBRARY NAMES oqs liboqs PATHS /usr/local/lib /usr/lib)

find_path(CJSON_INCLUDE_DIR cjson/cJSON.h PATHS /usr/local/include /usr/include)
find_library(CJSON_LIBRARY NAMES cjson libcjson PATHS /usr/local/lib /usr/lib)

include_directories(
    ${PROJECT_SOURCE_DIR}/include
    ${LIBOQS_INCLUDE_DIR}
    ${CJSON_INCLUDE_DIR}
)

add_executable(crypto_engine
    src/main.c
    src/server.c
    src/pqc_kem.c
)

target_link_libraries(crypto_engine
    ${LIBOQS_LIBRARY}
    ${CJSON_LIBRARY}
)

include(CTest)

if(BUILD_TESTING)
    add_executable(mlkem_roundtrip_test
        tests/test_mlkem_roundtrip.c
    )

    target_link_libraries(mlkem_roundtrip_test
        ${LIBOQS_LIBRARY}
    )

    add_test(
        NAME mlkem_roundtrip
        COMMAND mlkem_roundtrip_test
    )
endif()
