# Portal security crawl parts

One file per feature, `<feature>.ts`, exporting `crawl: CrawlPart` (see `../portal-helpers.ts`): the feature's portal GET paths, its by-id paths that must be 404 for another client, extra ids, and internal data marked `INTERNAL-ONLY`. `portal-security.test.ts` picks every file up on its own.
