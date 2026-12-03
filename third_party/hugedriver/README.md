# hUGEDriver 6.1.3 — unmodified upstream release

Upstream: https://github.com/SuperDisk/hUGEDriver/releases/tag/v6.1.3

hUGEDriver.lib, hUGEDriver.h and hUGEDriver.asm are unmodified files from the pinned release. UPSTREAM-README.md includes upstream's public-domain dedication. The game links the official GBDK library in fixed ROM (bank 0); songs are independently autobanked. No custom tracker playback engine or patched driver is used.

SHA-256:

- hUGEDriver.lib: 6c0a2664f7a6277293a9c1690f888dcecb086bdb9b9b4944831285bc5f9cac89
- hUGEDriver.h: 4c7b6bbcf5696661bc45af5ddd67e75ab70a227c5c63ebdeacc5dd692f33a36e
- hUGEDriver.asm: 16870fd80f764e9d64aa098d5a7ebdc5d5d48033ca080a121a7d11c3e2e01d56

Release archive URL/hash and matching hUGETracker version are pinned in music/manifest.json. Do not replace only one half of the tracker/driver pair without conversion and emulator tests. The pinned library contributes 0x79B (1947) ROM bytes and 0x64 (100) static RAM bytes, before the game wrapper and linker/library support.
