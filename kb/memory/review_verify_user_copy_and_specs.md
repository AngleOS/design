---
name: review_verify_user_copy_and_specs
description: "When writing user copy, vendor specs, or device-check tables: verify external codes and platform/event claims and never leak raw backend IDs."
verified: 2026-12-20
source: "AngleOS/design#351 (#151, #165, #243, #324); packages/email/src/keycloak.tsx; AngleOS/projects#2093"
---

Verify every external catalog code, platform behaviour claim, and event trigger against an authoritative source before putting it into user-facing copy, spec sheets, or Storybook docs:

- Never guess or invent external vendor codes/names (such as Madeira/Isacord thread numbers) or copy brand hexes into a vendor catalog; cite and check the official chart.
- Map raw backend enum/identifier values (such as Keycloak `credential_type`: `otp`, `webauthn-passwordless`, `recovery-authn-codes`) to human-readable words with proper grammar before rendering them to users.
- State only what is true for every code path that triggers a user-facing notice (e.g. Keycloak `LOGIN_ERROR` fires for wrong OTP and failed passkeys, not only wrong passwords).
- Label unverified device or browser checks as pending/expected rather than plain verified statements, and double-check platform behaviour claims (e.g. macOS trackpad rubber-banding).

## Why

Unverified specs cause real-world defects (wrong embroidery thread colours and false Delta E readings), raw identifiers leak internal jargon into user emails, and inaccurate copy misleads users during security incidents or misleads reviewers into treating unrun device checks as verified.

## Check before pushing

1. Run the `no-slop` checklist (Proof and Leakage checks) on every user-facing string, email template, spec catalog, and Storybook documentation table in the diff.
2. For every rendered template variable or external catalog row, check all possible runtime values and confirm each maps to verified, accurate copy.

Prevention: https://github.com/AngleOS/projects/issues/2093

## Evidence

- 2026-12-13 https://github.com/AngleOS/design/pull/324#pullrequestreview-6318198662 — non-Printful Madeira/Isacord thread numbers and names were fabricated/mismatched against official charts, producing wrong embroidery specs
- 2026-12-11 https://github.com/AngleOS/design/pull/243#pullrequestreview-6293181373 — raw Keycloak `credential_type` leaked into user emails and `LOGIN_ERROR` copy falsely claimed wrong password and security setting changed
- 2026-12-10 https://github.com/AngleOS/design/pull/165#pullrequestreview-6282280647 — unverified "Phone checks" table stated expectations as plain verified facts
- 2026-12-10 https://github.com/AngleOS/design/pull/151#pullrequestreview-6279867622 — story copy falsely claimed "Desktop browsers don't rubber-band" (macOS trackpads do)
