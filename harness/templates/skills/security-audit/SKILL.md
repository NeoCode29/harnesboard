---
name: security-audit
description: Checklist validasi input, autentikasi PAT/JWT, RBAC, sanitasi XSS, dan manajemen secret sesuai docs/context/SECURITY.md.
---

# Skill: Security Audit

## Checklist Wajib Sebelum `submit_context_report`
1. **Validasi Input:** Seluruh payload API dan argumen tool divalidasi dengan skema Zod ketat.
2. **Autentikasi & RBAC:** Endpoint terproteksi memverifikasi sesi/PAT (`401`) dan keanggotaan board (`403`) sebelum memproses data.
3. **Kerahasiaan:** Tidak ada `passwordHash`, `tokenHash`, plaintext PAT, atau secret `.env` yang dikembalikan di respons API maupun di-commit ke Git.
4. **Anti Path Traversal & XSS:** Validasi nama file/path terhadap `..`, sanitasi konten HTML/CSS statis dari `<script>`/`on*`/`javascript:`, dan gunakan `<iframe sandbox="" />`.
