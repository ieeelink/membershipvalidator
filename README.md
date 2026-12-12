# IEEE YESS Membership Validator

A local web utility for comparing YESS event registrations with the IEEE membership master.

## Run locally

Use Node.js 22.12 or later.

```bash
npm ci
npm run dev
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173). To verify the code, run `npm test` and `npm run build`.

## Validate and review

1. Drop or choose the registrations CSV and the membership XLSX. Select the worksheet containing the master records.
2. Confirm which ticket types need validation. Choose the statuses that count as eligible and the minimum renewal year, which defaults to 2026. Set coverage to complete only if the master covers everyone whose membership you need to verify. Add college aliases as needed.
3. Run validation. Search or filter Results, open a record to compare evidence, and use **Next pending review** to move through the queue. Approval and rejection require a reason. You can select a master candidate, reopen a decision for review, or undo it.
4. Choose **Export CSV** for all rows, a status subset, or the current filters. The complete export preserves the original columns, field values and row order in standard mode. Excel-safe mode adds an apostrophe to formula-like cells. To preserve leading zeros in Excel, import identifier and phone columns as text.

## How decisions work

Automatic verification requires an exact normalized membership ID, identity evidence and eligibility. A convincing full name can verify on its own, including reordered components and omitted middle names. Strong spelling variations can verify with a matching email, phone or college. Compatible initials need a matching email or phone. Missing optional fields and ordinary differences in email, phone or college are acceptable. Email ownership conflicts, duplicate claims and uncertain identity or eligibility go to manual review. A clearly ineligible match can be marked not verified. With complete coverage, an entered ID and no plausible match can also be marked not verified. Non-member tickets are not applicable. Manual decisions and the automatic outcome are exported separately.

## Privacy

The app binds to loopback. A browser worker parses and validates the files locally. Fonts and dependencies are served locally. The app has no backend, telemetry, third-party runtime requests or persistent browser storage. Reset the session or close the tab to clear application state. Original input files and exported downloads remain on disk. Keep them private. Excel cannot recover digits or leading zeros already lost before import. Keep long identifiers stored as text in the source workbook.
