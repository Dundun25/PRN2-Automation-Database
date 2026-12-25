# PRN2 Automation Database — Core Design & Workflow Rules

## 1. Clean & Clear UI Copy
- Keep all labels, dropdown options, buttons, and form controls **short, direct, and clean**.
- **Do NOT** add unnecessary parenthetical explanations or redundant descriptions to labels/options (e.g. use `Visitor`, NOT `Visitor (Read & Download)`; use `Akun aktif`, NOT `Akun aktif (diizinkan login)`).
- **Do NOT** use fictional people's names or random dummy examples in input placeholders (e.g. never use `Budi Santoso` or `budi.santoso`). Use neutral, minimal placeholders (e.g. `username`, `Nama lengkap`) or leave blank when the label is already self-explanatory.
- Avoid verbose helper text or repetitive explanations that clutter the interface and fatigue users.

## 2. Git Workflow
- Always run TypeScript check (`./node_modules/.bin/tsc --noEmit`) and production build (`npm run build`), then commit and push directly to `origin main` once verified.
