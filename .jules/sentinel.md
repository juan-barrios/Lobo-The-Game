# Sentinel Journal 🛡️

## 2025-02-12 - Frontend Input Validation for Security
**Vulnerability:** User input for player names and room codes was not sanitized or validated in the application logic (`GameContext.tsx`). While frontend forms (`LandingPage.tsx`) had basic checks, direct calls to context functions (e.g., via console or modified code) could inject invalid data or potentially malicious scripts (though React handles escaping, defense-in-depth is key).
**Learning:** Even in "serverless" client-side apps using Firebase, input validation should be centralized in the logic layer, not just the UI layer. This ensures that any entry point to the data store enforces the same rules.
**Prevention:** Created a centralized `validation.ts` utility and enforced it within `GameContext.tsx` before any database operations.
