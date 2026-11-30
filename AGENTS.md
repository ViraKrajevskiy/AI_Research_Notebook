# AGENT Instructions

## Secrets and environment files

- Never open, read, parse, search, print, copy, or otherwise inspect environment or secret-configuration files, regardless of filename or extension. This includes `.env`, `.env.*`, `env`, `env.*`, `*.env`, `*.env.*`, backups such as `env.bak` / `.env.bak`, temporary copies, and equivalent variants.
- This prohibition applies to every tool, script, shell command, and AI agent working in this repository. Do not list these files or inspect/report their metadata, contents, values, or presence. Exclude them from file listings, searches, diagnostics, archives, and repository inspections.
- Use `.env.example` or explicitly provided variable names as the only source for environment-variable documentation. Refer to secret values by variable name, never by value. Do not load dotenv files as a side effect when running project commands; inspect command behavior first and use a safe alternative.

