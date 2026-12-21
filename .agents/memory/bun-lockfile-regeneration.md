---
name: Regenerating backup Bun locks
description: Keep npm and Bun lockfiles aligned in the migration backup and verify exact resolved versions.
---

When updating dependencies in the migration backup, update both its npm and Bun lockfiles. A clean Bun audit can still coexist with stale vulnerable package records in an existing `bun.lock`. Regenerate the Bun lockfile from the updated manifest and verify that no listed vulnerable package-version pair remains in either lockfile.

**Why:** In this repository, Bun's existing lock retained vulnerable records after dependency updates and an empty audit result; rebuilding the lock removed the stale records.

**How to apply:** Check both lockfiles after each backup dependency update. Treat audit output and exact lockfile version scans as separate verification steps.
