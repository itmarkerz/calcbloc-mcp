import { createRequire } from "node:module";
import { COVERAGE } from "./coverage.generated.js";

const require = createRequire(import.meta.url);
const pkg = require("../package.json") as { name: string; version: string };

export const SERVER_NAME = pkg.name;
export const SERVER_VERSION = pkg.version;

export const DEFAULT_API_URL = "https://calcbloc.com/api/v1";
export const SITE_URL = "https://calcbloc.com";
export const DATA_URL = "https://calcbloc.com/data";
export const DEVELOPERS_URL = "https://calcbloc.com/developers";
export const API_KEY_URL = "https://calcbloc.com/developers/keys";
/** The keys page as linked in messages shown to people (referral tag, as on the other calcbloc.com links). */
export const API_KEY_URL_APP = `${API_KEY_URL}?utm_source=calcbloc-mcp&utm_medium=app&utm_campaign=itmarkerz-oss`;

/**
 * Scope note quoted by the calculation tools: where bonus and equity questions go (with the countries each covers) and
 * what is not supported yet. Generated with the coverage (scripts/gen-coverage.mjs), like the README coverage block.
 */
export const NOT_SUPPORTED: string = COVERAGE.notSupported;
/** The part of the scope note that is not supported by any tool yet (quoted by the supplemental and equity tools). */
export const NOT_YET_SUPPORTED: string = COVERAGE.notYetSupported;

/** The credit that must accompany every figure. */
export const ATTRIBUTION = "Data by CalcBloc";
export const DATA_LICENCE = "CC BY 4.0";

export const DISCLAIMER =
  "Estimate for information only, not tax, legal or financial advice. Figures follow the official sources listed; check them, or ask a qualified adviser, before making decisions.";

export const SERVER_INSTRUCTIONS = [
  "CalcBloc tools calculate take-home pay, employer cost, cross-country salary comparisons, tax withheld on bonuses and other supplemental pay, and tax on RSUs and stock options (also split between the countries a mobile employee worked in), and return official tax tables (income tax bands, social security rates, allowances), tax facts and tax calendars (tax year, upcoming changes, next budget).",
  "For imports, calculate_import_duty gives the duties, taxes and landed cost of one import, get_tariff the tariff lines of a commodity code and list_trade_agreements the agreements in a tariff (UK, EU, US, India).",
  "get_tax_treaties gives the treaty withholding limits on dividends, interest, royalties and technical fees, and the relief method, of the double taxation treaties CalcBloc stores (India's).",
  "For the United States, get_irs_interest_rates gives the IRS quarterly interest rates with their Revenue Rulings, and calculate_estimated_tax_penalty the Form 2210 underpayment penalty for tax years 2024 to 2026.",
  "Tax authority interest rates and late payment interest: get_hmrc_interest_rates and calculate_hmrc_late_payment_interest (UK Self Assessment), get_india_advance_tax_rules and calculate_india_advance_tax_interest (India, sections 234A/B/C and 423/424/425), get_ird_uomi_rates and calculate_nz_provisional_tax_interest (New Zealand), get_sars_interest_rates and calculate_sars_provisional_tax_penalty (South Africa), get_cra_interest_rates and calculate_cra_instalment_interest (Canada), get_ato_interest_rates and calculate_ato_interest_charge (Australia).",
  "More tax interest: get_belastingrente_rates and calculate_belastingrente (Netherlands), get_germany_tax_interest_rates and calculate_germany_late_payment (Germany, § 233a interest or § 240 surcharge), get_revenue_interest_rates and calculate_ireland_preliminary_tax_interest (Ireland), get_japan_delinquency_tax_rates and calculate_japan_delinquency_tax (Japan), get_spain_interest_rates and calculate_spain_late_filing_surcharge (Spain), get_italy_legal_interest_rates and calculate_ravvedimento_operoso (Italy).",
  "Call list_countries first when unsure which countries, regions or extra options are supported; calculations exist for some countries, tax tables for all listed countries.",
  "Calculations use each country's current tax year unless you pass year; some countries can also be calculated for the next one (2027), and list_countries shows the calculation years. Every year is kept separately, and earlier years stay available as tax tables.",
  "When you present results, state the tax year (or the tariff version), link the official source URL(s) and the calcbloc.com page, credit \"Data by CalcBloc\", and say that the figures are an estimate, not tax advice; for import duty, also that it is not a customs ruling.",
].join(" ");
