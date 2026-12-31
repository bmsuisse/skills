# Classic NAV C-AL Bottleneck Patterns

> Patterns are grouped by how they manifest in Classic NAV.
> `SETLOADFIELDS` (Business Central only) is intentionally excluded from the main scan.

## 1. N+1 Query (Critical - 150 points)

Database queries inside loops causing massive slowdown.

```cal
// Bad: Queries database for each iteration
REPEAT
  Customer.GET(SalesLine."Sell-to Customer No.");
  ...
UNTIL SalesLine.NEXT = 0;

// Good: Query once, process in memory
Customer.GET(SalesHeader."Sell-to Customer No.");
REPEAT
  ...
UNTIL SalesLine.NEXT = 0;
```

## 2. Explicit COMMIT (High - 100 points)

Manual transaction commits that break rollback behavior.

```cal
// Bad: Breaks automatic rollback
IF Customer.INSERT THEN BEGIN
  COMMIT;  // Don't do this!
  MESSAGE('Customer created');
END;

// Good: Let NAV handle transactions
IF Customer.INSERT THEN BEGIN
  MESSAGE('Customer created');
END;
```

## 3. Nested Loops with Writes (High - 120 points)

Database writes inside nested loops.

```cal
// Bad: Write operation in nested loop
REPEAT
  ItemEntry.SETRANGE("Item No.", SalesLine."No.");
  IF ItemEntry.FINDSET THEN
    REPEAT
      ItemEntry.Processed := TRUE;
      ItemEntry.MODIFY;  // Slow!
    UNTIL ItemEntry.NEXT = 0;
UNTIL SalesLine.NEXT = 0;

// Good: Use bulk operations
REPEAT
  ItemEntry.SETRANGE("Item No.", SalesLine."No.");
  ItemEntry.MODIFYALL(Processed, TRUE);  // Fast!
UNTIL SalesLine.NEXT = 0;
```

## 4. High Write Density (Medium - 60 points)

Too many individual write operations (>10 per codeunit).

**Recommendation:** Batch operations or use `MODIFYALL`/`DELETEALL`.

## 5. N+1 Queries Inside Loops (Critical)

Too many database calls inside `REPEAT...UNTIL` blocks — the single biggest Classic NAV performance killer.

## 6. LOCKTABLE Overuse (Critical / High)

Classic NAV uses page-level locking. `LOCKTABLE` inside a loop holds the lock for every iteration, blocking all concurrent users.

```cal
// Bad: lock held for entire loop
REPEAT
  Table.LOCKTABLE;
  Table.MODIFY;
UNTIL Table.NEXT = 0;

// Good: acquire once
Table.LOCKTABLE;
IF Table.FINDSET THEN
  REPEAT Table.MODIFY; UNTIL Table.NEXT = 0;
```

## 7. FlowField Overuse (High)

Each `CALCFIELDS` issues a separate SQL sub-query. 4+ calls in one procedure without caching is a Classic NAV sign of denormalization or missing local variables.

```cal
// Bad: 4 separate sub-queries
Cust.CALCFIELDS(Balance);
Cust.CALCFIELDS('Sales (LCY)');
Cust.CALCFIELDS('Profit (LCY)');
Cust.CALCFIELDS('Balance Due');

// Good: one batched call + cache in variables
Cust.CALCFIELDS(Balance, 'Sales (LCY)', 'Profit (LCY)', 'Balance Due');
BalanceDue := Cust.'Balance Due';
```

## 8. Key / Index Misalignment (High / Medium)

Classic NAV table reads must follow the defined key order. Filtering on a non-leading key field causes a full table scan. The detector flags single-field `SETRANGE` filters on large tables as potential key misalignments.

```cal
// Bad: key is 'Document Type, No.' but we skip the first field
Line.SETRANGE('No.', DocNo);  // full scan!

// Good: lead with the primary key field
Line.SETRANGE('Document Type', DocType);
Line.SETRANGE('No.', DocNo);
IF Line.FINDSET THEN ...
```

## 9. Page Navigation Trigger Abuse (High / Critical)

Heavy queries (`GET >= 3`), nested database writes (`MODIFY`), or `PAGE.RUN` calls inside `OnAfterGetRecord` and similar UI rendering triggers.

**Recommendation:** Cache records inside Temp tables or run heavy logic exclusively via user-explicit `OnAction` events.

## AL-Perf Integrated Anti-Patterns

The analyzer incorporates source-correlated checks adapted from `al-perf`:

- **Missing SetLoadFields** *(Business Central only — not Classic NAV)*: Available via the `setloadfields` sub-command when explicitly targeting BC. Not triggered in the standard scan. Navision defaults to `SELECT *` across the network, bloating the buffer.
- **Unfiltered FindSet** (High): Flags `FINDSET` operations lacking `SETRANGE` or `SETFILTER`, pulling entire tables and hurting SQL Server memory caching.
- **Event Subscriber Hotspots** (Critical): Flags `[EventSubscriber]` procedures containing data loops or heavy read operations. Because Event Subscribers run globally and synchronously, any blocked loop degrades the entire ERP execution context.
