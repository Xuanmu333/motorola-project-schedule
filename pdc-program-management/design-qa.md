# Design QA — Multi-page Access Request

- source visual truth path: `/var/folders/sv/gnv4f34n27sg8k8kq7g_t3dh0000gn/T/codex-clipboard-6818e107-9e02-4a5f-90a7-1bbb49bde734.png` plus the existing PDC Request Access modal
- implementation screenshot path: `design-qa-assets/access-request-multi-page-final.png`
- viewport: 1280 × 720 CSS px
- source pixels: 764 × 230 focused crop; implementation pixels: 1280 × 720 full view
- CSS size: 1280 × 720, device scale factor: 1; the source is a focused problem crop, so density normalization is not applicable
- state: Schedule View, Roadmap Edit, and ME View selected simultaneously

## Full-view comparison evidence

The rejected one-page/two-select pattern has been removed. The replacement keeps the existing centered white modal and PDC visual language while presenting Database, Function, and Toolbox as three compact permission groups. Personal details and the primary action remain visible without page scrolling at the tested desktop viewport.

## Focused region comparison evidence

All 20 pages are readable in one modal. Each row has a native checkbox and an independent View/Edit segmented control. Selected rows receive a subtle white elevation state; unselected permission controls remain visible but de-emphasized. The three selected test pages retain three independent permission values.

## Required fidelity surfaces

- Fonts and typography: existing Inter sizes, weights, and neutral hierarchy retained.
- Spacing and layout rhythm: 30px rows and three equal group columns keep the form compact without crowding.
- Colors and visual tokens: existing ink, white, pale neutral panels, blue selection, and dark CTA retained.
- Image quality and asset fidelity: Motorola logo and digital-earth background remain unchanged.
- Copy and content: the instruction explicitly says multiple pages can be selected and each permission can be set independently.

## Findings

No remaining P0, P1, or P2 issues.

## Interaction and validation checks

- Deep link preselects Schedule with View permission.
- Roadmap can independently switch to Edit while ME remains View.
- Selected state readback: `roadmap/edit`, `schedule/view`, `function-me/view`.
- Duplicate page payloads are rejected with HTTP 400 and do not write to Google Sheets.
- A valid submission is represented as one request batch and multiple page rows for independent approval.
- Browser console errors checked: none.
- Production build and TypeScript checks: passed.

## Comparison history

- Pass 1: CTA was partially below the 720px viewport (P2). Reduced panel row height, modal padding, section gaps, and label spacing.
- Pass 2: all groups, applicant fields, reason, and Submit Request are visible together; the P2 is resolved.

## Follow-up polish

- P3: on very narrow mobile screens the modal intentionally scrolls vertically because three permission groups collapse to one column.

final result: passed
