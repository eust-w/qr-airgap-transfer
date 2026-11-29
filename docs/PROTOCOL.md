# Wire format

Each QR code in the video carries exactly one UTF-8 text record:

```
QR1|<index>/<total>|<crc32>|<base64 chunk>
```

| Field      | Meaning                                                             |
|------------|--------------------------------------------------------------------|
| `QR1`      | Magic / version tag.                                                |
| `index`    | 1-based chunk number, zero-padded to the width of `total`.         |
| `total`    | Number of chunks the whole file was split into.                    |
| `crc32`    | CRC-32 of the raw (pre-base64) chunk bytes, 8 lowercase hex digits. |
| `base64`   | The chunk itself, standard Base64.                                  |

## Why it survives a camera

- **CRC-32 per chunk.** A misread frame almost always fails its CRC, so it is
  dropped instead of corrupting the output. Only chunks that pass are kept.
- **Index / total.** The decoder reassembles strictly by index, so frame order,
  dropped frames and duplicate reads do not matter.
- **Repetition.** The encoder shows every chunk more than once (`--loops`). A
  chunk missed on one pass is usually caught on another. If some are still
  missing, film a second pass and decode all recordings together.
- **End-to-end SHA-256.** The encoder prints the original file's SHA-256; pass
  it to `decode --sha256` to prove the rebuilt file is bit-for-bit identical.

No data ever leaves the sending machine over a network — only light from the
screen into a camera lens.
