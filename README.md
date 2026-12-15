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
4. Use **Export all registrations**, **Export filtered results**, or **Export by status**. Filtered exports use the current search, filters and sort order across all pages. The complete export preserves the original columns, field values and row order in standard mode. Excel-safe mode adds an apostrophe to formula-like cells. To preserve leading zeros in Excel, import identifier and phone columns as text.

Reimport the full registration CSV and the IEEE master, then run validation again. The validator restores saved decisions for unique ticket IDs when the registration's identity details, relevant master evidence and eligibility settings still match. Use **Pending reviews** to see what still needs attention. New or changed registrations go through normal validation.

Click a manual review reason to filter pending records. Select individual pending records or the pending records on the current page to review them together. Bulk decisions require a reason and confirmation. Bulk confirmation requires an identified master member for every selected record and acknowledgment of displayed duplicate, conflict and eligibility flags. Confirm unresolved records individually by selecting a member. Manual rejection records the decision and reason separately from the automatic classification.

## How decisions work

Automatic verification requires a unique eligible master record. An exact ID can confirm with a meaningful exact name or a compatible name structure, including mononyms and initials. Strong fuzzy names can confirm with a matching email, phone or college. An exact ID, email and phone can resolve different surname conventions when a meaningful name component agrees. Exact full names with a unique contact can resolve one mistyped ID digit. An ID absent from the master can also be recovered when the exact name, unique exact email and unique exact phone identify the same member. An exact full name and both contacts can recover a missing ID. A distinctive exact name with a unique email can also recover a missing ID when the master contains no competing identity.

Missing optional information and ordinary differences in email, phone or college are acceptable. Identity conflicts, duplicate claims and uncertain eligibility go to manual review. An identified member who fails the eligibility settings is **Not eligible**. If no credible record is found after searching the supplied master, the result is **No record found**, with a coverage warning when the master is limited or unknown. Non-member tickets are **Not applicable**. Results and CSV exports show the confirmation category and the matched IEEE ID separately from the original input. Manual decisions and the automatic outcome are exported separately. Manual review and CSV exports show the strongest suggestion separately from an established identity. The import panel reports whether the master’s School Name column mapped and how many usable values it contains.

## Privacy

The app binds to loopback. A browser worker parses and validates the files locally. Fonts and dependencies are served locally. The app has no backend, telemetry or third-party runtime requests. It stores manual decisions, their notes, timestamps and matching fingerprints in browser storage for the current localhost address and browser profile. Uploaded files stay in memory. Review notes are stored as entered, so avoid including personal details you do not need. Resetting the session or closing the tab clears the loaded files. Use **Clear saved reviews** to delete the review memory. Original input files and exported downloads remain on disk. Keep them private. Excel cannot recover digits or leading zeros already lost before import. Keep long identifiers stored as text in the source workbook.
