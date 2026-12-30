# Contributing to Ledgerly (financial-tracker)

Thanks for your interest in contributing. Ledgerly is a Next.js 15, TypeScript and Supabase personal finance PWA with documented money logic and a demo mode.

## Getting started

```bash
git clone https://github.com/Bineesh627/financial-tracker.git
cd financial-tracker
npm install
cp .env.example .env.local  # fill local Supabase values, never commit secrets
npm run dev
```

See README.md for full setup, architecture and money-logic details.

## Before opening a pull request

- Open an issue first for large changes so the approach can be discussed.
- Keep changes focused: one feature or fix per pull request.
- Run the checks below.

```bash
npm run lint
npm run build
```

## Code style

- TypeScript with strict types; avoid `any` where practical.
- Follow the existing `src/` structure and component naming.
- Money calculations must stay exact and documented; note any logic change in the PR description with examples.
- Update README.md when behaviour, setup or architecture changes.

## Pull request guidelines

- Use a clear title and describe what changed and why.
- Link the related issue if there is one.
- Include screenshots for UI changes.
- Do not include secrets, `.env` files or generated build output.

## Reporting issues

Include steps to reproduce, expected vs actual behaviour, browser/device details and relevant screenshots.
