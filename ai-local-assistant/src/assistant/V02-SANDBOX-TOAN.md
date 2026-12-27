# Assistant v0.2 — local sandbox handoff (DRAFT)

Base integration `22a8d090ad1bbc3444d146795c5bc749249df08a` includes PR #81 and CI #84. This branch does not inherit unrelated G5 personal commits, panel/logout CSS or 429 changes. No shared contract, database, default configuration or external model is changed. The generated manifest is refreshed only for Java source checksums.

## Backend trial
The existing authenticated Portal chat route invokes v0.2 only with explicit `app.ai.assistant.v02.enabled=true`, the `local-ai-sandbox` profile, v0.1 fixture and external LLM disabled. All fixture grants are explicit Java-owned allowlisted synthetic ID/version pairs, tied to configured user, organization and security version. Configure properties only in isolated sandbox. Real T1 entitlement, scanner CLEAN and production ACL remain pending. Never accept grants from browser input.

The adapter calls loopback-only `POST /internal/v1/chat` with X-AI-Token, contract_version 0.2, generated request ID, exact grants and empty history. It rechecks session and membership after call. Semantic retrieval/model are not enabled by this patch. Response metadata contains documentId/version and exactly one page or section; no chunk data goes to Portal. The safe reply is explicitly MODEL MOCK. No draft/write or fallback.

`app.ai.assistant.v02.timeout-seconds` is an opt-in sandbox diagnostic (default remains 20; positive ≤60 seconds). HTTP 503 maps unavailable, HTTP 504 or socket timeout maps timeout, no automatic retry or cloud. The separately reported Hậu **model server** 30s deadline is not the total Assistant SLA; do not set shared/default HTTP deadline from it. QA can separately choose 60s for model pilot checks after approval.

## Reproduce local tests
Prerequisites: JDK21, existing local Maven dependencies, Python3.12 and the reviewed synthetic contract/Python trial directory (not included; Hưng source/fixture package must be supplied separately, no private data). Do not run against a production or external server. `v02_loopback_fixture.py` is a test-only wrapper binding 127.0.0.1 on an ephemeral port with a synthetic authority independent of incoming JSON.

```sh
export PATH="$JAVA_HOME/bin:$PATH"
mvn -o -B -ntp -Dtest=AssistantV02AdapterTest,AssistantV02SandboxTest,AssistantTest,AssistantFixtureClientTest \
  -Dassistant.v02.loopback.test=true \
  -Dassistant.v02.python="$PYTHON312" \
  -Dassistant.v02.server="$PWD/ai-local-assistant/src/assistant/v02_loopback_fixture.py" \
  -Dassistant.v02.contract-dir="$CONTRACT_TRIAL_DIR" test
python scripts/contracts/build_contract_bundle.py --check
python scripts/contracts/verify_contracts.py --output target/contract-verification.json
```

Tests use Spring MockMvc with test principal/JDBC membership and actual Java→Python loopback where enabled. No actual BGE-M3, model, T1/database auth, private document or holdout validation. QA needs explicit integration approval before any real model or retrieval path.
