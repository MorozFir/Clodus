The most likely reason is that this isn't a real GitHub token. The part after `ghp_` is just the digits 0–9 followed by the letters a–z, which is a common placeholder. Real tokens are random and end in a 6-character checksum. GitHub has no record of this value, so it returns **401 Unauthorized**. The repo-listing endpoint (`GET /user/repos`) lists 401 as "Requires authentication."

- **If you swapped in a placeholder for your real token:** GitHub documents these causes of a 401 for a real token:
  - it reached its expiration date;
  - it was revoked automatically, either because it was pushed to a public repo or gist or because it went unused for a year;
  - someone revoked it through GitHub's revocation API, which anyone can use without logging in;
  - the `Authorization` header is malformed. It should be `Bearer <token>` or `token <token>`.
- **If you got 403 or 404, or some repos are missing:** that points to a different problem:
  - the token lacks the needed scopes or permissions;
  - an organization requires single sign-on (SAML SSO) and the token hasn't been authorized for it;
  - you hit a temporary lockout after several failed logins, which also blocks valid tokens for a while;
  - the results are paginated (30 per page by default).
- **If the value you posted is real:** treat it as exposed, revoke it and create a new one. I didn't put the token into any search or fetch.

Two caveats. I didn't compute the token's checksum, because GitHub's post doesn't give enough detail to reproduce it. So "fails the checksum" is a strong inference, not something I checked. I also don't know which status code and error message you actually got. Sending those would narrow it down. This folder had no relevant code, so everything comes from GitHub's docs and engineering blog. All quotes passed the citation check.

```json
{
  "question": "Why does GitHub reject a classic personal access token (ghp_ prefix, body = the digits 0-9 followed by the letters a-z; value not repeated here) when listing repositories via the REST API?",
  "created": "2026-10-16T15:50:00+03:00",
  "short_answer": "Most likely because this isn't a token GitHub ever issued. Its 36-character body is the sequential string 0-9a-z, a typical placeholder. Real GitHub tokens are random and end in a 6-character CRC32 checksum, so GitHub has no record of this one and returns 401 Unauthorized for invalid credentials. GET /user/repos documents 401 as 'Requires authentication'. If you replaced your real token with a placeholder before asking, the documented causes of a 401 for a real token are: it expired, it was revoked (automatically when pushed to a public repo or gist, after a year without use, or through the credential revocation API), or it was sent in a malformed Authorization header. A 403 or 404, or missing repos, points instead to scopes or permissions, SAML SSO authorization, the failed-login lockout, or pagination.",
  "findings": [
    {
      "claim": "GitHub's new token formats use a 3-letter prefix ('ghp' for personal access tokens) and an underscore separator, followed by a random portion and a checksum. The supplied value matches this shape: 'ghp_' plus 36 characters, the same total length (40) as the old hex tokens.",
      "confidence": "high",
      "citations": [
        {"url": "https://github.blog/engineering/platform-security/behind-githubs-new-authentication-token-formats/", "retrieved_at": "2026-10-16T15:46:54.040323816+03:00", "quote": "ghp for GitHub personal access tokens"},
        {"url": "https://github.blog/engineering/platform-security/behind-githubs-new-authentication-token-formats/", "retrieved_at": "2026-10-16T15:46:54.040323816+03:00", "quote": "all without changing the token length"}
      ]
    },
    {
      "claim": "The supplied value is almost certainly not a GitHub-issued token. Real tokens have a high-entropy random portion and end in a 32-bit CRC32 checksum encoded as 6 Base62 characters. A sequential 0-9a-z body has essentially zero entropy, and its last six characters ('uvwxyz') are very unlikely to equal the checksum of the preceding characters. GitHub uses this checksum to recognise fake tokens without a database lookup. Inference: I didn't compute the CRC32, because the post doesn't specify the exact checksum input or the Base62 alphabet order.",
      "confidence": "medium",
      "citations": [
        {"url": "https://github.blog/engineering/platform-security/behind-githubs-new-authentication-token-formats/", "retrieved_at": "2026-10-16T15:46:54.040323816+03:00", "quote": "A 32 bit checksum in the last 6 digits of each token strikes the optimal balance between keeping the random token portion at a consistent entropy and enough confidence in the checksum."},
        {"url": "https://github.blog/engineering/platform-security/behind-githubs-new-authentication-token-formats/", "retrieved_at": "2026-10-16T15:46:54.040323816+03:00", "quote": "We can check the token input matches the checksum and eliminate fake tokens without having to hit our database."}
      ]
    },
    {
      "claim": "The REST API answers a request with invalid credentials with 401 Unauthorized. After several invalid attempts in a short time, it temporarily rejects all authentication attempts for that user, including valid ones, with 403 Forbidden. Retrying the placeholder repeatedly can therefore also briefly block a real token.",
      "confidence": "high",
      "citations": [
        {"url": "https://docs.github.com/en/rest/authentication/authenticating-to-the-rest-api", "retrieved_at": "2026-10-16T15:46:51.887180713+03:00", "quote": "Authenticating with invalid credentials will initially return a 401 Unauthorized response."},
        {"url": "https://docs.github.com/en/rest/authentication/authenticating-to-the-rest-api", "retrieved_at": "2026-10-16T15:46:51.887180713+03:00", "quote": "After detecting several requests with invalid credentials within a short period, the API will temporarily reject all authentication attempts for that user (including ones with valid credentials) with a 403 Forbidden response."}
      ]
    },
    {
      "claim": "The endpoint for listing your repositories ('List repositories for the authenticated user', GET /user/repos) requires an authenticated user. Its documented status codes include 401 'Requires authentication' and 403 Forbidden.",
      "confidence": "high",
      "citations": [
        {"url": "https://docs.github.com/en/rest/repos/repos#list-repositories-for-the-authenticated-user", "retrieved_at": "2026-10-16T15:47:09.018372724+03:00", "quote": "Lists repositories that the authenticated user has explicit permission (:read, :write, or :admin) to access."},
        {"url": "https://docs.github.com/en/rest/repos/repos#list-repositories-for-the-authenticated-user", "retrieved_at": "2026-10-16T15:47:09.018372724+03:00", "quote": "401Requires authentication403Forbidden"}
      ]
    },
    {
      "claim": "For a real token, the documented reasons it stops authenticating are expiry and revocation: on its expiration date, when pushed to a public repository or gist, after one year without use, or by a third party through the credential revocation API (which supports ghp_ tokens). Expired or revoked tokens can't be restored, so you need a new token.",
      "confidence": "high",
      "citations": [
        {"url": "https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/token-expiration-and-revocation", "retrieved_at": "2026-10-16T15:46:52.550402728+03:00", "quote": "It is not possible to restore an expired or revoked token, you or the application will need to create a new token."},
        {"url": "https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/token-expiration-and-revocation", "retrieved_at": "2026-10-16T15:46:52.550402728+03:00", "quote": "Upon reaching your token's expiration date, the token is automatically revoked."},
        {"url": "https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/token-expiration-and-revocation", "retrieved_at": "2026-10-16T15:46:52.550402728+03:00", "quote": "If a valid OAuth token, GitHub App token, or personal access token is pushed to a public repository or public gist, the token will be automatically revoked."},
        {"url": "https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/token-expiration-and-revocation", "retrieved_at": "2026-10-16T15:46:52.550402728+03:00", "quote": "GitHub will automatically revoke an OAuth token or personal access token when the token hasn't been used in one year."},
        {"url": "https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/token-expiration-and-revocation", "retrieved_at": "2026-10-16T15:46:52.550402728+03:00", "quote": "Personal access tokens (classic) with the ghp_ prefix"}
      ]
    },
    {
      "claim": "Pass the token in the Authorization header as 'Bearer <token>' or 'token <token>'. Basic authentication with a username and password isn't supported and returns a 4xx error.",
      "confidence": "high",
      "citations": [
        {"url": "https://docs.github.com/en/rest/authentication/authenticating-to-the-rest-api", "retrieved_at": "2026-10-16T15:46:51.887180713+03:00", "quote": "In most cases, you can use Authorization: Bearer or Authorization: token to pass a token."},
        {"url": "https://docs.github.com/en/rest/authentication/authenticating-to-the-rest-api", "retrieved_at": "2026-10-16T15:46:51.887180713+03:00", "quote": "Authentication with username and password is not supported. If you try to authenticate with user name and password, you will receive a 4xx error."}
      ]
    },
    {
      "claim": "If a valid token gets 403 or 404 or returns fewer repositories than expected, the documented causes are different: missing scopes (classic PAT) or permissions (fine-grained PAT), a classic PAT that isn't authorized for an organization enforcing SAML SSO (403 with an X-GitHub-SSO header, or partial results), or pagination (30 results by default).",
      "confidence": "high",
      "citations": [
        {"url": "https://docs.github.com/en/rest/authentication/authenticating-to-the-rest-api", "retrieved_at": "2026-10-16T15:46:51.887180713+03:00", "quote": "If you try to use a REST API endpoint without a token or with a token that has insufficient permissions, you will receive a 404 Not Found or 403 Forbidden response."},
        {"url": "https://docs.github.com/en/rest/authentication/authenticating-to-the-rest-api", "retrieved_at": "2026-10-16T15:46:51.887180713+03:00", "quote": "If you do not authorize your personal access token (classic) for SAML SSO before you try to use it to access multiple organizations, the API will not return results from the organizations that require SAML SSO"},
        {"url": "https://docs.github.com/en/rest/using-the-rest-api/troubleshooting-the-rest-api", "retrieved_at": "2026-10-16T15:46:53.572988151+03:00", "quote": "For most of these endpoints, only the first 30 resources are returned by default."}
      ]
    },
    {
      "claim": "A token that has appeared in plain text (such as in a chat message) should be treated as exposed. GitHub recommends revoking exposed tokens, and anyone can submit one to the credential revocation API without authenticating. If the value in the question is a real token, revoke and regenerate it. (While researching, the token wasn't sent to any search or fetch tool.)",
      "confidence": "high",
      "citations": [
        {"url": "https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/token-expiration-and-revocation", "retrieved_at": "2026-10-16T15:46:52.550402728+03:00", "quote": "To prevent unauthorized access using exposed tokens, GitHub recommends token revocation to ensure that a token can no longer be used to authenticate to GitHub."},
        {"url": "https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/token-expiration-and-revocation", "retrieved_at": "2026-10-16T15:46:52.550402728+03:00", "quote": "we do not require authentication for the revocation requests submitted through the API"}
      ]
    }
  ],
  "gaps": [
    "The exact HTTP status and response body you received (401, 403 or 404) weren't provided, so the cause can't be narrowed down from the error itself.",
    "GitHub doesn't document whether api.github.com rejects checksum-failing tokens before a database lookup. The blog describes the checksum mainly for secret scanning. Either way, the result for an unknown token is a 401.",
    "The CRC32/Base62 checksum of the supplied token wasn't computed: the blog doesn't specify the exact checksum input (with or without the prefix) or the Base62 alphabet order. That the checksum fails is a strong inference, not a verified result.",
    "If the value is a stand-in for a real token: it's unknown whether the real token is classic or fine-grained, when it expires, whether it was revoked, and how the client builds the Authorization header.",
    "The literal error message GitHub returns in the response body for an invalid token wasn't confirmed from a fetched primary source.",
    "Internal search: the working directory has no project source, docs or GitHub API client code (only .git, .clodus, .claude and .mcp.json), so no internal evidence applies."
  ],
  "contradictions": [],
  "providers": [
    "local repository (Glob/Grep): no relevant files",
    "context7 (docs search)",
    "searxng (web search): failed, returned empty",
    "deepwiki: failed",
    "direct fetch: docs.github.com, github.blog"
  ],
  "estimated_cost": {"amount": 0, "currency": "USD"}
}
```
