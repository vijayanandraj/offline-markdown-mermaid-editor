# Password reset: low-level design

**Goal:** let people set a new password by email, without revealing who has an account.

## Request flow

~~~mermaid
sequenceDiagram
  participant B as Browser
  participant A as Accounts API
  participant D as Database
  participant M as Mail queue
  B->>A: Ask to reset (email)
  A->>D: Save token hash, 15 min expiry
  A->>M: Queue the reset link
  A-->>B: Same reply for every email
  B->>A: Send token and new password
  A->>D: Check token, then use it up
  A-->>B: Password changed
~~~

## Data model

| Field | Type | Notes |
| --- | --- | --- |
| `token_hash` | text | The token itself is never stored |
| `user_id` | uuid | Whose password will change |
| `expires_at` | timestamp | 15 minutes after the request |
| `used_at` | timestamp | Empty until the token is used |
