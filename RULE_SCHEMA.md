# CloudSentry Configuration Schema & Rule Catalog (`schemaVersion: "1.0"`)

CloudSentry evaluates offline JSON snapshots that follow the documented `cloudsentry/v1` schema.
It does **not** connect to live cloud accounts or claim formal compliance with AWS CIS, SOC 2, ISO 27001, or any external standard.

## 1. Root Payload Schema

```json
{
  "schemaVersion": "1.0",
  "environment": "demo-staging",
  "description": "Optional summary (max 500 chars)",
  "isDemonstrationData": true,
  "resources": [ ... ]
}
```

| Field | Required | Type | Constraints |
|---|---|---|---|
| `schemaVersion` | Yes | string | Must be exactly `"1.0"` |
| `environment` | Yes | string | Non-empty, max 80 chars |
| `description` | No | string | Max 500 chars |
| `isDemonstrationData` | No | boolean | Defaults to `true` |
| `resources` | Yes | array | 1 to 200 resource objects |

## 2. Resource Base Fields

| Field | Required | Type | Constraints |
|---|---|---|---|
| `id` | Yes | string | Unique within the payload, non-empty, max 100 chars |
| `name` | Yes | string | Non-empty, max 160 chars |
| `type` | Yes | string | One of `storage_bucket`, `security_group`, `iam_policy`, `database` |
| `region` | No | string | Non-empty, max 60 chars (defaults to `"unspecified"`) |
| `environment` | No | string | One of `development`, `staging`, `production`, `demo` (defaults to `"demo"`) |
| `config` | Yes | object | Validated according to `type` |

## 3. Resource `config` Schemas

### `storage_bucket`
- `publicAccess` (required, boolean)
- `encryptionEnabled` (required, boolean)
- `versioningEnabled` (optional, boolean — omitting is valid and NOT flagged)
- `accessLoggingEnabled` (optional, boolean — omitting is valid and NOT flagged)
- `dataClassification` (optional: `"public" | "internal" | "confidential"`)

### `security_group`
- `rules` (required, array, max 100 entries):
  - `direction`: `"inbound" | "outbound"` (required)
  - `protocol`: `"tcp" | "udp" | "all"` (required)
  - `cidr`: valid IPv4/IPv6 CIDR string (required, e.g. `"10.0.0.0/16"`)
  - `port`: integer `1–65535` (optional if `fromPort`/`toPort` supplied; omitted or `null` when `protocol === "all"`)
  - `fromPort` / `toPort`: integers `1–65535` with `fromPort <= toPort` (used for port ranges)
  - `description`: optional string

### `iam_policy`
- `statements` (required, non-empty array, max 100 entries):
  - `sid`: optional string
  - `effect`: `"allow" | "deny"` (required)
  - `actions`: non-empty string array (required)
  - `resources`: non-empty string array (required)

### `database`
- `publiclyAccessible` (required, boolean)
- `encryptionEnabled` (required, boolean)
- `engine`: optional non-empty string (e.g. `"postgresql"`, `"mysql"`)
- `backupRetentionDays`: optional integer `0–3650` or `null`
  - Omitting the property entirely is valid and **NOT** flagged.
  - Explicitly setting `0` or `null` triggers `CS-DB-003`.

## 4. Safety Rejections vs. Security Findings

CloudSentry distinguishes invalid input from security findings:

- **Rejected with HTTP 400 (NOT saved as findings):** malformed JSON, missing required schema fields, duplicate resource IDs, unsupported `type`, invalid CIDR/port values, prototype-pollution keys (`__proto__`, `constructor`, `prototype`), and credential-like field names (`aws_secret_access_key`, `privateKey`, `password`, `apiKey`, `mongodb_uri`, etc.).
- **Saved as findings (valid schema, risky setting):** configurations matching one or more deterministic rules below.

## 5. Active Rule Catalog (11 Rules)

| Rule ID | Severity | Type | Trigger Condition | Omission / Safe Behavior |
|---|---|---|---|---|
| `CS-STG-001` | Critical | `storage_bucket` | `publicAccess === true` and `dataClassification !== "public"` | `publicAccess: false`, or `dataClassification: "public"` |
| `CS-STG-002` | High | `storage_bucket` | `encryptionEnabled === false` | `encryptionEnabled: true` |
| `CS-STG-003` | Medium | `storage_bucket` | `versioningEnabled === false` and (`environment === "production"` or `dataClassification === "confidential"`) | `true`, non-prod/non-confidential, or omitted |
| `CS-STG-004` | Low | `storage_bucket` | `accessLoggingEnabled === false` | `true` or omitted |
| `CS-NET-001` | Critical | `security_group` | Inbound rule with `cidr` in `0.0.0.0/0` or `::/0` exposing `protocol: "all"` or port(s) overlapping `22, 3389, 3306, 5432, 27017, 6379` | Restrict CIDR to private subnet or allow only non-sensitive ports (e.g. `443`) |
| `CS-NET-002` | Low | `security_group` | Outbound rule with `protocol === "all"` and `cidr` in `0.0.0.0/0` or `::/0` | Restrict egress to explicit protocols/ports/CIDRs |
| `CS-IAM-001` | Critical | `iam_policy` | `effect === "allow"` with `"*"` in `actions` AND `"*"` in `resources` | Scope actions and resources; `effect: "deny"` is not flagged |
| `CS-IAM-002` | High | `iam_policy` | `effect === "allow"` with `"*"` or `"<service>:*"` in `actions` (excluding full-admin statements already matched by `CS-IAM-001`) | Use explicit action names like `storage:GetObject` |
| `CS-DB-001` | Critical | `database` | `publiclyAccessible === true` | `publiclyAccessible: false` |
| `CS-DB-002` | High | `database` | `encryptionEnabled === false` | `encryptionEnabled: true` |
| `CS-DB-003` | Medium | `database` | `backupRetentionDays` explicitly present and equal to `0` or `null` | Positive integer (`>= 1`) or omitted |

## 6. Determinism & Limitations

- Identical valid input always produces identical findings sorted by `(severityRank DESC, ruleId ASC, resource.id ASC, findingKey ASC)`.
- No arbitrary code execution or user-defined expressions are evaluated.
- Findings describe only the submitted JSON snapshot; upstream network controls (WAF, NAT, private peering), IAM condition clauses, or key rotation policies are outside the scope of schema v1.0.
