---
name: rich-data-tables
description: Use when building a table, list view or dashboard panel of records with amounts, dates or statuses, before rendering a flat table of raw columns. Also for "make this table nicer", KPIs above a table.
---

# Rich data tables

Don't dump rows 1:1 from the data source; encode the aggregation and prioritization in the UI.
Skip for small lookups (<5 rows), reference lists without magnitude/urgency, or when a plain/export-style table is asked for.

## Build with the shared packages

In a BMS React app use `@bmsuisse/datagrid` (`DataGrid`, `TreeDataGrid`; sorting, filtering, paging, grouping, editing, virtualization) with `@bmsuisse/ui` pieces. Don't use `useReactTable` or build a table by hand. Look up exact exports in the datagrid README and `CATALOG.md` (see the `bmsui` skill).

| Need | Use |
|---|---|
| Whole list page | `TablePage` / `TableShell` + `TableToolbar` |
| Summary strip | `KpiCard` per aggregate |
| Status | `StatusBadge` (or `StatusDot` in dense cells) |
| Relative date | `Timestamp`, `formatRelativeTime` |
| Empty / error / loading | `EmptyState`, `FilteredEmptyState`, `AsyncBoundary` |

Custom visuals go into the column's `cell: (value, row) => ReactNode`; compute totals from the full data, not the current page.

Outside the BMS stack (artifacts, plain HTML) build the same elements by hand.

## Upgrades, in priority order

Apply those that fit the data.

1. **Summary strip** above the table: 3-5 aggregates that answer the table's question (total, count, biggest, "n over threshold", oldest). Labelled, locale-grouped numbers (`190'199`).
2. **Relative + absolute dates** where a date implies urgency: absolute date plus a pill ("in 3 days", "overdue 2d"), computed at render time.
3. **Magnitude inline:** a bar for the row's share of the total plus a muted percentage, colored by band (gray <5%, orange 5-25%, red >25%).
4. **Status as badge**, never a raw code. Same color meaning as the magnitude bands (red = needs attention).
5. **Hoist constant columns** (same value in every row) into the panel title; drop the column.

## Layout

- Identifier first, dates next, the decision column (amount, status) last, right-aligned and bold. Muted currency prefix. Numbers right-aligned, the rest left.
- Whitespace instead of grid lines; borders only for totals or section breaks. 4px spacing scale.
- One font family, narrow size range. In two-line cells the primary line is heavier, the secondary smaller and muted.
- Icons only where unambiguous without a legend.
- Clickable rows/buttons show hover, active, disabled (and loading for async actions).
- Dark mode: cards a step lighter than the page instead of shadows; desaturate status colors, keep their hue mapping. The shared packages' tokens already do this.

## Check before shipping

- [ ] Summary strip, not just rows?
- [ ] Urgent dates have relative pills?
- [ ] Amount columns have a magnitude cue?
- [ ] Statuses are badges, constant columns hoisted?
- [ ] Clickable things look clickable?
