# PDC website image retention

Cloud Scheduler starts the `pdc-image-retention` Cloud Run job in `asia-east1` daily at 03:15 Asia/Shanghai. It only targets the exact `cloud-run-source-deploy/pdc-program-management` package in `pdc-digital-system`. It does not remove Cloud Run revisions or change website traffic.

The 30-day clock starts when Cloud Run confirms that an image has lost its last traffic route or tagged URL, not when the registry receives it. A rollback cancels the previous clock. Unknown history is retained or given a later deadline. A service transition or unmatched audit state stops the run. Shared and still-needed image manifests are kept.

The job uses its attached `pdc-image-retention` service account; the separate `pdc-retention-timer` identity can invoke only the job. There are no service account keys. The worker can delete versions in the repository; the package restriction is also enforced in code. Do not reuse the PDC website package for independent services.

- Inspect: Cloud Run → Jobs → `pdc-image-retention` → Executions. The summary log contains the inventory, protected digests and eligible count.
- Stop future runs: pause `pdc-image-retention-daily` in Cloud Scheduler.
- Preview without removing anything: run the job with an argument override of `--preview`. Only an exact `--apply` enables deletion.
- Test the rules locally: `node --test scripts/cloud/image-retention/plan.test.mjs`.
