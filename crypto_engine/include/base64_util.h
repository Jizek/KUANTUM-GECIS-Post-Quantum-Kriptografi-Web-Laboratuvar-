#ifndef BASE64_UTIL_H
#define BASE64_UTIL_H

#include <stddef.h>
#include <stdint.h>

char *base64_encode(const uint8_t *data, size_t input_length);
uint8_t *base64_decode(const char *data, size_t *output_length);

#endif
