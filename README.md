# CalcBloc MCP server: take-home pay, employer cost and official tax tables for AI assistants

[![npm version](https://img.shields.io/npm/v/calcbloc-mcp)](https://www.npmjs.com/package/calcbloc-mcp)
[![MCP Registry](https://img.shields.io/badge/MCP_Registry-io.github.itmarkerz%2Fcalcbloc--mcp-blue)](https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.itmarkerz/calcbloc-mcp)
[![License: MIT](https://img.shields.io/npm/l/calcbloc-mcp)](LICENSE)
[![itmarkerz/calcbloc-mcp MCP server](https://glama.ai/mcp/servers/itmarkerz/calcbloc-mcp/badges/score.svg)](https://glama.ai/mcp/servers/itmarkerz/calcbloc-mcp)

`calcbloc-mcp` is a [Model Context Protocol](https://modelcontextprotocol.io) (MCP) server that lets AI assistants work out take-home pay, employer cost, cross-country salary comparisons, the tax withheld on a bonus and the tax on RSUs and stock options, and look up official income tax and social security tables and double taxation treaty rates, using [CalcBloc](https://calcbloc.com/?utm_source=calcbloc-mcp&utm_medium=readme&utm_campaign=itmarkerz-oss) data. It covers the United States (all states), the United Kingdom, Canada, Australia, India, Germany, France, Spain, the Netherlands and every other country listed under [Coverage](#coverage). Every answer states the tax year, links the official government sources behind the rates, and carries the credit "Data by CalcBloc".

CalcBloc is a product of [itmarkerz technologies](https://itmarkerz.co.in/?utm_source=calcbloc-mcp&utm_medium=readme&utm_campaign=itmarkerz-oss).

Install with `npx -y calcbloc-mcp` ([npm package](https://www.npmjs.com/package/calcbloc-mcp)). The server is listed in the official [MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.itmarkerz/calcbloc-mcp) as `io.github.itmarkerz/calcbloc-mcp`.

## Contents

- [What it does](#what-it-does)
- [Quick start](#quick-start)
- [Set up your AI client](#set-up-your-ai-client)
- [Tools](#tools)
- [Sample calls](#sample-calls)
- [Configuration](#configuration)
- [Limits and caching](#limits-and-caching)
- [Offline tax tables](#offline-tax-tables)
- [Development](#development)
- [Data, licence and credit](#data-licence-and-credit)

## What it does

Ask your assistant things like:

- "What is my take-home pay on $85,000 in California, filing single?"
- "How much does it cost a German employer to hire someone on €60,000?"
- "Compare £50,000 in Scotland with the same salary in Germany."
- "Show me the 2026 Ontario income tax brackets and where they come from."
- "What are the UK National Insurance thresholds for 2026-27?"
- "How much of my $20,000 bonus will be withheld in New York, and will I owe more at tax time?"
- "I exercise 1,000 EMI options worth £12 a share with an exercise price of £3: what tax do I pay?"
- "What is the maximum withholding tax on royalties paid from India to a UK company under the treaty?"

The server provides forty read-only tools:

| Tool | What it returns |
| --- | --- |
| `calculate_take_home_pay` | Net pay after income tax and employee contributions, with a yearly, monthly and weekly breakdown |
| `calculate_employer_cost` | Salary plus employer social security, payroll taxes and other on-costs |
| `compare_countries` | The same salary in two countries, converted at the European Central Bank reference rate |
| `calculate_supplemental_withholding` | Tax withheld on a bonus, commission, RSU vest, option exercise or lump sum, next to the final tax it adds |
| `calculate_equity_tax` | Tax on RSUs and stock options at vest or exercise and on sale, with flags and alternative scenarios |
| `calculate_cross_border_equity` | An RSU vest or option exercise split between the countries worked in, with each share's estimated tax |
| `calculate_import_duty` | Duties, import VAT, excise and landed cost of one import into the UK, the EU, the US or India |
| `get_tariff` | Tariff lines of a commodity code: duty rates, preferences, quotas and extra duties |
| `list_trade_agreements` | Trade agreements and preference schemes in a tariff, with rules of origin and official links |
| `get_tax_tables` | Official tax tables (bands, allowances, contribution rates and thresholds) for a country, year and region |
| `search_tax_facts` | Tax-table figures as facts, filtered by country, tax type, jurisdiction, level and year |
| `get_tax_calendar` | Tax year in force, next tax year, enacted and announced changes and the next budget |
| `get_tax_treaties` | Double taxation treaty withholding limits (dividends, interest, royalties, technical fees), relief method, dates and MLI status |
| `get_irs_interest_rates` | IRS quarterly interest rates since 2020 (underpayment, overpayment, large corporate), each with its Revenue Ruling |
| `calculate_estimated_tax_penalty` | US estimated tax underpayment penalty (Form 2210, regular method) for 2024 to 2026, per installment and rate period |
| `get_hmrc_interest_rates` | HMRC late payment and repayment interest rates since 2018 (and the Corporation Tax instalment rates), each range with its GOV.UK source |
| `calculate_hmrc_late_payment_interest` | UK Self Assessment late payment interest and penalties (standard or Making Tax Digital) for 2023-24 to 2026-27 |
| `get_india_advance_tax_rules` | India's advance tax instalments and interest rules (234A/B/C, 423/424/425) for 2024-25 to 2026-27, with sections in both Acts |
| `calculate_india_advance_tax_interest` | India interest on short or late advance tax (234B/234C, 424/425) and, where computed, a late return, month by month |
| `get_ird_uomi_rates` | Inland Revenue (New Zealand) use of money interest rates since 2019, each with its regulations |
| `calculate_nz_provisional_tax_interest` | New Zealand provisional tax use of money interest and late payment penalties (standard option) for 2025 to 2027 |
| `get_sars_interest_rates` | SARS interest rate Tables 1, 2 and 3 (prescribed rate, credit amounts, official rate) since 2019 |
| `calculate_sars_provisional_tax_penalty` | South African provisional tax penalties and interest for the 2025 to 2027 years of assessment |
| `get_cra_interest_rates` | CRA prescribed interest rates by quarter since 2021 Q4 (overdue taxes, overpayments, taxable benefit, PLOI) |
| `calculate_cra_instalment_interest` | Canadian instalment interest, instalment penalty and balance-owing interest for 2024 to 2026 |
| `get_ato_interest_rates` | ATO general interest charge (GIC) and shortfall interest charge (SIC) rates by quarter, annual and daily as published |
| `calculate_ato_interest_charge` | ATO GIC on a late payment (with part-payments) or SIC on an amended assessment, by quarter |
| `get_belastingrente_rates` | Belastingdienst belastingrente and invorderingsrente percentages since 2012 (Netherlands), as printed, with the Hoge Raad corporate tax ruling |
| `calculate_belastingrente` | Dutch belastingrente on an income tax or corporate tax assessment for 2022 to 2025 (30/360, whole euros) |
| `get_germany_tax_interest_rates` | German § 233a/§ 238 AO interest rates per month (0.3% from 2027), the § 240 late-payment surcharge and interest starts for 2019 to 2025 |
| `calculate_germany_late_payment` | German interest after an assessment (2019 to 2025) or late-payment surcharge (Säumniszuschlag) |
| `get_revenue_interest_rates` | Irish Revenue daily interest rates on late payment by tax head (since 1963) and on repayments, each with its statute |
| `calculate_ireland_preliminary_tax_interest` | Irish preliminary tax test (90%/100%/105%) and interest on late income tax for 2023 to 2026 |
| `get_japan_delinquency_tax_rates` | Japan delinquency tax (延滞税) rates by year since 2014, with interest tax and refund addition rates (NTA) |
| `calculate_japan_delinquency_tax` | Japan delinquency tax on national tax paid late, with the NTA's rounding and the art. 61(1) exclusion |
| `get_spain_interest_rates` | Spain interés de demora and interés legal del dinero by year since 2015, with the budget law in force |
| `calculate_spain_late_filing_surcharge` | Spanish late filing surcharge (art. 27 LGT) with interest after 12 months, deadlines 2023 to 2026 |
| `get_italy_legal_interest_rates` | Italy legal interest rate (tasso legale) by year since 2015, each with its MEF decree in the Gazzetta Ufficiale |
| `calculate_ravvedimento_operoso` | Italian ravvedimento operoso on a late tax payment: reduced penalty and legal-rate interest by year |
| `list_countries` | Supported countries, tax years, regions and the options each calculation accepts |

Calculations run on CalcBloc's public API ([calcbloc.com/developers](https://calcbloc.com/developers?utm_source=calcbloc-mcp&utm_medium=readme&utm_campaign=itmarkerz-oss)), the same engines and data as the calculators on calcbloc.com. Every result includes:

- the **tax year** the figures apply to;
- the **official source URLs** (government or statutory publications) for the rates used, with the date each was last checked;
- the **calcbloc.com page** for the result (calculator or tax-table page);
- the credit **"Data by CalcBloc"** and a short note that the figures are an estimate, not tax advice.

### Coverage

<!-- coverage:start -->
<!-- Generated by scripts/gen-coverage.mjs from GET /api/v1/countries. Do not edit by hand. -->
217 countries with official tax tables; 95 with take-home pay calculations; 94 with employer cost; 26 in the cross-country comparison (France: take-home pay and compare only, no employer cost yet); 12 with supplemental (bonus) withholding; 5 with equity compensation tax (RSUs and stock options); 10 with cross-border equity estimates for mobile employees.

- **Take-home pay** (`calculate_take_home_pay`): `ua`, `rs`, `is`, `li`, `tr`, `mt`, `lt`, `bg`, `cy`, `hr`, `ee`, `sk`, `ro`, `no`, `cz`, `lu`, `pl`, `hu`, `fi`, `si`, `at`, `se`, `ch`, `dk`, `pt`, `ae`, `sg`, `fr`, `nl`, `es`, `de`, `us`, `uk`, `au`, `nz`, `ca`, `ie`, `in`, `jp`, `kr`, `br`, `co`, `sa`, `qa`, `kw`, `il`, `za`, `cn`, `vn`, `ph`, `lk`, `np`, `py`, `bo`, `jm`, `eg`, `ng`, `pe`, `pa`, `do`, `kz`, `ge`, `am`, `az`, `uz`, `rw`, `mu`, `bw`, `mk`, `al`, `ad`, `hk`, `tw`, `bn`, `ci`, `cm`, `bb`, `bz`, `gy`, `fj`, `vu`, `sc`, `je`, `ky`, `gg`, `kn`, `lc`, `aw`, `cu`, `vi`, `gu`, `ai`, `as`, `mp`, `bq`.
- **Employer cost** (`calculate_employer_cost`): `ua`, `rs`, `is`, `li`, `tr`, `mt`, `lt`, `bg`, `cy`, `hr`, `ee`, `sk`, `ro`, `no`, `cz`, `lu`, `pl`, `hu`, `fi`, `si`, `at`, `se`, `ch`, `dk`, `pt`, `ae`, `sg`, `nl`, `es`, `de`, `us`, `uk`, `au`, `nz`, `ca`, `ie`, `in`, `jp`, `kr`, `br`, `co`, `sa`, `qa`, `kw`, `il`, `za`, `cn`, `vn`, `ph`, `lk`, `np`, `py`, `bo`, `jm`, `eg`, `ng`, `pe`, `pa`, `do`, `kz`, `ge`, `am`, `az`, `uz`, `rw`, `mu`, `bw`, `mk`, `al`, `ad`, `hk`, `tw`, `bn`, `ci`, `cm`, `bb`, `bz`, `gy`, `fj`, `vu`, `sc`, `je`, `ky`, `gg`, `kn`, `lc`, `aw`, `cu`, `vi`, `gu`, `ai`, `as`, `mp`, `bq`.
- **Compare** (`compare_countries`): `is`, `li`, `ee`, `sk`, `no`, `cz`, `pl`, `hu`, `fi`, `si`, `se`, `ch`, `dk`, `sg`, `fr`, `nl`, `es`, `de`, `us`, `uk`, `au`, `nz`, `ca`, `ie`, `in`, `kr`.
- **Supplemental withholding** (`calculate_supplemental_withholding`: tax withheld on a bonus, commission, RSU vest, option exercise or lump sum, next to the final tax it adds): `sg`, `fr`, `nl`, `es`, `de`, `us`, `uk`, `au`, `nz`, `ca`, `ie`, `in`.
- **Equity tax** (`calculate_equity_tax`: RSUs and stock options at vest or exercise, and on sale): `us` (rsu, nso, iso), `uk` (rsu, emi, csop, unapproved_option), `au` (ess_upfront, ess_deferred, rsu), `ca` (stock_option), `in` (esop, rsu).
- **Cross-border equity** (`calculate_cross_border_equity`: an RSU vest or option exercise split between the countries worked in from grant to vest, with each share's estimated tax): tax estimates for `sg`, `nl`, `es`, `de`, `us`, `uk`, `au`, `ca`, `ie`, `in`; the split itself works for every country.
- **Tax tables** (`get_tax_tables`) and **tax facts** (`search_tax_facts`): all 217 countries; the others say so and link their tax tables when a calculation is asked for.
- **Tax calendar** (`get_tax_calendar`: tax year, next tax year, enacted and announced changes, next budget): all 217 countries.
- **Import duty, tariffs and trade agreements** (`calculate_import_duty`, `get_tariff`, `list_trade_agreements`): imports into the UK, the EU (any member state), the United States and India, as the API's tariff data allows.
- **Tax treaties** (`get_tax_treaties`: withholding limits on dividends, interest, royalties and technical fees, relief method, dates and MLI status): the double taxation treaties the API stores (India's with the United States, Singapore, the United Kingdom, Japan, Australia and Austria in API 1.10).
- **`region` is required** for take-home pay in `us`, `ca`; for employer cost in `us`, `au`, `ca`; for supplemental withholding in `us`, `ca`; for equity tax in `ca`. A missing or unknown region returns the valid codes and names.
- Not yet supported: cross-border salary withholding (multi-country payroll), and the double-tax relief amount (get_tax_treaties lists the treaty withholding limits CalcBloc stores).

`list_countries` always shows the live list.
<!-- coverage:end -->

## Quick start

Requirements: [Node.js](https://nodejs.org) 20 or newer.

```bash
npx -y calcbloc-mcp
```

The server talks MCP over stdio, so you normally do not run it yourself: you add it to your AI client with the snippets below, and the client starts it when needed. No API key is required. A free key raises the daily limit (see [Limits and caching](#limits-and-caching)).

### Remote server (no install)

The same tools are also hosted at **`https://calcbloc.com/mcp`** (Streamable HTTP, no sign-in). Use it in clients that connect to MCP servers by URL, such as custom connectors on claude.ai or Claude Desktop (**Settings > Connectors > Add custom connector**), or in Claude Code:

```bash
claude mcp add --transport http calcbloc https://calcbloc.com/mcp
```

Without a key, each address gets 500 tool API calls a day (30 a minute) within a shared daily total. To use your own free key (5,000 a day), send it as the `X-API-Key` header, for example `claude mcp add --transport http calcbloc https://calcbloc.com/mcp --header "X-API-Key: your-free-key"`, or as `Authorization: Bearer your-free-key`.

## Set up your AI client

All clients use the same command, `npx -y calcbloc-mcp`. The `CALCBLOC_API_KEY` entry is optional: leave it out, or paste your free key from [calcbloc.com/developers/keys](https://calcbloc.com/developers/keys?utm_source=calcbloc-mcp&utm_medium=readme&utm_campaign=itmarkerz-oss).

### Claude Desktop

Open **Settings > Developer > Edit Config** and add the server to `claude_desktop_config.json` (macOS: `~/Library/Application Support/Claude/`, Windows: `%APPDATA%\Claude\`, Linux: `~/.config/Claude/`):

```json
{
  "mcpServers": {
    "calcbloc": {
      "command": "npx",
      "args": ["-y", "calcbloc-mcp"],
      "env": {
        "CALCBLOC_API_KEY": "your-free-key"
      }
    }
  }
}
```

Quit and restart Claude Desktop.

### Claude Code

```bash
claude mcp add --transport stdio calcbloc -- npx -y calcbloc-mcp
```

With an API key, available in all your projects:

```bash
claude mcp add --transport stdio --scope user --env CALCBLOC_API_KEY=your-free-key calcbloc -- npx -y calcbloc-mcp
```

To share it with a project, add it to `.mcp.json` at the project root and keep the key in your environment:

```json
{
  "mcpServers": {
    "calcbloc": {
      "command": "npx",
      "args": ["-y", "calcbloc-mcp"],
      "env": { "CALCBLOC_API_KEY": "${CALCBLOC_API_KEY:-}" }
    }
  }
}
```

### Cursor

Add to `~/.cursor/mcp.json` (all projects) or `.cursor/mcp.json` (one project):

```json
{
  "mcpServers": {
    "calcbloc": {
      "command": "npx",
      "args": ["-y", "calcbloc-mcp"],
      "env": { "CALCBLOC_API_KEY": "your-free-key" }
    }
  }
}
```

### VS Code (GitHub Copilot)

Add to `.vscode/mcp.json`, or run **MCP: Add Server** from the Command Palette. VS Code asks for the key the first time and stores it securely:

```json
{
  "inputs": [
    {
      "type": "promptString",
      "id": "calcbloc-api-key",
      "description": "CalcBloc API key (optional, leave empty for anonymous use)",
      "password": true
    }
  ],
  "servers": {
    "calcbloc": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "calcbloc-mcp"],
      "env": { "CALCBLOC_API_KEY": "${input:calcbloc-api-key}" }
    }
  }
}
```

Or from a terminal, without a key:

```bash
code --add-mcp '{"name":"calcbloc","type":"stdio","command":"npx","args":["-y","calcbloc-mcp"]}'
```

### Windsurf and Devin

Devin Desktop and Devin CLI read `~/.config/devin/mcp_config.json` (Windows: `%APPDATA%\devin\mcp_config.json`) or `.devin/mcp_config.json` in a project. Windsurf uses the same `mcpServers` format in its MCP settings (raw config):

```json
{
  "mcpServers": {
    "calcbloc": {
      "command": "npx",
      "args": ["-y", "calcbloc-mcp"],
      "env": { "CALCBLOC_API_KEY": "your-free-key" }
    }
  }
}
```

### OpenAI Codex (CLI, IDE extension and app)

```bash
codex mcp add calcbloc -- npx -y calcbloc-mcp
```

or in `~/.codex/config.toml`:

```toml
[mcp_servers.calcbloc]
command = "npx"
args = ["-y", "calcbloc-mcp"]

[mcp_servers.calcbloc.env]
CALCBLOC_API_KEY = "your-free-key"
```

### Other MCP clients

Any client that can start a local (stdio) MCP server works: use the command `npx` with the arguments `-y calcbloc-mcp`, and optionally set `CALCBLOC_API_KEY` in its environment.

## Tools

All tools are read-only and idempotent, and declare an output schema; results come back as readable text plus `structuredContent` that matches the schema.

### `calculate_take_home_pay`

| Argument | Type | Notes |
| --- | --- | --- |
| `country` | string, required | Short code (ISO 3166-1 alpha-2 in lower case; the UK is `uk`, `gb` also works): `us`, `uk`, `ca`, `in`, `de`, `nz`, or the name ("United Kingdom"). Older keys such as `new-zealand` still work. |
| `gross_salary` | number, required | Gross salary in the country's currency. Annual everywhere except Singapore (monthly). |
| `region` | string | Code or name, where the calculation varies by region: US state (`ca` or "California"), UK nation (`scotland`), Canadian province (`on`), Spanish community (`md`), German state (`by`), Indian state (`mh`). **Required** for the countries listed under [Coverage](#coverage); a missing or unknown region returns the valid codes. |
| `year` | string | Defaults to the current tax year (`2026` or `2026-27`). Some countries can also be calculated for `2027`; `list_countries` shows the calculation years. Other years are available as tax tables. |
| `options` | object | Country-specific options, e.g. US `{"filing_status": "mfj", "children": 2}` (`single`, `mfj` or `hoh`; `married` and `head_of_household` are accepted too), UK `{"pension_pct": 5, "student_loan": "plan2"}`, Germany `{"tax_class": 3, "church": true}`. `list_countries` lists every option with its allowed values and default. |

Returns net annual pay, total deductions and effective rate where available, the engine's full results, a yearly/monthly/weekly breakdown, notes and the inputs used. For countries on CalcBloc's shared take-home engine (most of them), it also shows how the calculation was verified: "checked against an official worked example" or "computed from the law text; no official example is published", with the official URLs (`verification` in the structured result; null for the other countries).

### `calculate_employer_cost`

Same arguments as `calculate_take_home_pay` (with employer options such as UK `pension_mode`, US `health_per_month` or Poland `accident_rate_pct`). Returns the total yearly and monthly cost, the cost multiplier where available, a breakdown of employer contributions and, where the API gives one, the same verification marker.

### `compare_countries`

| Argument | Type | Notes |
| --- | --- | --- |
| `country_a`, `country_b` | string, required | Two different countries with calculations. |
| `gross_salary` | number, required | Annual gross salary in `currency`. |
| `currency` | string | Country A's or country B's currency (ISO code). Default: country A's. |
| `region_a`, `region_b` | string | Region for the US, UK, Canada or India. |

Returns both sides (gross, income tax, contributions, take-home pay, effective rate, assumptions), the exchange rate and date, the difference, and a plain-English summary.

### `calculate_supplemental_withholding`

Tax withheld on a bonus, commission, RSU vest, stock option exercise or lump sum paid on top of a regular salary, with the official withholding method (for example the IRS supplemental flat rate and the mandatory rate over $1 million, HMRC cumulative PAYE, the CRA bonus method), next to the final tax the payment adds at the person's real rates.

| Argument | Type | Notes |
| --- | --- | --- |
| `country` | string, required | A country listed under [Coverage](#coverage) for supplemental withholding. Other countries return the list of supported ones. |
| `gross_salary` | number, required | Regular gross salary for the year, before the payment, in the country's currency (annual everywhere). |
| `amount` | number, required | The supplemental payment (gross). |
| `type` | string | `bonus` (default), `commission`, `rsu_vest`, `option_exercise` or `lump_sum`. A few countries take fewer types (Australia: `bonus`, `commission`, `lump_sum`; Ireland: no `option_exercise`); another type returns the country's list. |
| `region` | string | Code or name. **Required** for the US (state) and Canada (province); optional where it changes the result (UK nation, German state, Spanish community). |
| `options` | object | Country-specific options, e.g. US `{"filing_status": "mfj", "method": "aggregate", "ytd_supplemental": 900000}`, UK `{"tax_code_number": 1257, "month_paid": 12}`, Germany `{"tax_class": 3, "church": true}`. `list_countries` lists every option with its allowed values and default. |

Returns the method, each line's withholding and the final tax it adds (with its official source), the totals, the difference (positive: more due after the year; negative: refund), the net payment, notes and the inputs used.

### `calculate_equity_tax`

Tax on RSUs and stock options: income tax, social security and employer withholding at vest or exercise, and capital gains tax on a later sale, with flags (such as AMT exposure) and alternative outcomes (such as qualifying vs disqualifying disposition).

| Argument | Type | Notes |
| --- | --- | --- |
| `country` | string, required | A country listed under [Coverage](#coverage) for equity tax. Other countries return the list of supported ones. |
| `instrument` | string, required | Per country: US `rsu`, `nso`, `iso`; UK `rsu`, `emi`, `csop`, `unapproved_option`; Canada `stock_option`; Australia `ess_upfront`, `ess_deferred`, `rsu`; India `esop`, `rsu`. Another country's instrument returns this country's list. |
| `units` | number, required | Shares vesting or options exercised. |
| `grant_date`, `event_date` | string, required | `YYYY-MM-DD`. The event is the vest (RSUs), the exercise (options) or the taxing point (Australia ESS). |
| `fmv_event` | number, required | Market value per share at vest or exercise. |
| `gross_salary` | number, required | Regular annual gross salary (for the marginal rates and contribution ceilings). |
| `exercise_price` | number | Per share; required for options. |
| `fmv_grant` | number | Market value per share at grant (UK EMI discount and CSOP limit, Canada stock option deduction). |
| `sale_price`, `sale_date` | number, string | Together: adds the tax on the sale. |
| `region` | string | **Required** for Canada (province); optional for the US (state withholding) and the UK (Scotland, Wales). |
| `options` | object | Country-specific options, e.g. US `{"filing_status": "mfj"}`, UK `{"readily_convertible": false}`, Canada `{"employer_type": "ccpc"}`, India `{"regime": "old"}`. `list_countries` lists them. |

Returns the taxable amount at the event, each line (stage, base, amount, rate, amount withheld, note, official source), the totals at the event and at sale, flags, scenarios, notes and the inputs used.

### `get_tax_tables`

| Argument | Type | Notes |
| --- | --- | --- |
| `country` | string, required | Any listed country (every one has tax tables). |
| `year` | string | Default: latest. Some countries also have the previous year (for example UK `2025-26`). |
| `region` | string | Regional table: US state, Canadian province, UK nation (Scotland, Wales), Swiss canton, Spanish community, Italian region, and others. |
| `group` | string | Only `income-tax`, `employee`, `employer` or `other` sections. |
| `sections` | string[] | Only these section ids. |

Returns each section's rows (bands with from/to/rate, or values with units), its basis, notes and official source, plus links to the tax-table page, the JSON API and a CSV download. Very long tables return a section index first, so the assistant can ask for the part it needs.

### `get_tax_treaties`

The double taxation treaties CalcBloc stores for a country (API 1.10: India's treaties with the United States, Singapore, the United Kingdom, Japan, Australia and Austria), each read from an official copy.

| Argument | Type | Notes |
| --- | --- | --- |
| `country` | string, required | Short code or English name, e.g. `in` or "India". A country without stored treaties returns the countries that have them. |
| `partner` | string | Only the treaty with this country: ISO code or name (`us`, `uk` or `gb`, "Singapore"). With one treaty, the answer quotes each article's wording. |

Returns, for each treaty, the maximum withholding tax the source country may charge on dividends (and the lower rate for a qualifying shareholding), interest, royalties and fees for technical services, each with its condition, article and wording. It also gives each country's relief method (credit or exemption), the signature and entry-into-force dates, whether the MLI modifies the treaty, and the official source. Nothing is computed: a lower domestic rate, beneficial ownership, the MLI principal purpose test and anti-abuse rules still apply.

### `get_irs_interest_rates`

The IRS interest rates under IRC 6621 for each calendar quarter from 2020 Q1 (API 1.14), as published on irs.gov: the underpayment rate (one figure for individuals and corporations, which is also the estimated tax penalty rate), the large corporate underpayment rate, the non-corporate and corporate overpayment rates and the rate on the part of a corporate overpayment over $10,000. Each quarter cites its Revenue Ruling and Internal Revenue Bulletin.

| Argument | Type | Notes |
| --- | --- | --- |
| `year` | integer | Only that year's quarters, e.g. `2026`. |
| `date` | string | A day (YYYY-MM-DD): the quarter in force on that day. Not with `year`. |

Only published quarters are returned; nothing is projected. A date in a quarter the IRS has not published yet says so.

### `calculate_estimated_tax_penalty`

The penalty for underpaying US estimated tax (IRC 6654) for an individual, by the regular method of Form 2210, for tax years 2024, 2025 and 2026 (API 1.14).

| Argument | Type | Notes |
| --- | --- | --- |
| `tax` | number, required | Tax for the year, Form 2210 line 4 (tax after credits plus other taxes, minus refundable credits). |
| `prior_year_tax` | number, required | Last year's tax as line 8 figures it, before the 110% rule. |
| `prior_year_agi` | number, required | Last year's AGI: over $150,000 ($75,000 married filing separately) means 110% of last year's tax. |
| `tax_year` | integer | `2024`, `2025` or `2026` (default: the latest). |
| `filing_status` | string | `single` (default), `mfj`, `mfs`, `hoh` or `qss`. |
| `withholding` | number | Federal income tax withheld, counted as paid evenly on the four due dates. |
| `payments` | array | Up to 8 payments `{date, amount, type}`; `type` is `estimated` (default) or `withholding`. |
| `withholding_dates` | string | `even` (default) or `actual` (Form 2210 box D: withholding given as payments of type `withholding`). |
| `filed_by_jan31` | boolean | Return filed and tax paid by January 31: no penalty on the January installment. |
| `prior_year_full_year`, `prior_year_resident` | boolean | Default true; they decide whether last year's tax and the no-tax-last-year exception can be used. |

Returns the required annual payment and which test set it, whether a safe harbor or exception applies, and for each of the four installments the amount due, what was paid on time, the days late and the penalty for each rate period (late amount × days ÷ days in the year × the IRS underpayment rate; simple interest, 366-day years in leap years), with the Revenue Ruling of every rate. Weekend and legal-holiday due dates move to the next business day. Not covered: Schedule AI (annualized income), waivers, farmers and fishers (Form 2210-F), estates and trusts, Form 1040-NR filers without wages, disaster postponements. An estimate, not tax advice.

### Interest rates and late payment interest (API 1.15)

Six countries, two tools each: the tax authority's published interest rates, and a calculator of the interest (and penalties) on tax paid late or short. The rate tools return only published rates, each with its official source; nothing is projected. Every calculation is an estimate, not tax advice, and cites the official sources and the calcbloc.com calculator page. Where a tool takes `payments`, give up to 8 `{date, amount}` items in any order.

### `get_hmrc_interest_rates`

HMRC's late payment and repayment interest rates for Income Tax, National Insurance, CGT, SDLT, VAT and the other main UK taxes, as dated ranges from 21 August 2018 (late payment interest is Bank Rate plus 4% from 6 April 2025), copied from HMRC's table on GOV.UK.

| Argument | Type | Notes |
| --- | --- | --- |
| `tax_year` | string | UK tax year, e.g. `2026-27`: only the ranges in force during it. |
| `from`, `to` | string | Only ranges in force between these dates (YYYY-MM-DD). |
| `table` | string | `main` (default) or `ct-instalments` (Corporation Tax quarterly instalment rates). |

### `calculate_hmrc_late_payment_interest`

Late payment interest and penalties on UK Self Assessment payments for tax years 2023-24 to 2026-27: simple interest day by day at HMRC's rate, and either the standard 5% penalties at 30 days, 6 and 12 months or the Making Tax Digital for Income Tax penalties.

| Argument | Type | Notes |
| --- | --- | --- |
| `tax_year` | string | `2023-24` to `2026-27` (default: the year whose balancing payment is due next). |
| `poa1_amount`, `poa1_paid_on` | number, string | First payment on account (due 31 January in the tax year) and the date it was paid. |
| `poa2_amount`, `poa2_paid_on` | number, string | Second payment on account (due 31 July after the tax year). |
| `balancing_amount`, `balancing_paid_on` | number, string | Balancing payment (due 31 January after the tax year). At least one pair is needed. |
| `penalty_regime` | string | `standard` (default) or `mtd`. |
| `mtd_first_year` | boolean | With `mtd`: the first year under the new penalties. |

### `get_india_advance_tax_rules`

India's advance tax instalments (15%, 45%, 75%, 100% by 15 June, September, December and March) and the interest rules: sections 234A, 234B and 234C of the Income-tax Act, 1961 for 2024-25 and 2025-26, sections 423, 424 and 425 of the Income-tax Act, 2025 from 2026-27, each with its section in both Acts and its source in the Gazette of India. Argument: `year` (`2024-25`, `2025-26` or `2026-27`; every year when omitted). Late return interest (234A/423) is not computed by CalcBloc for every year; the answer says when and why.

### `calculate_india_advance_tax_interest`

The interest for deferment of instalments (234C/425), default in advance tax (234B/424) and, where computed, a late return (234A), month by month, with amounts rounded down to ₹100 and part months counted as full months.

| Argument | Type | Notes |
| --- | --- | --- |
| `net_tax` | number, required | Tax for the year (with surcharge and cess) less TDS/TCS, in INR. |
| `year` | string | `2024-25`, `2025-26` or `2026-27` (default: the latest). |
| `payments` | array | Advance tax payments `{date, amount}`. |
| `presumptive`, `senior_no_business` | boolean | Presumptive income (one instalment); a resident senior with no business income (no advance tax). |
| `balance_paid_on`, `return_filed_on` | string | When the rest of the tax was paid (default 31 July after the year) and when the return was filed. |
| `due_date_kind` | string | `other` (default), `businessNoAudit`, `audit` or `transferPricing`. |
| `special_income_tax`, `special_income_arose` | number, string | Tax on capital gains, dividends and similar income, and when it arose (relief from 234C/425). |

### `get_ird_uomi_rates`

Inland Revenue's use of money interest rates for New Zealand by effective date, from the rates in force on 1 January 2020: the underpayment rate charged on unpaid tax and the overpayment rate paid on overpaid tax, each with the regulations that set it. Arguments: `year` (calendar year), `from`, `to`.

### `calculate_nz_provisional_tax_interest`

Use of money interest and late payment penalties on New Zealand provisional tax (standard option, 31 March balance date) for tax years 2025, 2026 and 2027, with the $60,000 RIT rule.

| Argument | Type | Notes |
| --- | --- | --- |
| `rit`, `prior_rit` | number, required | Residual income tax for the year and for last year (NZD). |
| `year` | integer | `2025`, `2026` or `2027`, named after the 31 March the year ends on. |
| `payments` | array | Provisional and end-of-year tax payments `{date, amount}`. |
| `agent_extension`, `prior_return_filed`, `rit_two_years_ago` | boolean, string, number | A tax agent's extension of time, when last year's return was filed (`by-p1`, `by-p2`, `by-p3`, `after-p3`) and the RIT of two years ago. |
| `interest_to` | string | Last day of the interest calculation. |

### `get_sars_interest_rates`

The SARS Tables of Interest Rates as dated ranges from 2019: Table 1 (prescribed rate on outstanding tax, also provisional tax interest), Table 2 (credit amounts) and Table 3 (official rate for low-interest loans). Arguments: `table` (`table1`, `table2`, `table3`; all three when omitted), `year` (year of assessment, e.g. `2027` = March 2026 to February 2027), `from`, `to`.

### `calculate_sars_provisional_tax_penalty`

Provisional tax penalties and interest for a South African individual with a February year end, years of assessment 2025 to 2027: the 10% late payment penalty, interest on late payments, the 20% underestimation penalty and interest on underpayment.

| Argument | Type | Notes |
| --- | --- | --- |
| `taxable_income`, `first_estimate`, `second_estimate` | number, required | Taxable income as assessed and the two IRP6 estimates (ZAR). |
| `assessment_date` | string, required | Date of the assessment (ITA34). |
| `year` | integer | `2025`, `2026` (default) or `2027`. |
| `payments` | array | `{period, date, amount}` with `period` `first`, `second` or `top_up`. |
| `age_group`, `basic_amount`, `second_estimate_on_time`, `paye_first_period`, `paye_year`, `medical_credit`, `first_due`, `second_due` | | Rebates, the basic amount, a late second IRP6, PAYE, the medical tax credit and overrides of the amounts due. |

### `get_cra_interest_rates`

The CRA's prescribed interest rates for each quarter from 2021 Q4: overdue taxes (also instalment interest, compounded daily), non-corporate and corporate overpayments, taxable benefits and pertinent loans (PLOI), each with its CRA announcement. Arguments: `year`, `from`, `to`.

### `calculate_cra_instalment_interest`

Canadian instalment interest by the CRA's offset method on the option with the least interest, the instalment penalty and interest on a balance owing after April 30, for tax years 2024 to 2026. Interest stops at the last day with a published CRA rate, and the answer says so.

| Argument | Type | Notes |
| --- | --- | --- |
| `net_tax_owing`, `prior_net_tax_owing`, `second_prior_net_tax_owing` | number, required | Net tax owing for the tax year and the two years before (CAD). |
| `year` | integer | `2024`, `2025` or `2026`. |
| `payments` | array | Instalment payments `{date, amount}`, up to April 30 of the next year. |
| `cpp_ei`, `prior_cpp_ei`, `second_prior_cpp_ei` | number | CPP and EI payable on self-employment for each year. |
| `quebec`, `received_reminder` | boolean | Quebec resident ($1,800 threshold); received a CRA reminder (default true). |
| `balance_owing`, `balance_paid_on` | number, string | Tax unpaid after April 30 and the day it was paid. |

### `get_ato_interest_rates`

The ATO's general interest charge rates from July 1999 and shortfall interest charge rates from April 2005, by quarter, with the annual and daily rates exactly as the ATO publishes them. Arguments: `charge` (`gic` or `sic`), `income_year` (e.g. `2026-27`), `from`, `to`.

### `calculate_ato_interest_charge`

The ATO general interest charge on an amount paid late (with part-payments) or the shortfall interest charge on extra tax from an amended assessment, compounding daily at the published daily rate, with a breakdown by quarter.

| Argument | Type | Notes |
| --- | --- | --- |
| `amount` | number, required | GIC: the amount unpaid on its due date. SIC: the shortfall (AUD). |
| `due_date`, `end_date` | string, required | GIC: due date and the date paid in full. SIC: the original due date and the date of the amended assessment notice. |
| `charge` | string | `gic` (default) or `sic`. |
| `payments` | array | GIC only: part-payments `{date, amount}`. |

### Interest rates and late payment interest (API 1.16)

Six more countries, two tools each, in the same form as the API 1.15 tools: the published rates with their official sources (nothing projected), and a calculator of the interest, surcharge or penalty on tax paid late. Every calculation is an estimate, not tax advice, and cites the official sources and the calcbloc.com calculator page.

### `get_belastingrente_rates`

The Belastingdienst's belastingrente percentages from 1 January 2012 (all taxes except corporate tax and allowances; corporate tax) and its invorderingsrente percentages charged on late payment and paid on late refunds, by effective date, with the table cells as printed on belastingdienst.nl. Corporate tax rows from 2022 also give the percentage applied before the Hoge Raad ruling of 16 January 2026. Arguments: `table` (`general`, `corporate`, `collection`, `collection-refund`; all four when omitted), `year` (2012 to 2026), `from`, `to`.

### `calculate_belastingrente`

Belastingrente on a Dutch income tax or corporate tax assessment for tax years 2022 to 2025: whether it applies, the period from 1 July after the tax year to 6 weeks after the assessment date (with the 19-week and 14/12-week caps), and the interest counted 30/360 and rounded down to whole euros per rate period.

| Argument | Type | Notes |
| --- | --- | --- |
| `amount` | number, required | Tax to pay on the assessment (EUR). |
| `assessment_date` | string, required | Date on the assessment (dagtekening). |
| `tax` | string | `income` (default) or `corporate`. |
| `tax_year` | integer | `2022` to `2025` (default `2023`). |
| `assessment` | string | `final` (default), `provisional` or `additional`. |
| `basis`, `received_date` | string | What the assessment follows: `return`, `request` or `inspector` (default); with `return` or `request`, the date it was received. |

### `get_germany_tax_interest_rates`

Interest on German tax arrears and refunds after an assessment (§ 233a with § 238(1a) AO) per full month (0.5% to 2018, 0.15% from 2019, 0.3% from 1 January 2027), the 0.5% a month of § 238(1), the late-payment surcharge of § 240 AO and the day interest starts for tax years 2019 to 2025. Arguments: `date` (the day for the current rate; default today), `tax_year` (only that year's interest start).

### `calculate_germany_late_payment`

| Argument | Type | Notes |
| --- | --- | --- |
| `amount` | number, required | EUR; rounded down to a multiple of 50 euros. |
| `type` | string | `interest` (default, § 233a AO) or `surcharge` (§ 240 AO). |
| `tax_year`, `notified_on` | integer, string | Interest: the tax year (2019 to 2025) and the day the assessment was notified (both required). |
| `direction`, `agriculture` | string, boolean | Interest: `payable` (default) or `refund`; agricultural and forestry income (later interest start). |
| `due_date`, `paid_on` | string | Surcharge: the due date and the day the payment counts as received (refunds: the day the refunded tax was paid). |
| `payment_method` | string | Surcharge: `transfer` (default, three days of grace), `cash`, `cheque` or `direct_debit`. |

### `get_revenue_interest_rates`

The daily simple-interest rates Irish Revenue charges on late payment, as dated ranges by tax head (income, corporation and capital gains tax; employer PAYE, PRSI, USC and LPT; VAT; RCT; CAT), and the rate it pays on repayments, each with its statute or Revenue manual. Arguments: `schedule` (`income-corporation-cgt`, `employer`, `vat`, `rct`, `cat`, `repayment`), `date` (only the rate in force on that day).

### `calculate_ireland_preliminary_tax_interest`

The Form 11 preliminary tax test for tax years 2023 to 2026 (the least of 90% of the year's tax, 100% of last year's and, by direct debit, 105% of the year before's, paid by 31 October or Revenue's ROS date) and s.1080 interest at 0.0219% a day on late or short payments; when the test fails, all the year's tax counts as due on 31 October of the tax year.

| Argument | Type | Notes |
| --- | --- | --- |
| `tax_payable`, `prior_year_tax_payable` | number, required | Income tax with USC and PRSI for the year and for the year before (EUR). |
| `year` | integer | `2023` to `2026` (default `2025`). |
| `payments` | array | Payments `{date, amount}`, preliminary tax and balance alike. |
| `pre_preceding_year_tax_payable`, `direct_debit`, `direct_debit_amount` | number, boolean, number | The 105% test and preliminary tax paid by direct debit. |
| `ros` | boolean | Pays and files through ROS (default true). |
| `interest_to` | string | Date to work out interest to on tax still unpaid. |

### `get_japan_delinquency_tax_rates`

Japan's delinquency tax (延滞税) rates for each calendar year from 2014 to the latest year the National Tax Agency has published: the rate up to two months after the payment deadline and the rate after, with the interest tax, refund addition and average lending rates. Argument: `year`.

### `calculate_japan_delinquency_tax`

Delinquency tax on national tax paid after its statutory deadline, as the NTA calculates it (tax rounded down to ¥10,000 × rate × days ÷ 365 per rate, the total rounded down to ¥100, nothing under ¥1,000), for one payment.

| Argument | Type | Notes |
| --- | --- | --- |
| `tax_amount` | number, required | The tax paid late (JPY). |
| `statutory_deadline`, `payment_date` | string, required | Statutory payment deadline (法定納期限) and the day the tax is paid in full. |
| `filing` | string | `on_time` (default), `late_return`, `amended_return`, `correction` or `determination`. |
| `filing_date`, `notice_date` | string | The filing date of a late or amended return; the notice date of a correction or determination. |
| `original_return`, `original_filing_date`, `fraud` | string, string, boolean | Amended returns and corrections: the original return `on_time` or `late` (and when), and fraud (no exclusion period). |

### `get_spain_interest_rates`

Spain's interés de demora (Ley 58/2003 art. 26.6) and interés legal del dinero for each calendar year from 2015, as the State budget law prints them, with the law and provision in force (also an extended budget law) and the Agencia Tributaria's statement. Argument: `year`.

### `calculate_spain_late_filing_surcharge`

The surcharge on a Spanish return filed late without a prior request (art. 27 LGT), deadlines in 2023 to 2026: 1% plus 1% per full month, or 15% after 12 months with interés de demora from then to the filing date; the 25% reduction applies unless `reduction` is false.

| Argument | Type | Notes |
| --- | --- | --- |
| `amount` | number, required | Tax payable on the late return (EUR). |
| `deadline`, `filing_date` | string, required | Last day of the filing period and the day the return is filed. |
| `reduction` | boolean | Default true (art. 27.5). |

### `get_italy_legal_interest_rates`

Italy's legal interest rate (art. 1284 codice civile) for each year from 2015 to the latest year with a published MEF decree (3.4% for 2027), with the decree and its Gazzetta Ufficiale issue. Argument: `year`.

### `calculate_ravvedimento_operoso`

Ravvedimento operoso on an Italian tax paid late, due dates from 2023: the reduced penalty (25% base penalty for violations from 1 September 2024, 30% before; reductions 1/10 to 1/7, or 1/5, 1/6, 1/4 after an audit report or draft assessment) and interest at the legal rate, split by calendar year.

| Argument | Type | Notes |
| --- | --- | --- |
| `amount` | number, required | Tax not paid on the due date (EUR). |
| `due_date`, `payment_date` | string, required | When the tax was due and when tax, penalty and interest are paid. |
| `stage` | string | `spontaneous` (default), `after_pvc`, `after_schema` or `after_pvc_schema`. |
| `deadline_basis`, `return_deadline`, `next_return_deadline` | string | `years` (default) or `returns`, with the return deadlines. |

### `list_countries`

Without arguments, lists every country with its current tax year and which tools work for it. With `country`, also lists its regions and every calculation option, with allowed values and defaults, including the payment types, instruments and options of supplemental withholding and equity tax.

## Sample calls

These are real responses from the server (recorded with the MCP SDK client over stdio; the figures come from the CalcBloc API on 11 November 2026). Long source lists are shortened.

**Take-home pay, £50,000 in Scotland**

```json
{ "name": "calculate_take_home_pay", "arguments": { "country": "uk", "gross_salary": 50000, "region": "scotland" } }
```

```text
Take-home pay in United Kingdom (Scotland), tax year 2026-27
Gross salary: GBP 50,000.00 (annual gross salary in GBP)
Take-home pay: GBP 38,024.07 a year
Effective deduction rate: 23.95%

Your pay in 2026/27 (Year | Month | Week, GBP):
- Gross salary: 50,000.00 | 4,166.67 | 961.54
- Income Tax: 8,982.05 | 748.50 | 172.73
- National Insurance: 2,993.88 | 249.49 | 57.57
- Take-home pay: 38,024.07 | 3,168.67 | 731.23
...
Calculator: https://calcbloc.com/uk/take-home-pay-calculator
Tax tables: https://calcbloc.com/uk/tax-tables/2026-27/scotland

Official sources:
- HMRC: Income Tax rates and allowances for current and previous tax years (updated 6 April 2026): https://www.gov.uk/government/publications/rates-and-allowances-income-tax/income-tax-rates-and-allowances-current-and-past (checked 2026-10-16)
- GOV.UK: Rates and thresholds for employers 2026 to 2027 (Class 1 National Insurance thresholds and rates): https://www.gov.uk/guidance/rates-and-thresholds-for-employers-2026-to-2027 (checked 2026-10-16)
...

Estimate for information only, not tax, legal or financial advice. Figures follow the official sources listed; check them, or ask a qualified adviser, before making decisions.
Data by CalcBloc: https://calcbloc.com/uk/take-home-pay-calculator (licence CC BY 4.0, https://calcbloc.com/data)
```

The matching `structuredContent` (shortened):

```json
{
  "country": "uk",
  "countryName": "United Kingdom",
  "region": "scotland",
  "taxYear": "2026-27",
  "currency": "GBP",
  "grossSalary": 50000,
  "netAnnual": 38024.07,
  "effectiveRate": 0.2395186,
  "results": { "netMonthly": 3168.6725, "incomeTax": 8982.05, "employeeNi": 2993.88, "employerNi": 6749.4 },
  "taxTablesUrl": "https://calcbloc.com/uk/tax-tables/2026-27/scotland",
  "sources": [{ "title": "HMRC: Income Tax rates and allowances ...", "url": "https://www.gov.uk/government/publications/rates-and-allowances-income-tax/income-tax-rates-and-allowances-current-and-past", "retrievedAt": "2026-10-16" }],
  "calcblocUrl": "https://calcbloc.com/uk/take-home-pay-calculator",
  "attribution": "Data by CalcBloc",
  "licence": "CC BY 4.0",
  "disclaimer": "Estimate for information only, not tax, legal or financial advice. ..."
}
```

**Employer cost, €60,000 in Germany**

```json
{ "name": "calculate_employer_cost", "arguments": { "country": "germany", "gross_salary": 60000 } }
```

```text
Employer cost in Germany, tax year 2026
Gross salary: EUR 60,000.00 (annual gross salary in EUR (above the Midijob range))
Total cost to the employer: EUR 73,392.00 a year
Monthly cost: EUR 6,116.00

Employer cost of a €60,000 salary (Berlin) (Year | Month, EUR):
- Gross salary: 60,000.00 | 5,000.00
- Pension insurance (employer half): 5,580.00 | 465.00
- Unemployment insurance (employer half): 780.00 | 65.00
- Health insurance (employer half): 5,250.00 | 437.50
- Long-term care insurance (employer half): 1,080.00 | 90.00
- U1 sick-pay levy (0.8%): 480.00 | 40.00
- U2 maternity levy (0.22%): 132.00 | 11.00
- U3 insolvency levy (0.15%): 90.00 | 7.50
- Total employer cost: 73,392.00 | 6,116.00
...
Data by CalcBloc: https://calcbloc.com/germany/germany-employer-cost-calculator (licence CC BY 4.0, https://calcbloc.com/data)
```

**Compare the UK and Germany at £50,000**

```json
{ "name": "compare_countries", "arguments": { "country_a": "uk", "country_b": "germany", "gross_salary": 50000 } }
```

```text
Salary comparison: United Kingdom vs Germany, GBP 50,000.00 a year

England, United Kingdom (tax year 2026-27):
- Gross: GBP 50,000.00
- Income Tax: GBP 7,486.00
- National Insurance: GBP 2,993.88
- Take-home pay: GBP 39,520.12 (20.96% deducted)
...
Germany (tax year 2026):
- Gross: EUR 59,941.26
- Wage tax: EUR 9,372.00
...
- Take-home pay: EUR 37,532.10 (37.39% deducted)
...
Exchange rate: 1 GBP = 1.1988 EUR, rates as of 6 November 2026 (European Central Bank reference rates)
Comparison page: https://calcbloc.com/compare/salary
```

**Ontario income tax tables**

```json
{ "name": "get_tax_tables", "arguments": { "country": "canada", "region": "on", "group": "income-tax" } }
```

```text
Tax tables: Canada, Ontario, tax year 2026 (in force 2026-01-01 to 2026-12-31)
Currency: CAD. Status: verified.

### Ontario income tax brackets
(section: provincial-income-tax; group: income-tax; basis: Taxable income, per year)
- 0 to 53,891 at 5.05%
- 53,891 to 107,785 at 9.15%
- 107,785 to 150,000 at 11.16%
- 150,000 to 220,000 at 12.16%
- 220,000 and above at 13.16%
Source: T4127 Payroll Deductions Formulas, 122nd Edition, effective January 1, 2026 (CRA), ..., https://www.canada.ca/content/dam/cra-arc/formspubs/pub/t4127-jan/t4127-01-26e.pdf (checked 2026-10-25)
...
```

**A country without calculations yet**

```json
{ "name": "calculate_take_home_pay", "arguments": { "country": "austria", "gross_salary": 50000 } }
```

```text
Take-home pay calculation is not available for Austria yet. Its official 2026 tax tables are available: call get_tax_tables with country "austria", or see https://calcbloc.com/austria/tax-tables/2026.
```

## Configuration

All settings are optional environment variables, set in your client's `env` block:

| Variable | Default | Purpose |
| --- | --- | --- |
| `CALCBLOC_API_KEY` | none | Optional; raises the keyless allowance. Free API key (email only) from [calcbloc.com/developers/keys](https://calcbloc.com/developers/keys?utm_source=calcbloc-mcp&utm_medium=readme&utm_campaign=itmarkerz-oss), sent as the `X-API-Key` header on every request. |
| `CALCBLOC_DATA_DIR` | none | Folder with a copy of the [CalcBloc tax-table data](https://calcbloc.com/data?utm_source=calcbloc-mcp&utm_medium=readme&utm_campaign=itmarkerz-oss). Tax tables are read from it first (see [Offline tax tables](#offline-tax-tables)). |
| `CALCBLOC_API_URL` | `https://calcbloc.com/api/v1` | API base URL (for testing). |
| `CALCBLOC_TIMEOUT_MS` | `20000` | Request timeout in milliseconds. |
| `CLAUDE_PLUGIN_OPTION_CALCBLOC_API_KEY` | none | The same API key under the name the CalcBloc Claude plugin passes it ([`plugin/`](plugin/)). `CALCBLOC_API_KEY` wins when both are set. Empty values and unfilled placeholders such as `${user_config.calcbloc_api_key}` count as no key. |

## Limits and caching

The CalcBloc API is free. Without a key it allows a smaller number of requests a day and a minute per IP address than with a free key; the current numbers are on [calcbloc.com/developers](https://calcbloc.com/developers?utm_source=calcbloc-mcp&utm_medium=readme&utm_campaign=itmarkerz-oss#limits), and every API response reports the daily limit in `X-RateLimit-Limit`. When the keyless allowance runs out (the API answers 429, or reports `X-RateLimit-Remaining: 0`), the tool error says the free allowance without a key is used up and continues **"Get a free API key (email only)"**: it links to [calcbloc.com/developers/keys](https://calcbloc.com/developers/keys?utm_source=calcbloc-mcp&utm_medium=readme&utm_campaign=itmarkerz-oss) and says to set it as `CALCBLOC_API_KEY` in this server's `env` block and restart. Until the limit resets the server sends no more requests (each tool call answers with the same message at once); offline tax tables from `CALCBLOC_DATA_DIR` keep working. With a key, a limit message gives the key's limits and when to try again.

To save requests, the server keeps the country list and tax tables in memory for six hours. The first calculation for a country uses up to four requests (country list, calculation, and the national and regional tax tables that supply the official source links); later calculations for the same country use one. Tax-table lookups use one request per table, or none when a local data folder is set.

## Offline tax tables

The tax tables are also published as open data (JSON and CSV) at [calcbloc.com/data](https://calcbloc.com/data?utm_source=calcbloc-mcp&utm_medium=readme&utm_campaign=itmarkerz-oss). If you keep a copy, point `CALCBLOC_DATA_DIR` at it (either the repository root or its `tables` folder, which contains `manifest.json`). `get_tax_tables` then reads from the folder without using the API, and keeps working when the API cannot be reached. Calculations always need the API.

The data is not bundled in the npm package: it is about 10 MB, and tables are updated when governments publish changes, so a bundled copy would go out of date between releases.

## Development

```bash
git clone https://github.com/itmarkerz/calcbloc-mcp.git
cd calcbloc-mcp
npm install
npm run build
npm test
```

- `npm test` builds the server and runs the unit tests (mocked HTTP) and an end-to-end test that starts `dist/index.js` over stdio with the MCP SDK client against a local mock of the API.
- `npm run inspector` opens the [MCP Inspector](https://github.com/modelcontextprotocol/inspector) on the built server. From the command line:

  ```bash
  npx @modelcontextprotocol/inspector --cli node dist/index.js --method tools/list
  npx @modelcontextprotocol/inspector --cli node dist/index.js --method tools/call --tool-name list_countries --tool-arg country=uk
  ```

- To use a local build in a client, replace `npx -y calcbloc-mcp` with `node /path/to/calcbloc-mcp/dist/index.js`.

Built with the official MCP TypeScript SDK v2 (`@modelcontextprotocol/server` 2.4), which implements the 2026-07-28 MCP specification. Node.js 20 or newer.

## Data, licence and credit

- Tax data: [CalcBloc](https://calcbloc.com/data?utm_source=calcbloc-mcp&utm_medium=readme&utm_campaign=itmarkerz-oss), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Credit: "Data by CalcBloc (calcbloc.com/data)". Each figure is taken from the official source named next to it, with the date it was last checked.
- Code: MIT licence, see [LICENSE](LICENSE).
- Results are estimates for information only and are not tax, legal or financial advice.

## Links

- Website: [calcbloc.com](https://calcbloc.com/?utm_source=calcbloc-mcp&utm_medium=readme&utm_campaign=itmarkerz-oss)
- API documentation: [calcbloc.com/developers](https://calcbloc.com/developers?utm_source=calcbloc-mcp&utm_medium=readme&utm_campaign=itmarkerz-oss)
- Free API key: [calcbloc.com/developers/keys](https://calcbloc.com/developers/keys?utm_source=calcbloc-mcp&utm_medium=readme&utm_campaign=itmarkerz-oss)
- Tax tables and downloads: [calcbloc.com/data](https://calcbloc.com/data?utm_source=calcbloc-mcp&utm_medium=readme&utm_campaign=itmarkerz-oss)
- Issues: [github.com/itmarkerz/calcbloc-mcp/issues](https://github.com/itmarkerz/calcbloc-mcp/issues)

## About

[CalcBloc](https://calcbloc.com/?utm_source=calcbloc-mcp&utm_medium=readme&utm_campaign=itmarkerz-oss) is built and maintained by [itmarkerz technologies](https://itmarkerz.co.in/?utm_source=calcbloc-mcp&utm_medium=readme&utm_campaign=itmarkerz-oss), a web and mobile app development company in Kerala, India. The data behind this server is at [calcbloc.com/data](https://calcbloc.com/data?utm_source=calcbloc-mcp&utm_medium=readme&utm_campaign=itmarkerz-oss) and the API documentation at [calcbloc.com/developers](https://calcbloc.com/developers?utm_source=calcbloc-mcp&utm_medium=readme&utm_campaign=itmarkerz-oss). The other CalcBloc packages (Python, JavaScript, PHP, R, Google Sheets and the dataset itself) are in the [itmarkerz GitHub organization](https://github.com/itmarkerz).
