# Product Status: saved project to the Deck folder

A successful Product Status save enqueues its Roadmap project ID in Cloud Tasks. The existing authenticated Cloud Run worker appends a RAW row (project_id, requested_at) to `deck_sync_pending` in the PDC database using the runtime identity. A failed append returns 503 for retry. No private script invocation, OAuth client secret, personal refresh token or service-account key is needed for this integration.

Update the bundled `Model.js` and `DeckQueue.gs` in the existing whole-deck Apps Script project, keeping the current `syncSavedProject` writer and template. The original owner can run `installDeckQueue` to create/validate the queue and install one ten-minute timer. An existing `processPendingDecks` timer migrates itself on its next tick, including when the queue is empty. Only superseded Deck queue/full-folder timers belonging to that owner are removed. No web app is required.

The HW table shows main POR, one POR-date row per additional configuration, then main CWV and Gap. The first visible SW group follows at the same width, omitting stages without POR and stopping after Wave 1 CF/LE/TA for Phone. Both tables use 6 pt text and 0.15 inch rows (including headers), with 0.15 inch between tables. If no SW stages qualify, the SW table and its gap are omitted. The Executive Summary and heatmaps start below the last table.

The timer reads a snapshot, groups saves by project and calls the original writer once per group. Only successful snapshot rows are removed, so saves arriving during a write and failed writes remain for subsequent runs. A retry after an interrupted acknowledgement is safe: the writer compares the rendered content hash and reuses the managed file. The pending tab is internal: do not manually sort, delete or edit rows. The target remains folder `18iovzt5NnK6Hq9Bzrmv57gESVtoLw9PD`.

For rollout, verify the timer is installed as the original owner before promoting the new worker. On an approved test project verify an actual Product Status save, Cloud Tasks delivery, queue consumption, and the created/updated file in that folder. An empty queue alone does not establish successful delivery.
