# Changelog

All notable changes to this package are listed here. The package follows [semantic versioning](https://semver.org/).

## 0.9.0 (unreleased)

Twelve new tools on CalcBloc API 1.16 (forty in all, every one read-only): the tax interest rates and the interest, surcharges and penalties on tax paid late in six more countries. Every input that worked in 0.8.0 still works. Against an API older than 1.16, the twelve tools answer that the API does not offer them yet, and the other tools work as before.

- **`get_belastingrente_rates`.** The Belastingdienst's belastingrente and invorderingsrente percentages for the Netherlands (`/belastingrente-rates`) from 2012, by effective date with the table cells as printed, including the corporate tax percentage before the Hoge Raad ruling of 16 January 2026. Filters: `table`, `year`, `from`, `to`.
- **`calculate_belastingrente`.** Belastingrente on a Dutch income tax or corporate tax assessment (`/belastingrente`) for tax years 2022 to 2025: whether it applies, the interest period and the interest counted 30/360, rounded down to whole euros per rate period.
- **`get_germany_tax_interest_rates`.** The German § 233a/§ 238(1a) AO interest rates per month (0.3% from 1 January 2027), the § 238(1) rate, the § 240 AO late-payment surcharge and the interest starts for tax years 2019 to 2025 (`/germany-tax-interest-rates`). Arguments: `date`, `tax_year`.
- **`calculate_germany_late_payment`.** Interest after a German tax assessment for tax years 2019 to 2025, or the late-payment surcharge (Säumniszuschlag) on one payment (`/germany-late-payment`, `type=interest` or `type=surcharge`).
- **`get_revenue_interest_rates`.** Irish Revenue's daily interest rates on late payment by tax head and on repayments (`/revenue-interest-rates`), each with its statute or Revenue manual. Filters: `schedule`, `date`.
- **`calculate_ireland_preliminary_tax_interest`.** The Form 11 preliminary tax test and s.1080 interest on late or short payments (`/ireland-preliminary-tax-interest`) for tax years 2023 to 2026, with up to 8 payments.
- **`get_japan_delinquency_tax_rates`.** Japan's delinquency tax (延滞税) rates by calendar year from 2014 as the National Tax Agency publishes them, with the interest tax, refund addition and average lending rates (`/japan-delinquency-tax-rates`).
- **`calculate_japan_delinquency_tax`.** Delinquency tax on national tax paid late (`/japan-delinquency-tax`), with the NTA's rounding, late and amended returns, corrections, determinations and the art. 61(1) exclusion period.
- **`get_spain_interest_rates`.** Spain's interés de demora and interés legal del dinero by year from 2015, with the budget law in force (`/spain-interest-rates`).
- **`calculate_spain_late_filing_surcharge`.** The Spanish late filing surcharge (art. 27 LGT) with interés de demora after 12 months (`/spain-late-filing-surcharge`), filing deadlines 2023 to 2026.
- **`get_italy_legal_interest_rates`.** Italy's legal interest rate by year from 2015, each with its MEF decree in the Gazzetta Ufficiale (`/italy-legal-interest-rates`).
- **`calculate_ravvedimento_operoso`.** Ravvedimento operoso on an Italian tax paid late (`/ravvedimento-operoso`), due dates from 2023: the reduced penalty and the interest at the legal rate by calendar year.
- **Server instructions** name the twelve tools.
- **Tests.** `test/interest2.test.ts` adds schema, behaviour and golden tests on answers captured from the API 1.16 code with the site's own handlers: each endpoint's worked example (Netherlands €102, Germany €285 interest and €300 surcharge, Ireland €671.01, Japan ¥54,000, Spain €1,244.09, Italy €10,420.01), the rates of each authority and one API error per country. `test:schema` and `test:golden` include the new file.

## 0.8.0 (2026-12-30)

Twelve new tools on CalcBloc API 1.15 (twenty-eight in all, every one read-only): the tax authority interest rates and the interest (and penalties) on tax paid late or short in six countries. Every input that worked in 0.7.0 still works. Against an API older than 1.15, the twelve tools answer that the API does not offer them yet, and the other tools work as before.

- **`get_hmrc_interest_rates`.** HMRC's late payment and repayment interest rates (`/hmrc-interest-rates`) as dated ranges from 21 August 2018 (8% and 3% from 24 November 2026), each with its GOV.UK source; `table=ct-instalments` gives the Corporation Tax quarterly instalment rates. Filters: `tax_year`, `from`, `to`.
- **`calculate_hmrc_late_payment_interest`.** UK Self Assessment late payment interest and penalties (`/hmrc-late-payment-interest`) for tax years 2023-24 to 2026-27: the two payments on account and the balancing payment with their payment dates, simple interest day by day at HMRC's rate, and the standard 5% penalties or the Making Tax Digital for Income Tax penalties.
- **`get_india_advance_tax_rules`.** India's advance tax instalments and interest rules (`/india-advance-tax`): sections 234A/B/C of the Income-tax Act, 1961 for 2024-25 and 2025-26 and sections 423/424/425 of the Income-tax Act, 2025 for 2026-27, each with its section in both Acts and its source in the Gazette of India.
- **`calculate_india_advance_tax_interest`.** The interest on short or late advance tax (`/india-advance-tax-interest`): deferment of each instalment (234C/425), default (234B/424) and, where computed, a late return (234A), month by month, with up to 8 payments. Late return interest for 2026-27 is not computed and the answer says why.
- **`get_ird_uomi_rates`.** Inland Revenue's use of money interest rates for New Zealand (`/ird-uomi-rates`), each period with the regulations that set it.
- **`calculate_nz_provisional_tax_interest`.** New Zealand provisional tax use of money interest and late payment penalties (`/nz-provisional-tax-interest`), standard option, tax years 2025 to 2027, with the $60,000 RIT rule and a tax agent's extension.
- **`get_sars_interest_rates`.** The SARS Tables of Interest Rates 1, 2 and 3 (`/sars-interest-rates`) as dated ranges from 2019, by table and year of assessment.
- **`calculate_sars_provisional_tax_penalty`.** South African provisional tax penalties and interest (`/sars-provisional-tax-penalty`) for the 2025 to 2027 years of assessment: the late payment penalty, interest on late payments, the underestimation penalty and interest on underpayment; payments are given with their period.
- **`get_cra_interest_rates`.** The CRA prescribed interest rates by quarter from 2021 Q4 (`/cra-interest-rates`), each quarter with its CRA announcement.
- **`calculate_cra_instalment_interest`.** Canadian instalment interest by the offset method, the instalment penalty and interest on a balance owing (`/canada-instalment-interest`) for tax years 2024 to 2026.
- **`get_ato_interest_rates`.** The ATO general interest charge and shortfall interest charge rates by quarter (`/ato-interest-rates`), with the annual and daily rates as published.
- **`calculate_ato_interest_charge`.** The ATO general interest charge on a late payment, with part-payments, or the shortfall interest charge on an amended assessment (`/ato-interest-charge`), by quarter.
- **Server instructions** name the twelve tools.
- **Tests.** `test/interest.test.ts` adds schema, behaviour and golden tests on answers captured from the API 1.15 code with the site's own handlers: each endpoint's documented example (UK £198.66, India ₹4,900, New Zealand $614.87, South Africa R10,742.20, Canada $233.36, Australia $1,169.76), the current rates of each authority and one API error per country. `test:schema` and `test:golden` include the new file.

## 0.7.0 (2026-12-30)

Two new US tools on CalcBloc API 1.14 (sixteen in all, every one read-only). Every input that worked in 0.6.0 still works. Against an API older than 1.14, the two tools answer that the API does not offer them yet, and the other tools work as before.

- **`get_irs_interest_rates`.** The IRS quarterly interest rates under IRC 6621 (`/irs-interest-rates`) for every quarter from 2020 Q1 to the latest published one (2027 Q1: 8%, Rev. Rul. 2026-25): the underpayment rate, which is also the estimated tax penalty rate, the large corporate underpayment rate, the overpayment rates and the rate on the part of a corporate overpayment over $10,000, each quarter with its Revenue Ruling, Internal Revenue Bulletin and irs.gov link. `year` gives one year's quarters and `date` the quarter in force on a day. Nothing is projected: a date in an unpublished quarter says so.
- **`calculate_estimated_tax_penalty`.** The US estimated tax underpayment penalty (`/estimated-tax-penalty`) by the regular method of Form 2210, for tax years 2024, 2025 and 2026: the required annual payment (90% of this year's tax, 100% or 110% of last year's), the exceptions, the four installments with payments applied to the earliest unpaid one, and the penalty for each installment and rate period with the rate's Revenue Ruling. Weekend and legal-holiday due dates follow Publication 509; withholding is spread evenly unless `withholding_dates` is `actual`; the January 31 rule is an option. For 2026 the answer says that the final Form 2210 instructions are not published yet.
- **Server instructions** name the two tools.
- **Tests.** `test/irs.test.ts` adds schema, behaviour and golden tests on answers captured from the API 1.14 code with the site's own handlers: all 29 quarters, the 2026 quarters (7%, 6%, 7%, 7%), the quarter in force on 2027-02-01 (8%), the 2026 penalty example ($78.15, of which $68.83 on the September installment across the 7% to 8% change on 1 January 2027) and the 2025 110% safe harbor with a Monday payment after a Sunday due date ($0). `test:schema` and `test:golden` include the new file.

## 0.6.0 (2026-12-26)

Tax year 2027 next to 2026, and take-home pay for many more countries (CalcBloc API 1.13). Every input that worked in 0.5.0 still works.

- **Choose the tax year.** `calculate_take_home_pay` and `calculate_employer_cost` accept any year the country's calculator has (`calculation_years` in the API), for example `2026` or `2027` for Poland. Each year uses its own stored figures. A year the calculator does not have returns the years it does have and points to the tax tables.
- **The default year follows the calculator.** Without `year`, the tools now ask the API for the latest year instead of naming the tax-table year. A calculator can move to 2027 on 1 January while its country's 2027 tax tables are still being completed; version 0.5.0 would have kept calculating 2026.
- **Sources match the year.** The official sources and the tax-table link of a calculation are those of the year that was calculated. `compare_countries` shows the tax year the API used on each side.
- **Incomplete 2027 tables say so.** `get_tax_tables` passes on the API's notice for a year that is still being completed: which figures are not published or not checked yet.
- **`list_countries`** shows `calculationYears` for each country.
- **Coverage.** Generated from the live API 1.13.

## 0.5.0 (2026-11-27)

One new tool on CalcBloc API 1.10 (fourteen in all, every one read-only), the verification marker on take-home pay and employer cost, and Denmark, Estonia and Poland. Every input that worked in 0.4.0 still works. Against an API older than 1.10, `get_tax_treaties` answers that the API does not offer treaties yet, and the other tools work as before.

- **`get_tax_treaties`.** The double taxation treaties the API stores for a country (`/tax-treaties`): India's treaties with the United States, Singapore, the United Kingdom, Japan, Australia and Austria. Each treaty comes with the maximum withholding tax the source country may charge on dividends (and the lower rate for a qualifying shareholding), interest, royalties and fees for technical services, each with its condition and article. It also gives each country's relief method (credit or exemption), the signature and entry-into-force dates, whether the MLI modifies the treaty, and the official copy it was read from (IRS, IRAS, HMRC, Japan's Ministry of Finance, the ATO, Austria's Federal Ministry of Finance). With `partner` (an ISO code such as `us`, `uk` or `gb`, or a name), it returns one treaty and quotes each article's wording. Countries are resolved like the other tools' country arguments. A country without treaties returns the countries that have them, and a partner without a stored treaty says so. The answer says that nothing is computed and that domestic rates, beneficial ownership, the MLI principal purpose test and anti-abuse rules still apply. It ends with the credit footer and the "not tax advice" note.
- **Verification marker.** `calculate_take_home_pay` and `calculate_employer_cost` show how a calculation on CalcBloc's shared take-home engine was verified. They say either "checked against an official worked example" (`official-example`: Estonia, Poland) or "computed from the law text; no official example is published" (`law-text`: Denmark), followed by the official URLs from the API's first note. The marker appears in the text and as `verification` (`status`, `label`, `urls`) in the structured result. It is null for countries with their own engine. `list_countries` with a country shows the same status for each calculation.
- **Denmark, Estonia and Poland.** These countries now have take-home pay, employer cost and comparison. Their options pass through the generic `options` argument and are checked against `/countries` like every other country's: Denmark `municipality` (kommune number or name, e.g. "København"), `church` and `atp_hours`; Estonia `funded_pension` (by value or label, e.g. "6%") and `pension_age`; Poland `accident_rate_pct` and `commuter`.
- **Coverage.** Generated from the API 1.10 code (`node scripts/gen-coverage.mjs --site=../calcbloc`, since 1.10 is not live yet): 217 countries with tax tables, tax facts and tax calendars (from 133); 15 with take-home pay, 14 with employer cost, 15 in the comparison. The scope note now says that the double-tax relief amount is not computed, and points to `get_tax_treaties` for the treaty withholding limits. The README coverage block lists the tax treaties.
- **Tests.** `test/phase4.test.ts` adds schema, behaviour and golden tests on responses captured from the API 1.10 code with the site's own handlers: India's six treaties (India-US dividends 15% under Article 10(2)(a), India-Japan 10% throughout, India-UK in force 1993-10-25), the partner spellings, a country without treaties, an API without `/tax-treaties`, Estonia take-home pay (EMTA worked examples), Poland employer cost (biznes.gov.pl worked example) and Denmark (law text). The stdio test calls the new tool and checks the marker through the SDK's output validation. `test:schema` and `test:golden` include the new file. 132 tests in all.

## 0.4.0 (2026-11-27)

Six new tools on CalcBloc API 1.9 (thirteen in all, every one read-only). Every input that worked in 0.3.0 still works. The new tools need API 1.9, which calcbloc.com has served since 2026-11-26.

- **`calculate_import_duty`.** Duties, import VAT, excise and landed cost of one import into the UK, an EU member state, the United States or India, from the official tariffs the API serves (UK Trade Tariff, EU TARIC, US HTS, India's Customs Tariff), with the preference that applies for the origin and proof of origin, extra duties (Section 301 and 232, anti-dumping) and entry fees. Totals say when they are incomplete (excise code missing, exporter-specific duties). The credit footer says the result is not a customs ruling.
- **`get_tariff`.** The tariff lines for a commodity code, with duty rates and preferences grouped by duty, or for one origin only its best preference.
- **`list_trade_agreements`.** The trade agreements and preference schemes in a tariff, or one agreement with its rules of origin and official sources.
- **`get_tax_calendar`.** A country's tax year (start, end, days left), the next tax year, enacted and announced changes with their official sources, and the next budget date when one is published; without a country, one line per country.
- **`search_tax_facts`.** Tax facts (API v2 facts) by country, region, jurisdiction and tax type, for example UK income tax bands or California sales and use tax.
- **`calculate_cross_border_equity`.** An RSU vest or option exercise split between the countries a mobile employee worked in from grant to vest (workday sourcing, each country's own rule such as Treas. Reg. § 1.861-4 or HMRC's relevant period), with each share's estimated tax for 10 countries and the double-tax relief flagged.
- **Coverage.** Generated from `/api/v1/countries` of API 1.9: 133 countries with tax tables, tax facts and tax calendars; the calculation counts are unchanged. The scope note now says that cross-border salary withholding and treaty rates are not supported yet.
- **Tests.** `test/phase3.test.ts`: schema, behaviour and golden tests on responses captured from API 1.9 (UK coffee from India under the India-UK CETA, German screws from China, US furniture from China with the Section 301 duty, the UK 2026-27 tax calendar, US→UK RSUs and Canada→US options). 115 tests in all.

## 0.3.0 (2026-11-22)

Two new tools on CalcBloc API 1.8 (`/supplemental-withholding` and `/equity-tax`). Every input that worked in 0.2.0 still works. Against an API older than 1.8 the new tools answer that the API does not offer them yet.

- **`calculate_supplemental_withholding`.** Tax withheld on a bonus, commission, RSU vest, stock option exercise or lump sum paid on top of a regular salary, using the country's official method (IRS Pub 15 flat 22% and the mandatory 37% over $1 million, HMRC cumulative PAYE, CRA T4127 bonus method, ATO Schedule 5, IRD extra-pay rates and others), line by line, next to the final tax the payment adds at the person's real rates. 12 countries: `sg`, `fr`, `nl`, `es`, `de`, `us`, `uk`, `au`, `nz`, `ca`, `ie`, `in`. Australia takes `bonus`, `commission` and `lump_sum` only; Ireland has no `option_exercise`.
- **`calculate_equity_tax`.** Income tax, social security and withholding when RSUs vest or options are exercised, and capital gains tax on a sale, with flags (AMT exposure, scheme conditions assumed) and alternative scenarios (qualifying vs disqualifying ISO disposition). 5 countries: `us` (rsu, nso, iso), `uk` (rsu, emi, csop, unapproved_option), `au` (ess_upfront, ess_deferred, rsu), `ca` (stock_option), `in` (esop, rsu).
- **Same checks as the other calculations.** Short codes, names and older keys for the country; region names and codes, required where the API requires them (supplemental: `us`, `ca`; equity: `ca`) and checked before any request; options validated against each country's parameters, with the API's aliases and labels (`filing_status` "married", `readily_convertible` "no", UK region "England & Northern Ireland"). A payment type or instrument the country does not have returns that country's list, and an unsupported country returns the countries that are supported, both from `/countries`. `type` and `instrument` are enums in the input schemas.
- **Credit footer** on both tools: tax year, the official sources the API returns for the figures, the calcbloc.com page (the bonus or stock option calculator where the API names one, otherwise the country's tax-table page), "Data by CalcBloc" and the estimate disclaimer. Structured output schemas for both.
- **`list_countries`** shows, per country, whether supplemental withholding and equity tax are available (`supplementalWithholding`, `equityTax`), and for one country its payment types, instruments, regions and options.
- **Scope note and coverage.** `scripts/gen-coverage.mjs` now also generates the supplemental and equity country lists, payment types, instruments and region requirements, and the scope note quoted by the calculation tools and the README: bonus and equity questions go to the new tools; cross-border (multi-country) withholding is still not supported.
- **Tests.** `test/phase2.test.ts`: schema tests (countries, required parameters, enums, scope note), behaviour tests (aliases, region errors, unsupported countries, types and instruments, pass-through of API errors) and golden tests on responses captured from the API 1.8 code: the US $1 million rule (22% to $1 million, 37% above), a $10,000 bonus at the 24% bracket, UK PAYE, German § 39b, HMRC ETASSUM57030 Example 1 (EMI, £2,000 charged), a US RSU vest and IRS Pub 525 Example 8 (ISO). `test:schema` and `test:golden` run them in CI.

## 0.2.0 (2026-11-21)

Fixes for the issues found in the CorpusIQ review. Every input that worked in 0.1.x still works.

- **Region requirement is stated and checked.** The descriptions of `calculate_take_home_pay` and `calculate_employer_cost` name the countries where `region` is required (generated from `GET /api/v1/countries`: take-home pay `us`, `ca`; employer cost `us`, `au`, `ca`). A call without the region now fails at once, before any API request, with every valid code and its name (`ca (California)`, `ny (New York)` …). An unknown region lists the codes and names too, and region names work as well as codes ("California"). `compare_countries` documents `region_a` / `region_b` with their defaults.
- **Consistent codes and option values.** Countries are shown and documented by their short code: ISO 3166-1 alpha-2 in lower case, with the UK as `uk` (`gb` also works). Examples: `nz` instead of `new-zealand`, `de` instead of `germany`. Older keys, ISO codes and English names keep working. Option values accept common spellings and labels, case-insensitively: `filing_status` `married`, `married_joint` or "Married filing jointly" mean `mfj`, and `head_of_household` means `hoh`. They come from the API's own alias lists (API 1.7), with a built-in fallback for older API versions. The `filing_status: "married"` example is corrected to `mfj` everywhere.
- **Generated coverage.** Tool descriptions, the README coverage block and the manifest descriptions quote counts generated by `scripts/gen-coverage.mjs` from `/api/v1/countries`. Today: 41 countries with tax tables, 12 with take-home pay, 11 with employer cost and 12 in the comparison; France has take-home pay and compare only. `list_countries` now reports employer-cost and compare counts and each country's short code (`shortCode`), and marks required regions.
- **Scope note.** The calculation tools and the README say that equity compensation (RSUs, stock options), bonus and supplemental withholding, and cross-border withholding are not supported yet.
- **Rate limits.** Limit messages no longer state fixed numbers: they quote the daily limit the API reports (`X-RateLimit-Limit`) and say to get a free key (email only) and set `CALCBLOC_API_KEY`. The API's keyless allowance went up from 50 a day / 5 a minute to 300 a day / 20 a minute (API 1.7).
- **CI.** Pull requests now also run a coverage check (the generated text must match the API capture), schema tests (descriptions, enums, region requirement, no invalid examples) and golden tests: a $100,000 single filer in California, 2026, checked against IRS Rev. Proc. 2025-32, Pub 15/15-T, EDD DE 44 and FTB figures.

## 0.1.3 (2026-11-13)

- Country codes and local names for Ukraine (UA, Ukraina, Україна), Liechtenstein (LI), Serbia (RS, Srbija, Србија) and Türkiye (TR, Turkiye), now that calcbloc.com publishes their tax tables (41 countries).

## 0.1.2 (2026-11-13)

- The API key can also come from `CLAUDE_PLUGIN_OPTION_CALCBLOC_API_KEY`, the name the CalcBloc Claude plugin passes its optional key setting under. `CALCBLOC_API_KEY` still comes first. Empty values and placeholders a client left unsubstituted (such as `${user_config.calcbloc_api_key}`) count as no key, so the free allowance is used instead of every request failing with an invalid key.
- Trailing slashes in `CALCBLOC_API_URL` are trimmed with a loop instead of a regular expression that CodeQL flagged as slow on long runs of `/` (js/polynomial-redos).
- Repository: Dependabot (npm and GitHub Actions, weekly, grouped) and CodeQL code scanning are enabled.

## 0.1.1 (2026-11-13)

Documentation and release process only; the server is unchanged.

- README: install with `npx -y calcbloc-mcp` (the package is on npm and in the official MCP Registry), with npm, MCP Registry and licence badges. The npm page now shows this README instead of the pre-release "not yet published" note.
- Releases: version tags stage the package on npm through trusted publishing (approved by a maintainer on npmjs.com), and a separate, manually run workflow publishes `server.json` to the MCP Registry after approval.

## 0.1.0 (2026-11-13)

First version.

- Rate limits without a key: when the 50-a-day allowance runs out (429, or `X-RateLimit-Remaining: 0` on a keyless request), tool errors say the free allowance without a key is used up and "Add your free API key", link to the keys page and name the `CALCBLOC_API_KEY` variable; no further requests are sent until the limit resets.
- MCP server over stdio, built on the MCP TypeScript SDK v2 (`@modelcontextprotocol/server` 2.4, MCP specification 2026-07-28).
- Tools: `calculate_take_home_pay`, `calculate_employer_cost`, `compare_countries`, `get_tax_tables` and `list_countries`, all read-only, with input and output schemas and structured results.
- Every result states the tax year, the official source URLs for the rates used, the calcbloc.com page and the credit "Data by CalcBloc", with an "estimate, not tax advice" note.
- Country names, codes and common aliases (ISO codes and some local names, such as Deutschland, Hrvatska or Eesti) for all 37 countries; region names or codes; country-specific options validated against the live parameter list from `GET /api/v1/countries`.
- Clear messages for countries that have tax tables but no calculation yet, for earlier tax years, and for rate limits (with a link to the free API key).
- Optional `CALCBLOC_API_KEY`, `CALCBLOC_DATA_DIR` (offline tax tables from the CalcBloc data files), `CALCBLOC_API_URL` and `CALCBLOC_TIMEOUT_MS`.
- In-memory caching of the country list and tax tables (six hours).
