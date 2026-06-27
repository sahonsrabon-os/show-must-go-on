# 🧟 ZombieCoder Agent System — Documentation

## Owner: Sahon Srabon (Developer Zone, Dhaka, Bangladesh)
## Normalizer: Haq Mawla 🧟

---

## 📐 Architecture Design

```
                    ┌─────────────────────────┐
                    │    Client / Terminal      │
                    │   (curl, test script)     │
                    └──────────┬──────────────┘
                               │ POST /zombie/chat
                               ▼
                    ┌─────────────────────────┐
                    │    Provider Gateway      │
                    │  (routes to correct API) │
                    └──────────┬──────────────┘
                               │
                    ┌──────────▼──────────────┐
                    │   Haq Mawla Normalizer   │
                    │  (unifies all responses) │
                    └──────────┬──────────────┘
                               │
          ┌────────────────────┼────────────────────┐
          ▼                    ▼                    ▼
   ┌─────────────┐    ┌──────────────┐    ┌──────────────┐
   │  OpenCode    │    │    Groq      │    │    Proxi     │
   │  (DeepSeek,  │    │  (Llama,     │    │  (fallback)  │
   │  Mimo, etc)  │    │  Qwen, etc)  │    │              │
   └─────────────┘    └──────────────┘    └──────────────┘
```

## 🔗 System Independence

| Component | Independent? | Why |
|-----------|-------------|-----|
| **Providers** | ✅ Fully independent | CORS + API key only |
| **Agents** | ✅ Self-contained | Each has own ID, persona, model |
| **Normalizer** | ✅ Standalone module | No DB dependency |
| **Database** | ✅ Can run in-memory | Full fallback when DB is down |
| **Templates** | ✅ Default built-in | DB থাকলে DB, না থাকলে Default |

**Core Principle:** "আমরা জিম্মি হয়ে যাচ্ছি না" — No component depends on another.

---

## 🧟 Agent IDs & Endpoints

### 5 Zombie Agents:

| ID | Display Name | Model | Endpoint |
|----|-------------|-------|----------|
| `architect` | Solution Architect | `nemotron-3-ultra-free` | `POST /zombie/chat` |
| `engineer` | Development Engineer | `deepseek-v4-flash-free` | `POST /zombie/chat` |
| `qa` | Quality Assurance | `big-pickle` | `POST /zombie/chat` |
| `docs` | Documentation | `mimo-v2.5-free` | `POST /zombie/chat` |
| `ops` | Operations | `nemotron-3-ultra-free` | `POST /zombie/chat` |

---

## 📡 POST Request Type 1: Normal Conversation

এজেন্টের সাথে স্বাভাবিক কথোপকথন। এজেন্ট শুধু তার ভাষার দক্ষতা ব্যবহার করে উত্তর দেয় — কোনো টুল কল করে না।

### curl Command:
```bash
curl -X POST http://localhost:9999/zombie/chat \
  -H "Content-Type: application/json" \
  -d '{
    "agent": "architect",
    "prompt": "তুমি কে? তোমার পরিচয় কি?"
  }'
```

### URL-based (with agent ID in URL):
```bash
curl -X POST http://localhost:9999/zombie/agents/architect/chat \
  -H "Content-Type: application/json" \
  -d '{
    "prompt": "Explain microservices architecture in 3 points"
  }'
```

### Parameters:
| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `agent` | string | ✅ | Agent ID: `architect`, `engineer`, `qa`, `docs`, `ops` |
| `prompt` | string | ✅ | The message to send to the agent |
| `model` | string | ❌ | Override the default model |

### Response:
```json
{
  "agent": "architect",
  "model": "nemotron-3-ultra-free",
  "response": "ভাইয়া, I am ZombieCoder...",
  "duration_ms": 2700
}
```

---

## 📡 POST Request Type 2: Conversation + Tool Execution

এজেন্ট কথোপকথন করে এবং প্রয়োজন অনুযায়ী টুল কল করে (ফাইল রিড, কোড এক্সিকিউট, সার্চ ইত্যাদি)।

### curl Command:
```bash
curl -X POST http://localhost:9999/zombie/chat \
  -H "Content-Type: application/json" \
  -d '{
    "agent": "engineer",
    "prompt": "Read the main index.ts file and summarize what it does",
    "context": {
      "allow_tools": true,
      "working_directory": "/home/sahon/Desktop/s8"
    }
  }'
```

### URL-based:
```bash
curl -X POST http://localhost:9999/zombie/agents/engineer/chat \
  -H "Content-Type: application/json" \
  -d '{
    "prompt": "Create a new file called test-output.txt with the text Hello World",
    "context": {
      "allow_tools": true,
      "working_directory": "/home/sahon/Desktop/s8/test"
    }
  }'
```

### Additional Parameters:
| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `context` | object | ❌ | Execution context |
| `context.allow_tools` | boolean | ❌ | Allow tool usage (default: false) |
| `context.working_directory` | string | ❌ | Working directory for file operations |

---

## 🧪 Test Script

Location: `test/agent-test.js`

```bash
# Run all agent tests
node test/agent-test.js
```

This script:
1. Tests all 5 agents with identity and reasoning prompts
2. Generates HTML reports per agent
3. Creates JSON report
4. Opens browser to view results

Output:
```
test/
├── agent-test.js              ← Test script
├── agent-test-report.json     ← JSON test report
└── documentation/
    ├── index.html              ← Main report page
    ├── architect.html          ← Agent #1 detailed report
    ├── engineer.html           ← Agent #2 detailed report
    ├── qa.html                 ← Agent #3 detailed report
    ├── docs.html               ← Agent #4 detailed report
    └── ops.html                ← Agent #5 detailed report
```

---

## 🚀 Quick Start

```bash
# List all agents
curl http://localhost:9999/zombie/agents

# Get specific agent details
curl http://localhost:9999/zombie/agents/architect

# Chat with an agent (normal)
curl -X POST http://localhost:9999/zombie/chat \
  -H "Content-Type: application/json" \
  -d '{"agent":"architect","prompt":"Hello! Who are you?"}'

# Chat with agent by URL ID
curl -X POST http://localhost:9999/zombie/agents/docs/chat \
  -H "Content-Type: application/json" \
  -d '{"prompt":"Document this system for me"}

# System health
curl http://localhost:9999/zombie/health
```

---

## 🧟 Haq Mawla Normalizer

Haq Mawla is the Universal Provider Normalizer that ensures ALL provider responses (Groq, OpenCode, DeepSeek, Mimo, North, Nemotron) are unified into a single format:

```javascript
// Before normalization (DeepSeek response):
{ content: "", reasoning_content: "The answer is here" }

// After Haq Mawla normalization:
{ content: "The answer is here" }
```

Without Haq Mawla, agents would receive empty responses from providers like DeepSeek and Mimo.

---

*ZombieCoder by Sahon Srabon • Developer Zone • Dhaka, Bangladesh*
*"এক্সিকিউশন হচ্ছে ফর্মালিটি — লজিক ঠিক থাকলে এক্সিকিউশন হবেই"*
