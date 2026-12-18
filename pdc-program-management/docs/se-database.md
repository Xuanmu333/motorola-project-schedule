# SE product benchmarks

Function → SE reads the normalized tabs in the SE workbook. The original matrix in
`Sheet1` remains intact. Editors can add and edit products in Industry Roadmap.
Changes are stored in the normalized tabs, never written back to the source matrix.

| Tab | One row represents | Key |
| --- | --- | --- |
| se_products | One brand/model record; its launch year is derived from launch_month | product_id |
| se_metrics | One specification label from column A, with its module, comparison type and unit | metric_key |
| se_product_specs | One nonblank original reading for a product and metric | product_id + metric_key |
| se_benchmark_members | One product's benchmark group and generation (one model per generation/group) | product_id |

On the first roadmap save, the existing two-column membership table gains a
`generation` column. That same write records each existing product's source-block
number before applying the edit. This preserves comparisons across renames, month
changes and explicit group moves. The Fields explain maintenance script recognizes
the additional field after the first save.
Brand means use only comparable numeric readings; zero is a reading. Blank
cells are absent, and N/A, compound values and error markers are preserved as
source text rather than interpreted as zero.

The Industry Roadmap tab uses only the product's brand, model name and recorded
launch month. The timeline keeps empty calendar months between launches; models
without a month appear in a separate undated column. Logos are served locally
from `public/se/brands` (Simple Icons 13.21.0); trademarks belong to their owners.

## Adding years from Sheet1

Append the new year using the same brand, model and Launch Date header rows. Keep
each benchmark group in the same column; leave an empty slot rather than shifting
the following models to the left.
List the original matrix blocks in source order (the block year is used only to
reproduce stable product IDs, never used as a substitute for launch year).
In the component comparison, a generation is one block in Sheet1 and a benchmark
lane starts as one source column. Until the first edit, the reader joins the
original brand, model, launch month and column headers in block order. Afterward
the explicit generation/group relationship is authoritative. Values
always come from se_product_specs; filtered or missing slots never shift peers.
For example, after adding a third block for 2026:

    node --experimental-strip-types scripts/stage-se-database.mjs --years=2024,2025,2026 --append-new-years

Review the counts. Repeat the command with `--apply` to append the new cohort.
The importer uses short-lived Google authorization, checks historical records,
refuses to overwrite conflicting data, and reads the results back. Newly imported
years appear in the dashboard without a code change. Reload after the one-minute
server cache expires.
