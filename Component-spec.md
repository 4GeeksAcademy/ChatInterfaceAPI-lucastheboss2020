# AI Interaction Chat Page — Component Layouts

A markdown specification of the component architecture and layout for an AI chat page with per-response model/latency metadata, cumulative session token usage, and a session history sidebar. No code — just structure, hierarchy, and responsibilities.

---

## Top-Level Page Layout

```
┌──────────────┬─────────────────────────────────┬──────────────────┐
│              │                                 │                  │
│  SESSION     │        CHAT CONVERSATION         │   SESSION INFO   │
│  HISTORY     │            (main)                │   (token stats)  │
│  SIDEBAR     │                                 │   SIDEBAR        │
│  (left)      │                                 │   (right)        │
│              │                                 │                  │
│              │  ┌───────────────────────────┐  │                  │
│              │  │    Message Thread         │  │                  │
│              │  │                           │  │                  │
│              │  └───────────────────────────┘  │                  │
│              │  ┌───────────────────────────┐  │                  │
│              │  │    Prompt Input Bar       │  │                  │
│              │  └───────────────────────────┘  │                  │
└──────────────┴─────────────────────────────────┴──────────────────┘
```

A three-column layout: **left sidebar** (history), **center** (active conversation + input), **right sidebar** (session-wide token usage). On mobile both sidebars collapse into slide-over drawers triggered from a top bar.

---

## 1. `ChatPageLayout` (root container)

| Region | Component | Notes |
|--------|-----------|-------|
| Left | `SessionHistorySidebar` | Collapsible, ~280px |
| Center | `ConversationPanel` | Flex-grow, fills remaining width |
| Right | `SessionInfoSidebar` | Collapsible, ~320px |
| Mobile | `MobileTopBar` | Hosts toggle buttons for both drawers |

---

## 2. `SessionHistorySidebar` (left)

```
┌────────────────────────────┐
│  [+ New Session]           │   ← primary action button
├────────────────────────────┤
│  Search sessions...     🔍 │   ← SearchField
├────────────────────────────┤
│  TODAY                     │   ← SectionLabel
│  ▸ Pricing strategy chat   │   ← SessionHistoryItem (active)
│  ▸ Bug triage              │
│  YESTERDAY                 │
│  ▸ Marketing copy          │
│  ▸ SQL query help          │
│  PREVIOUS 7 DAYS           │
│  ▸ Onboarding flow         │
├────────────────────────────┤
│  [⚙ Settings]  [user ▾]    │   ← SidebarFooter
└────────────────────────────┘
```

**Sub-components:**

| Component | Responsibility |
|-----------|----------------|
| `NewSessionButton` | Starts a fresh session |
| `SessionSearchField` | Filters the list |
| `SessionGroupLabel` | Date grouping header (Today, Yesterday, etc.) |
| `SessionHistoryItem` | Title + relative timestamp + active state; hover reveals rename/delete |
| `SidebarFooter` | Settings + user/account menu |

**`SessionHistoryItem` internals:** title (truncated), last-activity timestamp, optional small badge for message count, overflow menu (rename, duplicate, delete).

---

## 3. `ConversationPanel` (center)

```
┌──────────────────────────────────────────────┐
│  ConversationHeader                            │
│  "Pricing strategy chat"        [model ▾] [⋯] │
├──────────────────────────────────────────────┤
│                                                │
│   MessageThread (scrollable)                   │
│   ┌──────────────────────────────────────┐    │
│   │  UserMessage                          │    │
│   └──────────────────────────────────────┘    │
│   ┌──────────────────────────────────────┐    │
│   │  AgentMessage + ResponseMetaBar       │    │
│   └──────────────────────────────────────┘    │
│                                                │
├──────────────────────────────────────────────┤
│  PromptInputBar                                │
└──────────────────────────────────────────────┘
```

### 3a. `ConversationHeader`

| Element | Notes |
|---------|-------|
| Session title | Editable inline |
| `ModelSelector` | Default model for new turns (dropdown) |
| Overflow menu | Export, clear, share |

### 3b. `MessageThread`

A scrollable list rendering alternating message components, auto-scrolls to bottom on new message.

### 3c. `UserMessage`

```
                    ┌─────────────────────────────┐
                    │  User prompt text...        │
                    │                  10:42 AM   │
                    └─────────────────────────────┘
```
- Right-aligned bubble, timestamp, optional edit/resend action.

### 3d. `AgentMessage` (key component)

```
┌──────────────────────────────────────────────────┐
│ 🤖  Agent response text content renders here...   │
│     ...multi-line markdown supported.             │
│                                                    │
│ ┌────────────────────────────────────────────┐   │
│ │  ResponseMetaBar                            │   │
│ │  [GPT-5-mini]  ·  ⏱ 1.84s  ·  ⬆ 412 / ⬇ 289│   │
│ └────────────────────────────────────────────┘   │
│  [Copy] [Regenerate] [👍] [👎]                     │
└──────────────────────────────────────────────────┘
```

**`AgentMessage` sub-components:**

| Component | Shows |
|-----------|-------|
| `MessageContent` | Rendered markdown / streamed text |
| `ResponseMetaBar` | Per-response metadata strip (below) |
| `MessageActions` | Copy, regenerate, feedback |

**`ResponseMetaBar`** — the per-response detail:

| Field | Display | Source |
|-------|---------|--------|
| Model used | `ModelBadge` (pill with provider icon + name) | e.g. "GPT-5-mini" |
| Response time | `⏱ 1.84s` | wall-clock latency for that turn |
| Prompt tokens | `⬆ 412` | input tokens for that turn |
| Completion tokens | `⬇ 289` | output tokens for that turn |
| (Optional) total | `Σ 701` | sum for that turn |

> Recommendation: keep the meta bar compact inline by default, and expand into a small popover/tooltip showing the full breakdown (prompt / completion / total + token cost estimate) on hover or click.

### 3e. `PromptInputBar`

```
┌──────────────────────────────────────────────────┐
│ [📎]  Type your message...                  [▲]  │
│       [model ▾]   ~est. 0 tokens                  │
└──────────────────────────────────────────────────┘
```

| Element | Notes |
|---------|-------|
| `Textarea` | Auto-grow, submit on Enter |
| `AttachmentButton` | Optional file/image attach |
| `InlineModelSelector` | Override model for this turn |
| `TokenEstimateHint` | Live estimate of prompt tokens before sending |
| `SendButton` | Disabled while streaming |

---

## 4. `SessionInfoSidebar` (right)

This is the cumulative token dashboard for the whole session.

```
┌────────────────────────────────┐
│  SESSION USAGE                 │
├────────────────────────────────┤
│  TokenUsageSummary             │
│  ┌──────────────────────────┐  │
│  │  Total tokens     12,847 │  │
│  │  ▓▓▓▓▓▓▓▓░░░░ (bar)       │  │
│  └──────────────────────────┘  │
│  ┌────────────┬─────────────┐  │
│  │ Prompt     │ Completion  │  │
│  │ ⬆ 7,204    │ ⬇ 5,643     │  │
│  └────────────┴─────────────┘  │
├────────────────────────────────┤
│  TokenBreakdownChart           │
│   (donut: prompt vs completion)│
├────────────────────────────────┤
│  CostEstimate                  │
│   Est. cost      $0.0241       │
├────────────────────────────────┤
│  ModelUsageList                │
│   GPT-5-mini    8 msgs  9,012  │
│   Claude        3 msgs  3,835  │
├────────────────────────────────┤
│  SessionMeta                   │
│   Messages: 11                 │
│   Avg response: 1.6s           │
│   Started: 10:30 AM            │
└────────────────────────────────┘
```

**Sub-components:**

| Component | Responsibility |
|-----------|----------------|
| `TokenUsageSummary` | Headline cumulative total + prompt/completion split |
| `StatTile` | Reusable metric tile (label, value, icon) — used for Prompt / Completion |
| `TokenBreakdownChart` | Donut or stacked bar: prompt vs completion proportion |
| `CumulativeUsageTrend` *(optional)* | Small line/area chart of tokens over the session turns |
| `CostEstimate` | Derived $ estimate from token counts × per-model rates |
| `ModelUsageList` | Per-model breakdown: model, message count, token subtotal, avg latency |
| `SessionMeta` | Message count, average response time, start time, duration |

---

## Shared / Reusable Components

| Component | Used in | Purpose |
|-----------|---------|---------|
| `ModelBadge` | `ResponseMetaBar`, `ModelUsageList` | Pill: provider icon + model name |
| `ModelSelector` | Header, input bar | Dropdown to pick model |
| `StatTile` | Right sidebar | Label + value + icon metric card |
| `TokenCounter` | Meta bar, summary | Formats token counts (⬆ prompt / ⬇ completion) |
| `ResponseTimeBadge` | `ResponseMetaBar` | `⏱ 1.84s` latency chip |
| `MetricTooltip` | Meta bar, sidebar | Hover popover with detailed breakdown |
| `SidebarToggle` | Mobile top bar | Open/close drawers |

---

## Data Shape Suggestions (for binding the UI)

```
Session
 ├─ id, title, createdAt, updatedAt
 ├─ messages: Message[]
 └─ usageTotals: { promptTokens, completionTokens, totalTokens, estCost }

Message
 ├─ id, role ("user" | "agent"), content, timestamp
 └─ (agent only) meta:
      ├─ model            "gpt-5-mini"
      ├─ responseTimeMs   1840
      ├─ promptTokens     412
      ├─ completionTokens 289
      └─ totalTokens      701
```

The center column reads from `Message.meta` (per-response), the right sidebar aggregates `usageTotals` across all messages, and the left sidebar lists `Session` records.

---

## Responsive / Mobile Behavior

| Breakpoint | Layout |
|------------|--------|
| Desktop (≥1280px) | All three columns visible |
| Tablet (768–1279px) | Center + one sidebar; the other becomes a drawer |
| Mobile (<768px) | Center only; both sidebars become slide-over drawers from `MobileTopBar` |

`MobileTopBar` hosts a left toggle (history) and a right toggle (session usage), plus the active session title.
