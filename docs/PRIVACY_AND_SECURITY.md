# Privacy Notice, Terms of Use & Security Checklist

## 1. Data Minimization & Non-Collection Policy (Version 1)

This directory strictly avoids collecting sensitive or personal resident data:
- **DO NOT collect:** Aadhaar numbers, personal resident profiles, private staff phone numbers, medical records, complaints containing sensitive personal details, or live police operational information.
- **Public-only contacts:** Only officially published office/institution telephone numbers may be stored in `public_phone`.
- **No emergency-response claims:** Emergency numbers (112, 100, 108, 101) are displayed strictly as informational links. Residents in an emergency must contact official emergency services directly.

## 2. Terms of Use Summary

- Records are provided for public discovery on a best-effort basis with visible `last_verified_at` timestamps and `source_url` references.
- Closed or merged facilities are archived as `inactive` rather than deleted.
- Correction reports submitted by residents undergo human reviewer verification before modifying published records.

## 3. Security & Privacy Implementation Checklist

- [x] Role-based access control (`administrator`, `reviewer`, `data_entry`) with least-privilege permissions.
- [x] Salted password hashing (`bcryptjs`) and signed JWT sessions (enforce HTTPS + strong `JWT_SECRET` in production).
- [x] Input validation and sanitization across all API endpoints and CSV bulk imports.
- [x] Rate limiting on public APIs, authentication endpoints, and correction submissions.
- [x] Security headers via `helmet`.
- [x] Full immutable audit logging (`audit_logs`) tracking who changed a record, when, and why.
- [ ] Production deployment: enable TLS/HTTPS termination, MFA for admin logins, encrypted automated database backups, and periodic backup restore drills.
