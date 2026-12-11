---
paths: ["credentials/**", "nodes/**", "test/**", ".github/**"]
---
# Credentials and secrets

- Credential classes have a `test` request against a cheap authenticated endpoint, a `documentationUrl` pointing at the README's credential section (replace the scaffold's `github.com/org/...` placeholder), an `icon`, and `typeOptions.password: true` on sensitive fields only.
- OAuth2 credential classes have `OAuth2` in the class name, `name` and `displayName`, and `extends = ['oAuth2Api']`.
- Authentication is applied only by the credential. Never build auth headers in node code.
- Node code never reads environment variables or the filesystem; everything comes from parameters and credentials.
- No secrets in code, tests, fixtures, the README or commits. Fixtures use obviously fake values (`test-key-000`).
- Live testing: a Pocket API key for the test account is in Infisical (Otaku Solutions project, env prod, `/n8n-nodes-pocket`). Tests run on the laptop n8n (https://n8n-dev.otakusolutions.io). Write tests (Update Settings, Create Upload URL) only on test members and test recordings. Credentials go into n8n through its REST API or credential screen only. Never print a secret value.
