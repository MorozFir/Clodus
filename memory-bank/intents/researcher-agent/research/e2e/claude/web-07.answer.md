The largest possible SQLite database file is 4,294,967,294 pages × 65,536 bytes = 281,474,976,579,584 bytes, about 281 TB (256 TiB). Two official SQLite pages give this figure: the limits page and the file-format specification. The report below passed the validator, and every quote was checked against the fetched pages.

- **Page size matters:** with the default 4,096-byte pages the cap is about 17.5 TB. You can lower the cap with `SQLITE_MAX_PAGE_COUNT` when compiling, or with `PRAGMA max_page_count` at run time.
- **In practice:** the filesystem's file-size limit or running out of disk space usually comes first. The SQLite developers say they have never tested the 281 TB limit itself.

Two things remain open: the default page-count cap before SQLite 3.45.0, and the file-size limits of specific filesystems. The working directory had nothing about SQLite, so all findings come from sqlite.org.

```json
{
  "question": "What is the maximum size of a SQLite database file?",
  "created": "2026-10-16T15:42:00+03:00",
  "short_answer": "The theoretical maximum is 4294967294 (2^32-2) pages × 65536 bytes per page (the largest page size) = 281,474,976,579,584 bytes, which is about 281 TB or 256 TiB. With the default 4096-byte page size the cap is about 17.5 TB. SQLITE_MAX_PAGE_COUNT and PRAGMA max_page_count can lower this limit. In practice, the filesystem's maximum file size or the free disk space is usually reached first. The SQLite developers say the 281 TB bound itself has never been tested on real hardware.",
  "findings": [
    {
      "claim": "The maximum database file size is 4294967294 pages. At the largest page size of 65536 bytes this is about 2.8e+14 bytes (281 TB / 256 TiB).",
      "citations": [
        {
          "url": "https://www.sqlite.org/limits.html",
          "retrieved_at": "2026-10-16T15:41:14.463265038+03:00",
          "quote": "approximately 2.8e+14 bytes (281 terabytes, or 256 tebibytes, or"
        },
        {
          "url": "https://www.sqlite.org/limits.html",
          "retrieved_at": "2026-10-16T15:41:14.463265038+03:00",
          "quote": "The largest possible setting for SQLITE_MAX_PAGE_COUNT is 4294967294"
        }
      ],
      "confidence": "high"
    },
    {
      "claim": "The SQLite file-format specification gives the exact maximum as 4294967294 pages × 65536 bytes = 281,474,976,579,584 bytes. This matches the limits page.",
      "citations": [
        {
          "url": "https://www.sqlite.org/fileformat2.html",
          "retrieved_at": "2026-10-16T15:41:24.210153609+03:00",
          "quote": "page or 281,474,976,579,584 bytes (about 281 terabytes). Usually SQLite will"
        }
      ],
      "confidence": "high"
    },
    {
      "claim": "Page size is a power of two between 512 and 65536 bytes, so the cap depends on page size. With the default 4096-byte page and the default SQLITE_MAX_PAGE_COUNT (4294967294 since 3.45.0), the cap is about 17.5 TB.",
      "citations": [
        {
          "url": "https://www.sqlite.org/limits.html",
          "retrieved_at": "2026-10-16T15:41:14.463265038+03:00",
          "quote": "that are powers of two between 512 and 65536, inclusive. The maximum"
        },
        {
          "url": "https://www.sqlite.org/limits.html",
          "retrieved_at": "2026-10-16T15:41:14.463265038+03:00",
          "quote": "Since version 3.45.0 (2024-01-15), 4294967294 is"
        },
        {
          "url": "https://www.sqlite.org/limits.html",
          "retrieved_at": "2026-10-16T15:41:14.463265038+03:00",
          "quote": "maximum database size of about 17.5 terabytes."
        }
      ],
      "confidence": "high"
    },
    {
      "claim": "The limit can be changed at run time with PRAGMA max_page_count. If an insert would grow the file past SQLITE_MAX_PAGE_COUNT, it returns SQLITE_FULL.",
      "citations": [
        {
          "url": "https://www.sqlite.org/limits.html",
          "retrieved_at": "2026-10-16T15:41:14.463265038+03:00",
          "quote": "max_page_count PRAGMA can be used to raise or lower this"
        },
        {
          "url": "https://www.sqlite.org/limits.html",
          "retrieved_at": "2026-10-16T15:41:14.463265038+03:00",
          "quote": "database file to grow larger than this will return"
        }
      ],
      "confidence": "high"
    },
    {
      "claim": "The 281 TB upper bound has not been tested. In practice the filesystem's maximum file size is usually much smaller and is hit first. SQLite is tested to behave correctly when that limit or disk exhaustion is reached.",
      "citations": [
        {
          "url": "https://www.sqlite.org/limits.html",
          "retrieved_at": "2026-10-16T15:41:14.463265038+03:00",
          "quote": "This particular upper bound is untested since the developers do not"
        },
        {
          "url": "https://www.sqlite.org/limits.html",
          "retrieved_at": "2026-10-16T15:41:14.463265038+03:00",
          "quote": "reaches the maximum file size of the underlying filesystem (which is"
        }
      ],
      "confidence": "high"
    }
  ],
  "gaps": [
    "The default SQLITE_MAX_PAGE_COUNT before SQLite 3.45.0 was not established from a fetched source. Older builds may have a lower default cap.",
    "Concrete per-filesystem maximum file sizes (ext4, NTFS, APFS, FAT32, etc.) were not researched. These often set the real limit first."
  ],
  "contradictions": [],
  "providers": [
    "local repository (Glob/Grep)",
    "context7 (docs search)",
    "research_fetch (sqlite.org)"
  ],
  "estimated_cost": {
    "amount": 0,
    "currency": "USD"
  }
}
```
