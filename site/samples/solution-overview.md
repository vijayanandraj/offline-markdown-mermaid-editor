# Taking payments online

**The decision:** take card payments without ever holding card details ourselves.

~~~mermaid
flowchart LR
  subgraph Ours[Our systems]
    S[Shop] --> P[Payment service]
    P --> Q[(Queue)]
    Q --> L[Ledger]
  end
  P <--> C[Card provider]
~~~

## What we chose, and why

| Question | Choice | Reason |
| --- | --- | --- |
| Who holds card details? | The provider | Fewer systems to secure and audit |
| How does the ledger find out? | Through a queue | Payments carry on when the ledger is down |
| What if a request is sent twice? | One key for each order | The customer is charged once |

## When the ledger is down

Payments are accepted and wait in the queue. The ledger catches up when it returns.
