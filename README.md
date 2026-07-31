# BC Legal Compensation Equalizer

A financial model comparing lifetime compensation, tax burden and retirement
outcomes for three legal career paths in British Columbia: Big Law, Crown
Counsel, and Legal Services Branch (legal counsel).

Everything is expressed in **constant dollars**. The salary grids are flat
because they are stated in today's money, and the market return input is a
real, post-inflation return. Nothing here is a nominal projection.

## Running it

**Prerequisites:** Node.js 20+

```bash
npm install
npm run dev      # http://localhost:3000
npm run test     # model regression tests
npm run lint     # strict typecheck
npm run build
```

There are no API keys, environment variables or backend services. The whole
model runs in the browser.

## Where the numbers come from

| Input | Source |
| --- | --- |
| Crown counsel grid | [BC salary look-up tool](https://www2.gov.bc.ca/gov/content/careers-myhr/all-employees/pay-benefits/salaries/salarylookuptool/grids), rates effective April 1, 2026 |
| Legal counsel grid | Same, rates effective April 5, 2026, plus the 7% biweekly add to pay per TBO No. 2025-1001 |
| Pension formula | [PSPP](https://pspp.pensionsbc.ca/how-we-calculate-your-pension-for-regular-members) |
| Tax brackets, BPA, CPP, EI, RRSP/TFSA limits | Federal and BC 2026 parameters |

Salary grids are bargained and move. Their effective dates are shown in the
app header so a stale grid is visible rather than silently assumed.

## Model notes

**Tax.** Brackets are stored as tables and accumulated in a loop rather than
carried as precomputed cumulative bases. Federal and BC basic personal amounts
are applied, including the federal claw-back for high earners, along with CPP
and EI split by their actual tax treatment: base CPP and EI are non-refundable
credits, while the CPP enhancement and CPP2 are deductions from income.

**Pension.** PSPP accrues at a flat 1.95% of highest average salary per year of
service for service earned on or after April 1, 2022 — the rate anyone called
today will accrue at. There is no bridge benefit, because the bridge applies
only to service earned before April 1, 2018. Service is capped at 35 years, the
pension cannot commence before age 55, and retiring before the plan's unreduced
date carries an estimated 5%-per-year reduction. The base pension is guaranteed
for life; indexation is conditional on the plan's inflation adjustment account,
which is why it is an input rather than an assumption.

**Partnership.** Big Law is modelled as two explicit branches — makes partner,
never makes partner — blended by an explicit probability. Partnership is the
single largest driver of the result, so treating it as certain answers a
question nobody is actually asking.

**Savings.** All three paths save at the same rate into real account types.
Contributions go to an RRSP first, then a TFSA, then a non-registered account.
Public-sector members have almost no RRSP room because the pension adjustment
consumes it; Big Law fills the RRSP and reinvests the refund. Registered money
is taxed on withdrawal, so paths are compared on **after-tax retirement
income**, the only basis on which a defined-benefit pension, an RRSP and a TFSA
are commensurable.

### Known limits

- No CPP or OAS retirement benefit is credited to any path. All three would
  receive them, so every path is understated similarly.
- The non-registered account ignores accrued capital gains on withdrawal.
- RRSP room is based on current-year rather than prior-year earned income.
- The early-retirement reduction is an estimate; PSPP publishes eligibility
  rules but not a single headline reduction factor.
- Flat-in-real-terms grids are themselves an assumption, and a live one for
  Crown given the BCCCA linkage dispute.

## Layout

```
src/
  data/salaryGrids.ts    published BC salary grids and effective dates
  utils/tax.ts           bracket tables, BPA, CPP/EI
  utils/pension.ts       PSPP benefit formula
  utils/calculations.ts  the career model
  App.tsx                dashboard
```
