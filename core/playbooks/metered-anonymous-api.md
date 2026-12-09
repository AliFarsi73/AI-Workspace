# Budgeting metered APIs for anonymous users

1. Confirm the sponsor's spending and traffic limits, authorized provider account, allowed features, current unit rates and maximum provider-side usage per operation. Keep paid routes disabled until spending is approved.
2. Bound request size, duration, input and output and requests per session. Use short-lived sessions and layer rate limiting across sessions, origin checks, and aggregate limits. Rate limiting reduces abuse but does not determine the maximum bill.
3. Before any metered operation, reserve its worst-case billable usage in authoritative shared state. Perform the cap check and reservation atomically. Use an operation ID and reconcile from trusted receipts. Count uncertain attempts and reserve every separately billable retry.
4. Reject metered operations if the ledger or rate configuration is unavailable. Keep free features available when practical. Keep billing alerts and a server-side shutdown switch independent of client settings.
5. Test concurrency at the ceiling, replays, timeouts, uncertain billing, resets, and the shutdown switch with mocked providers. Confirm any provider hard cutoff and account-level exceptions before running a priced request.
6. Record assumptions, test results, who can enable live mode, and the scope and expiry of the current spending approval in the project record.
