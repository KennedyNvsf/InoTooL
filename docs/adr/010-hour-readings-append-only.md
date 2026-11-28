# ADR-010 — Operating hours as append-only readings

Status: accepted · 28 November 2026 · brief §9

## Context

Plans can fall due by operating hours. Readings come from técnicos today and may come from
machines over MQTT after launch.

## Decision

`hour_readings` is append-only, and each reading records its source (`manual` or `mqtt`). The
current value is the latest reading by `read_at`. A manual reading below the latest earlier
reading is rejected. MQTT duplicates are dropped by `external_id`. Every new reading recomputes
the hour-based deadlines on that machine. Each machine has a stable `external_key` for a future
MQTT topic.

## Alternatives

- **A single "current hours" column:** loses history and cannot handle out-of-order readings.

## Consequences

MQTT needs no schema change, only a new writer.
