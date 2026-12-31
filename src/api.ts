import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { API_KEY_URL_APP, DEFAULT_API_URL, DEVELOPERS_URL, SERVER_NAME, SERVER_VERSION } from "./constants.js";

/** One parameter of a calculation endpoint, as listed by GET /countries. */
export interface CountryParam {
  name: string;
  type: string;
  required: boolean;
  values?: string[];
  min?: number;
  max?: number;
  default?: string | number | boolean;
  unit?: string;
  /** API 1.7+: display name of each value (e.g. ca → California). */
  labels?: Record<string, string>;
  /** API 1.7+: accepted spellings (normalised with underscores) → canonical value. */
  aliases?: Record<string, string>;
  description: string;
}

/**
 * API 1.10+: how a calculation on the shared take-home engine is verified. official-example: the golden tests reproduce
 * a worked example published by the tax authority or social security institution; law-text: no official example is
 * published, so the tests are worked by hand from the law. null (or absent before 1.10) for countries with their own engine.
 */
export type Verification = "official-example" | "law-text";

export interface CalcEndpointInfo {
  path: string;
  calculatorUrl: string;
  /** API 1.10+: see Verification. */
  verification?: Verification | null;
  parameters: CountryParam[];
}

export interface TaxTablesEndpointInfo {
  path: string;
  pageUrl: string;
  years: string[];
  current_year: string;
  years_available?: string[];
  latestPath?: string;
  regions: { code: string; name: string }[];
  formats?: string[];
}

export interface CountryInfo {
  code: string;
  /** API 1.7+: the short code used in docs (ISO 3166-1 alpha-2 in lower case; the UK is "uk"). */
  short_code?: string;
  /** API 1.7+: ISO 3166-1 alpha-2. */
  iso_code?: string;
  name: string;
  currency: string;
  current_year: string;
  years_available: string[];
  /** API 1.11+: the tax years the calculation endpoints can compute, newest first (tax tables may cover more). */
  calculation_years?: string[];
  available_endpoints: string[];
  tables_only: boolean;
  /** API 1.8+: /supplemental-withholding is available (its parameters are in endpoints["supplemental-withholding"]). */
  supplemental?: boolean;
  /** API 1.8+: /equity-tax is available (its parameters are in equity_tax). */
  equity?: boolean;
  /** API 1.8+: the equity-tax endpoint (kept outside `endpoints`), or null. */
  equity_tax?: EquityEndpointInfo | null;
  /** API 1.9+: tax year, days remaining, upcoming changes and the next budget (GET /tax-calendar has the details). */
  tax_calendar?: CountryCalendarSummary;
  endpoints: {
    "net-salary"?: CalcEndpointInfo;
    "employer-cost"?: CalcEndpointInfo;
    "tax-tables": TaxTablesEndpointInfo;
    /** API 1.8+: present only where the country has supplemental withholding. */
    "supplemental-withholding"?: SupplementalEndpointInfo;
  };
}

/** API 1.8+: GET /supplemental-withholding for one country. */
export interface SupplementalEndpointInfo {
  path: string;
  /** Payment types the country supports (bonus, commission, rsu_vest, option_exercise, lump_sum). */
  types: string[];
  parameters: CountryParam[];
}

/** API 1.8+: GET /equity-tax for one country. */
export interface EquityEndpointInfo {
  path: string;
  /** Tax year of the rates (also accepted as `year`). */
  tax_year?: string;
  year?: string;
  instruments: string[];
  parameters: CountryParam[];
}

export interface Source {
  title?: string;
  url: string;
  retrievedAt?: string;
}

export interface TableRow {
  label: string;
  from?: number | null;
  to?: number | null;
  rate?: number | null;
  value?: number | string | null;
  unit?: string;
  note?: string;
  status?: string;
  source?: Source;
}

export interface TableSection {
  id: string;
  title: string;
  group: string;
  kind: string;
  rows: TableRow[];
  source?: Source;
  verified?: boolean;
  basis?: string;
  note?: string;
}

export interface TaxTable {
  country: string;
  countryName: string;
  year: string;
  yearLabel?: string;
  isCurrent?: boolean;
  /** API 1.11+: on a table still being completed, what is not published or not checked yet. */
  notice?: string | null;
  region: { code: string; slug?: string; name: string } | null;
  currency: string;
  effectiveFrom?: string;
  effectiveTo?: string;
  status?: string;
  underReview?: string[];
  dataVerified?: boolean;
  sections: TableSection[];
  sources?: Source[];
  current_year?: string;
  years_available?: string[];
  pageUrl: string;
  attribution?: Record<string, unknown>;
}

/** Response of /net-salary and /employer-cost. */
export interface CalcResponse {
  endpoint: string;
  country: string;
  countryName: string;
  year: string;
  requested_year?: string;
  currency: string;
  inputs: Record<string, unknown>;
  summary: Record<string, number | null>;
  results: Record<string, number>;
  breakdown: { title: string; columns: string[]; rows: { label: string; values: number[] }[] } | null;
  notes: string[];
  /** API 1.10+: see Verification; the first note gives the official URLs. */
  verification?: Verification | null;
  calculatorUrl: string;
  warnings: string[];
  attribution?: { url?: string; text?: string };
}

export interface CompareSide {
  country: string;
  /** The tax year this side was calculated for. */
  taxYear?: string;
  place: string;
  currency: string;
  gross: number;
  incomeTax: number;
  contributions: number;
  retained: number;
  net: number;
  effectiveRate: number;
  grossInOtherCurrency: number;
  netInOtherCurrency: number;
  parts: { label: string; amount: number }[];
  assumptions: string[];
}

export interface CompareResponse {
  endpoint: string;
  inputs: Record<string, unknown>;
  a: CompareSide;
  b: CompareSide;
  exchangeRate: Record<string, unknown> & { date?: string; note?: string };
  difference: { inACurrency: number; inBCurrency: number; percentOfA: number; deductionRateGapPoints: number };
  interpretation: string;
  calculatorUrl: string;
  warnings: string[];
  attribution?: { url?: string; text?: string };
}

/** API 1.8+: an official source as the supplemental and equity endpoints return it. */
export interface ResultSource extends Source {
  effectiveFrom?: string;
  effectiveTo?: string | null;
}

/** API 1.8+: one line of GET /supplemental-withholding (withholding next to the final liability the payment adds). */
export interface SupplementalLine {
  label: string;
  withheld: number;
  liability: number | null;
  rate?: number;
  note?: string;
  source: ResultSource;
}

/** API 1.8+: response of GET /supplemental-withholding. */
export interface SupplementalResponse {
  endpoint: string;
  country: string;
  short_code?: string;
  countryName: string;
  year: string;
  currency: string;
  inputs: Record<string, unknown>;
  type: string;
  region: string | null;
  method: string;
  lines: SupplementalLine[];
  summary: { amount: number; totalWithheld: number; totalLiability: number | null; difference: number | null; netPayment: number };
  notes: string[];
  sources: ResultSource[];
  warnings: string[];
  attribution?: { url?: string; text?: string };
}

/** API 1.8+: one line of an equity-tax result (stage "event" = vest or exercise, "sale" = capital gains). */
export interface EquityLine {
  label: string;
  stage: "event" | "sale";
  base: number;
  amount: number;
  rate?: number;
  withheld?: number;
  note?: string;
  source: ResultSource;
}

export interface EquityScenario {
  name: string;
  description: string;
  totalTax: number;
  lines: EquityLine[];
}

/** API 1.8+: the EquityResult of GET /equity-tax (src/lib/equity/types.ts in the site repo). */
export interface EquityResult {
  country: string;
  region: string | null;
  taxYear: string;
  currency: string;
  instrument: string;
  units: number;
  taxableAtEvent: number;
  lines: EquityLine[];
  totalTaxAtEvent: number;
  totalTaxAtSale: number | null;
  flags: string[];
  scenarios: EquityScenario[];
  notes: string[];
  sources: ResultSource[];
}

/** API 1.8+: response of GET /equity-tax. */
export interface EquityResponse {
  endpoint: string;
  country: string;
  short_code?: string;
  countryName: string;
  year: string;
  currency: string;
  inputs: Record<string, unknown>;
  result: EquityResult;
  warnings: string[];
  attribution?: { url?: string; text?: string };
}

/* -------------------------------------------------- API 1.9: trade, tax calendar, cross-border equity -------------------------------------------------- */

/** A duty as the trade endpoints return it: a parsed expression, the tariff's own wording and a plain-English form. */
export interface TradeMeasure {
  measure_type: string;
  measure_type_description: string;
  geographical_area: string;
  geographical_area_description: string;
  excluded?: string[];
  agreement: string | null;
  additional_code: { code: string; description: string } | null;
  quota: { order_number: string; volume: number | null; unit: string | null; period_start: string | null; period_end: string | null } | null;
  duty: Record<string, unknown>;
  duty_text: string;
  duty_described: string;
  conditions: unknown[] | null;
  documents?: string[];
  extra_type: string | null;
  legal_acts: { code: string; title: string; url: string | null }[];
  valid_from: string;
  valid_to: string | null;
}

/** The tariff a trade response was read from (UK Trade Tariff, TARIC, HTSUS, India's First Schedule). */
export interface TariffMeta {
  destination: string;
  nomenclature: string;
  version: string;
  as_of: string;
  retrieved_at: string;
  publisher: string;
  source: string;
  api?: string;
  licence: string;
}

export interface TradeOrigin {
  iso: string;
  geo: string;
  name: string;
}

/** One line of GET /tariffs. */
export interface TariffLine {
  code: string;
  description: string;
  path: string[];
  supplementary_unit: string | null;
  mfn: { duty: Record<string, unknown>; duty_text: string; duty_described: string };
  third_country: TradeMeasure[];
  preferential: TradeMeasure[];
  best_preferential: TradeMeasure | null;
  suspensions: TradeMeasure[];
  quotas: TradeMeasure[];
  extra_duties: TradeMeasure[];
  surcharges?: TradeMeasure[];
  import_vat: TradeMeasure[];
  excise: TradeMeasure[];
  other_charges?: TradeMeasure[];
  valid_from?: string;
  valid_to?: string | null;
  source: string;
  page: string;
  footnotes?: { columns?: string[]; text: string }[];
  notes?: ({ text: string } | string)[];
}

/** API 1.9+: response of GET /tariffs. */
export interface TariffsResponse {
  tariff: TariffMeta;
  origin: TradeOrigin | null;
  filters: Record<string, string>;
  total: number;
  count: number;
  limit?: number;
  next_cursor: string | null;
  lines: TariffLine[];
  attribution?: { url?: string; text?: string };
}

/** API 1.9+: one record of GET /trade-agreements. */
export interface TradeAgreement {
  id: string;
  title: string;
  type: string;
  parties: string[];
  signed: string | null;
  in_force: string | null;
  direction: { destination: string; origins: string[] };
  geographical_areas: string[];
  scheme_code?: string;
  rules_of_origin: { summary: string; source: { id: string; url?: string; title?: string; publisher?: string; retrieved_at?: string } };
  links?: { text: string; url: string }[];
  sources: { id: string; url?: string; title?: string; publisher?: string; retrieved_at?: string }[];
}

export interface TradeAgreementsResponse {
  tariff: TariffMeta;
  partner: TradeOrigin | null;
  count: number;
  agreements: TradeAgreement[];
  attribution?: { url?: string; text?: string };
}

/** API 1.9+: one line of the GET /import-duty breakdown. */
export interface ImportDutyLine {
  kind: string;
  label: string;
  measure: TradeMeasure | null;
  base: number | null;
  base_description: string;
  amount: number | null;
  not_computed: string | null;
  source: string;
}

/** API 1.9+: response of GET /import-duty. */
export interface ImportDutyResponse {
  tariff: TariffMeta;
  member_state?: { code: string; name: string } | null;
  origin: TradeOrigin;
  line: { code: string; description: string; path: string[]; supplementary_unit: string | null; mfn?: string; source: string; page: string };
  inputs: Record<string, unknown>;
  mfn: { duty: Record<string, unknown>; duty_text: string; duty_described: string; amount: number | null; applied?: TradeMeasure | null };
  preferential: TradeMeasure | null;
  preferential_all: TradeMeasure[];
  preferential_quotas: TradeMeasure[];
  extra_duties_possible: TradeMeasure[];
  other_charges: TradeMeasure[];
  lines: ImportDutyLine[];
  totals: {
    customs_duty: number | null;
    extra_duties: number | null;
    excise: number | null;
    import_vat: number | null;
    fees?: number | null;
    duties_and_taxes: number | null;
    landed_cost: number | null;
    currency: string;
    complete: boolean;
    incomplete_reasons: string[];
  };
  notes: string[];
  basis: Record<string, { rule: string; source: string }>;
  disclaimer: string;
  warnings?: string[];
  attribution?: { url?: string; text?: string };
}

/** An official source as the tax calendar returns it. */
export interface CalendarSource {
  title: string;
  url: string;
  retrieved_at: string;
}

export interface CalendarChange {
  id: string;
  effective_from: string;
  date_precision: string;
  effective_to: string | null;
  title: string;
  detail: string | null;
  tax: string;
  section_id: string | null;
  region: { code: string; name: string } | null;
  status: string;
  origin: string;
  source: CalendarSource;
  quote: string | null;
}

/** API 1.9+: the calendar of GET /tax-calendar?country=. */
export interface TaxCalendar {
  country: string;
  country_name: string;
  region: { code: string; name: string } | null;
  as_of: string;
  tax_year: { label: string; display_label: string; start: string; end: string; type: string; days_remaining: number; data_year?: string };
  next_tax_year: { label: string; display_label: string; start: string; end: string } | null;
  other_periods?: { tax: string; label: string; start: string; end: string; source: CalendarSource; quote?: string }[];
  upcoming_changes: CalendarChange[];
  window: { from: string; to: string };
  next_budget: { status: string; event?: string; date?: string; source?: CalendarSource };
  last_budget: { event: string; date: string; source: CalendarSource; quote?: string } | null;
  next_year_note: { text: string; checked_at: string } | null;
  page_url: string;
}

export interface TaxCalendarResponse {
  as_of: string;
  calendar: TaxCalendar;
  attribution?: { url?: string; text?: string };
}

/** API 1.9+: the per-country tax calendar summary in GET /countries. */
export interface CountryCalendarSummary {
  tax_year: { label: string; start: string; end: string; type: string };
  days_remaining: number;
  next_tax_year: { label: string; start: string } | null;
  upcoming_changes: number;
  next_change: { effective_from: string; date_precision: string; title: string; status: string; region: string | { code: string; name: string } | null } | null;
  next_budget: { status: string; event?: string; date?: string };
  path: string;
}

/** API 1.8+: one fact of GET /facts. */
export interface TaxFact {
  id: string;
  country: string;
  country_code?: string;
  jurisdiction: string;
  level: string;
  tax_type: string;
  tax_group?: string;
  measure: string;
  value?: number | string | null;
  bands?: { label?: string; from: number; to: number | null; rate: number }[] | null;
  unit?: string;
  currency?: string;
  label?: string;
  basis?: string;
  note?: string;
  section_id?: string;
  section?: string;
  tax_year: string;
  valid_from: string;
  valid_to: string | null;
  status: string;
  applies_when?: string;
  source: { id?: string; url: string; title?: string; retrieved_at?: string; checked_at?: string };
  derived_from?: string;
}

export interface FactsResponse {
  filters: Record<string, string>;
  total: number;
  count: number;
  limit?: number;
  next_cursor: string | null;
  facts: TaxFact[];
  attribution?: { url?: string; text?: string };
}

/** API 1.9+: one country's share of GET /cross-border-equity. */
export interface CrossBorderCountry {
  country: string;
  covered: boolean;
  currency: string;
  workdays: number;
  workdayShare: number;
  method: string;
  methodLabel: string;
  oecdDefault: boolean;
  ruleIds?: string[];
  ruleStatus: string;
  sourceShare: number;
  basis: string;
  taxableShare: number;
  taxableAmount: number;
  taxableAmountLocal: number;
  isResidence: boolean;
  estimate: {
    engine: string;
    instrument: string;
    method: string;
    taxYear: string;
    taxableAmount: number;
    estimatedTax: number;
    withheld: number | null;
    lines: { label: string; amount: number; withheld?: number; rate?: number; note?: string }[];
    notes: string[];
    sources: ResultSource[];
  } | null;
  notes: string[];
  sources: ResultSource[];
}

/** API 1.9+: response of GET /cross-border-equity. */
export interface CrossBorderResponse {
  endpoint: string;
  estimate: boolean;
  inputs: Record<string, unknown>;
  result: {
    estimate: boolean;
    label: string;
    instrument: string;
    units: number;
    currency: string;
    totalIncome: number;
    sourcingPeriod: { start: string; end: string; weekdays: number };
    eventDate: string;
    residence: { country: string; how: string };
    grantCountry: { country: string; how: string };
    totalWorkdays: number;
    periods: { country: string; start: string; end: string; workdaysGiven: number | null; workdaysUsed: number; computed: boolean; clipped: boolean }[];
    countries: CrossBorderCountry[];
    relief: { source: string; other: string; overlap: number; kind: string; treaty: string; text: string; treatySource?: ResultSource }[];
    flags: string[];
    notes: string[];
    underReview: string[];
    fx: { referenceDate: string; source: ResultSource; rates: Record<string, number> };
    sources: ResultSource[];
  };
  warnings: string[];
  attribution?: { url?: string; text?: string };
}

/* -------------------------------------------------- API 1.10: double taxation treaties -------------------------------------------------- */

/** API 1.10+: one withholding limit of a treaty (the maximum tax the source State may charge). */
export interface TreatyRate {
  kind: "dividend" | "dividend_substantial" | "interest" | "royalty" | "fts";
  /** Decimal: 0.15 = 15%. */
  rate: number;
  condition: string | null;
  article: string | null;
  /** The article's wording, verbatim. */
  quote: string | null;
}

/** API 1.10+: one treaty of GET /tax-treaties. */
export interface Treaty {
  countries: string[];
  partner: string;
  partner_name: string | null;
  title: string;
  signed: string | null;
  in_force: string | null;
  mli: boolean | null;
  /** Relief method of each country (ISO code → credit, exemption or exemption_with_progression). */
  relief_method: Record<string, string>;
  withholding: TreatyRate[];
  source: { id: string; url?: string; title?: string; publisher?: string; instrument?: string | null; retrieved_at?: string; quote?: string | null };
  data_file?: string;
}

/** API 1.10+: response of GET /tax-treaties. */
export interface TaxTreatiesResponse {
  country: string;
  partner: string | null;
  count: number;
  treaties: Treaty[];
  attribution?: { url?: string; text?: string };
}

/** API 1.14+: one quarter of GET /irs-interest-rates (rates are decimals). */
export interface IrsQuarter {
  quarter: string;
  effective_from: string;
  effective_to: string;
  underpayment: number;
  large_corporate_underpayment: number;
  overpayment_non_corporate: number;
  overpayment_corporate: number;
  overpayment_corporate_over_10000: number;
  revenue_ruling: string;
  internal_revenue_bulletin: string;
  irb_date: string;
  source_url: string;
  retrieved_at: string;
}

export interface IrsRuleSource {
  title: string;
  url: string;
  retrieved_at?: string;
  quote?: string;
}

/** API 1.14+: response of GET /irs-interest-rates. */
export interface IrsInterestRatesResponse {
  quarters: IrsQuarter[];
  latest_quarter: string;
  years_available?: number[];
  source: IrsRuleSource;
  rules?: { penalty_rate?: IrsRuleSource; no_compounding?: IrsRuleSource };
  notes?: string;
  last_verified: string;
  page_url: string;
  calculator_url?: string;
  attribution?: { url?: string; text?: string };
}

export interface PenaltyPeriod {
  from: string;
  to: string;
  days: number;
  amount: number;
  rate: number;
  days_in_year: number;
  penalty: number;
}

export interface PenaltyInstallment {
  number: number;
  due_date: string;
  payable_by: string;
  required: number;
  paid_on_time: number;
  underpayment: number;
  days_late: number;
  late_payments: { date: string; amount: number; days_late: number }[];
  unpaid_at_end: number;
  penalty: number;
  january_31_rule: boolean;
  periods: PenaltyPeriod[];
}

/** API 1.14+: response of GET /estimated-tax-penalty (Form 2210, regular method). */
export interface EstimatedTaxPenaltyResponse {
  tax_year: number;
  method: string;
  instructions_final: boolean;
  total_penalty: number;
  outcome: string;
  outcome_text: string;
  safe_harbor: boolean;
  required_annual_payment: {
    line4_tax: number;
    line5_90_percent: number;
    line6_withholding: number;
    line7_tax_minus_withholding: number;
    line8_prior_year: number | null;
    line9_required_annual_payment: number;
    required_installment: number;
    prior_year_share: number;
    higher_income: boolean;
    basis: string;
  };
  installments: PenaltyInstallment[];
  rate_periods: { from: string; to: string; rate: number; days_in_year: number; quarter: string; revenue_ruling: string; source_url: string }[];
  penalty_ends_on: string;
  notes: string[];
  sources: { title: string; url: string; retrieved_at?: string }[];
  page_url: string;
  rates_url: string;
  attribution?: { url?: string; text?: string };
}

/* API 1.15+: tax authority interest rates and late payment interest (UK, India, New Zealand, South Africa, Canada, Australia). */

/** An official source as the 1.15 interest endpoints give it (a rule also has the quoted text). */
export interface ApiSourceRef {
  title: string;
  url: string;
  retrieved_at?: string;
  quote?: string;
}

type Attribution = { url?: string; text?: string };

/** GET /hmrc-interest-rates: main has late_payment and repayment; ct-instalments has the two instalment rates. */
export interface HmrcRateRange {
  effective_from: string;
  effective_to: string | null;
  late_payment?: number;
  repayment?: number;
  underpaid_instalments?: number;
  overpaid_instalments?: number;
  source_url: string;
  retrieved_at: string;
}

export interface HmrcInterestRatesResponse {
  table: "main" | "ct-instalments";
  ranges: HmrcRateRange[];
  /** The rate in force now, from the table asked for (API 1.15: the instalment table gives underpaid/overpaid). */
  current: { effective_from: string; late_payment?: number; repayment?: number; underpaid_instalments?: number; overpaid_instalments?: number };
  tax_years_available: string[];
  source: ApiSourceRef;
  rules: Record<string, ApiSourceRef & { notes?: string }>;
  notes?: string;
  last_verified: string;
  page_url: string;
  calculator_url: string;
  attribution?: Attribution;
}

export interface HmrcLatePaymentResponse {
  tax_year: string;
  penalty_regime: "standard" | "mtd";
  mtd_first_year: boolean;
  total: number;
  total_interest: number;
  total_penalties: number;
  projected: boolean;
  rates_checked_at: string;
  charges: {
    charge: string;
    label: string;
    amount: number;
    due_date: string;
    paid_on: string;
    days_late: number;
    interest: number;
    lines: { from: string; to: string; days: number; rate: number; days_in_year: number; interest: number; rate_from: string; projected: boolean }[];
  }[];
  penalties: { id: string; label: string; date: string; base: number; rate: number; amount: number; lines?: { from: string; to: string; days: number; days_in_year: number; amount: number }[] }[];
  due_dates: { payment_on_account_1: string; payment_on_account_2: string; balancing_payment: string };
  notes: string[];
  sources: ApiSourceRef[];
  page_url: string;
  rates_url: string;
  attribution?: Attribution;
}

type IndiaRule = { section: string; corresponding_section: string; source: ApiSourceRef };

export interface IndiaAdvanceTaxYear {
  year: string;
  act: string;
  label: string;
  year_start: string;
  year_end: string;
  sections: { late_return: string; shortfall: string; deferral: string };
  liability: IndiaRule & { threshold: number; senior_age: number };
  instalments: IndiaRule & { regular: { due_date: string; cumulative_share: number }[]; presumptive_due_date: string; counts_if_paid_by: string };
  deferral_interest: IndiaRule & {
    regular: { due_date: string; required_share: number; no_interest_if_paid_share: number | null; rate: number; rate_text: string }[];
    presumptive: { due_date: string; rate: number; rate_text: string };
  };
  deferral_relief: IndiaRule & { incomes: { id: string; label: string; reference: string }[] };
  shortfall_interest: IndiaRule & { monthly_rate: number; free_if_paid_share: number; starts_on: string };
  late_return_interest: IndiaRule & {
    monthly_rate: number;
    computed_by_calculator: boolean;
    due_dates: { other: string; business_no_audit: string; audit: string; transfer_pricing: string; source: ApiSourceRef } | null;
    notes?: string;
  };
  rounding: IndiaRule & { amount_multiple: number; part_month_is_full_month: boolean };
  source: ApiSourceRef;
  notes?: string;
  last_verified: string;
  page_url: string;
}

export interface IndiaAdvanceTaxResponse {
  years: IndiaAdvanceTaxYear[];
  latest_year: string;
  years_available?: string[];
  page_url: string;
  calculator_url: string;
  attribution?: Attribution;
}

type IndiaMonth = { month: string; from: string; to: string; amount: number; rate: number; interest: number };

export interface IndiaAdvanceTaxInterestResponse {
  year: string;
  act: string;
  total_interest: number;
  net_tax: number;
  advance_tax_paid: number;
  liable_to_advance_tax: boolean;
  not_liable_reason: string | null;
  presumptive: boolean;
  deferral_interest: {
    section: string;
    interest: number;
    relief_applied: boolean;
    relief_refused: boolean;
    instalments: {
      number: number;
      due_date: string;
      required_share: number;
      tax_due: number;
      required: number;
      paid_by_due_date: number;
      no_interest_if_paid_share: number | null;
      no_interest_rule_met: boolean;
      shortfall: number;
      amount_for_interest: number;
      rate: number;
      rate_text: string;
      interest: number;
      relief_excluded: number;
    }[];
  };
  shortfall_interest: { section: string; applies: boolean; paid_share: number; shortfall: number; amount_for_interest: number; from: string; to: string; months: number; interest: number; by_month: IndiaMonth[] };
  late_return_interest: {
    section: string;
    computed: boolean;
    due_date: string | null;
    filed_on: string | null;
    late: boolean;
    amount_for_interest: number;
    months: number;
    interest: number | null;
    by_month: IndiaMonth[];
    not_computed_reason?: string;
  };
  notes: string[];
  sources: ApiSourceRef[];
  page_url: string;
  rules_url: string;
  attribution?: Attribution;
}

export interface UomiPeriod {
  effective_from: string;
  effective_to: string | null;
  underpayment: number;
  overpayment: number;
  instrument: string;
  instrument_ref: string;
  made_on: string;
  source_url: string;
  retrieved_at: string;
}

export interface IrdUomiRatesResponse {
  periods: UomiPeriod[];
  current: { effective_from: string; underpayment: number; overpayment: number; instrument?: string };
  years_available?: number[];
  source: ApiSourceRef;
  rules?: { daily?: ApiSourceRef; formula?: ApiSourceRef & { divisor?: number }; threshold?: ApiSourceRef & { amount?: number }; rate_setting?: ApiSourceRef };
  last_verified: string;
  page_url: string;
  calculator_url?: string;
  attribution?: Attribution;
}

export interface NzProvisionalInterestResponse {
  tax_year: number;
  period: { start: string; end: string };
  method: string;
  rit: number;
  prior_rit: number;
  provisional_taxpayer: boolean;
  provisional_tax: number;
  interest_rule: string;
  outcome_text: string;
  interest_from: string;
  interest_to: string;
  credit_interest_allowed: boolean;
  debit_interest: number;
  credit_interest: number;
  net_interest: number;
  late_payment_penalties: number;
  total_interest_and_penalties: number;
  total_paid: number;
  balance_at_end: number;
  instalments: { number: number; due_date: string; payable_by: string; amount: number; basis: string; due_for_interest: number; paid_on_time: number; unpaid_after_due_date: number; on_time: boolean }[];
  end_of_year_tax: { due_date: string; payable_by: string; amount: number; unpaid_after_due_date: number };
  interest_periods: { from: string; to: string; days: number; kind: string; amount: number; rate: number; interest: number; instrument_ref: string; source_url: string }[];
  penalties: { on: string; due_date: string; stage: string; imposed_on: string; base: number; rate: number; penalty: number }[];
  rates_projected_after: string | null;
  holidays_unchecked: string[];
  notes: string[];
  sources: ApiSourceRef[];
  page_url: string;
  rates_url: string;
  attribution?: Attribution;
}

export interface SarsRateRow {
  table: string;
  effective_from: string;
  effective_to: string | null;
  rate: number;
  source_title: string;
  source_url: string;
  retrieved_at: string;
}

export interface SarsInterestRatesResponse {
  tables: { id: string; title: string; applies_to: string; legal_basis: string; source: ApiSourceRef; rule: ApiSourceRef; current_rate: number; rows: SarsRateRow[] }[];
  year_of_assessment?: { year: number; start: string; end: string };
  years_available?: number[];
  source: ApiSourceRef;
  notes?: string;
  last_verified: string;
  page_url: string;
  calculator_url?: string;
  attribution?: Attribution;
}

type SarsSegment = { from: string; to: string; days: number; rate: number; interest: number };

export interface SarsProvisionalPenaltyResponse {
  year_of_assessment: number;
  period: { start: string; end: string };
  total: number;
  penalties: number;
  interest: number;
  taxable_income: number;
  normal_tax: number;
  periods: {
    period: string;
    period_ends: string;
    pay_by: string;
    due: number;
    paid_on_time: number;
    unpaid: number;
    late_payment_penalty: number;
    interest: number;
    late_payments: { date: string; amount: number; days: number; interest: number; periods: SarsSegment[] }[];
  }[];
  underestimation_penalty: {
    applies: boolean;
    test: string;
    estimate: number;
    share_of_income: number;
    tax_on_share: number;
    tax_on_basic_amount: number;
    tax_base: number;
    paid_by_year_end: number;
    gross: number;
    reduction: number;
    penalty: number;
  };
  underpayment_interest: { applies: boolean; normal_tax: number; credit_amount: number; shortfall: number; from: string; to: string; days: number; interest: number; periods: SarsSegment[] };
  key_dates: { first_period_ends: string; first_pay_by: string; second_period_ends: string; second_pay_by: string; second_estimate_deadline: string; effective_date: string };
  notes: string[];
  sources: ApiSourceRef[];
  page_url: string;
  rates_url: string;
  attribution?: Attribution;
}

export interface CraQuarter {
  quarter: string;
  effective_from: string;
  effective_to: string;
  overdue_taxes: number;
  overpayment_non_corporate: number;
  overpayment_corporate: number;
  taxable_benefit: number;
  pertinent_loans: number;
  source_url: string;
  retrieved_at: string;
}

export interface CraInterestRatesResponse {
  quarters: CraQuarter[];
  latest_quarter: string;
  years_available?: number[];
  source: ApiSourceRef;
  rules?: Record<string, ApiSourceRef>;
  notes?: string;
  last_verified: string;
  page_url: string;
  calculator_url?: string;
  attribution?: Attribution;
}

type CraRow = { from: string; to: string; due: number; paid: number; balance: number; days: number; rate: number; interest: number; quarter: string | null };

export interface CanadaInstalmentInterestResponse {
  tax_year: number;
  method: string;
  complete: boolean;
  computed_through: string;
  balance_due_day: string;
  total: number;
  instalment_interest: number;
  instalment_penalty: number;
  balance_owing_interest: number;
  outcome: string;
  outcome_text: string;
  instalments_required: boolean;
  requirement_text: string;
  threshold: number;
  option: string;
  option_label: string;
  interest_a: number;
  credit_b: number;
  net_interest: number;
  penalty_threshold: number;
  instalments: { number: number; due_date: string; payable_by: string; required: number }[];
  options: { option: string; amounts: number[]; total: number; interest_if_no_payments: number }[];
  running_balance: CraRow[];
  balance_owing: { amount: number; paid_on: string; interest: number; periods: CraRow[] } | null;
  ignored_payments: { date: string; amount: number }[];
  notes: string[];
  sources: ApiSourceRef[];
  page_url: string;
  rates_url: string;
  attribution?: Attribution;
}

export interface AtoQuarter {
  charge: string;
  quarter: string;
  label: string;
  income_year: string;
  effective_from: string;
  effective_to: string;
  annual_rate: number;
  daily_rate: number;
  annual_rate_published: string;
  daily_rate_published: string;
  source_url: string;
  retrieved_at: string;
}

export interface AtoInterestRatesResponse {
  quarters: AtoQuarter[];
  latest_quarter: string;
  income_years_available?: string[];
  sources: ApiSourceRef[];
  rules?: Record<string, ApiSourceRef>;
  page_last_updated?: string;
  last_verified: string;
  page_url: string;
  calculator_url?: string;
  attribution?: Attribution;
}

export interface AtoInterestChargeResponse {
  charge: string;
  amount: number;
  due_date: string;
  end_date: string;
  last_day_charged: string | null;
  days: number;
  interest: number;
  payments_total: number;
  overpaid: number;
  balance: number;
  periods: {
    quarter: string;
    label: string;
    from: string;
    to: string;
    days: number;
    annual_rate: number;
    daily_rate: number;
    opening_balance: number;
    payments: number;
    charge: number;
    closing_balance: number;
  }[];
  method: string;
  notes: string[];
  sources: ApiSourceRef[];
  page_url: string;
  rates_url: string;
  attribution?: Attribution;
}

/* API 1.16+: tax interest for the Netherlands, Germany, Ireland, Japan, Spain and Italy. */

/** An official source with the notes some 1.16 rules carry. */
type ApiRule = ApiSourceRef & { notes?: string };

/** GET /belastingrente-rates: one Belastingdienst percentage period of one table. */
export interface BelastingrentePeriod {
  table: string;
  effective_from: string;
  effective_to: string | null;
  rate: number;
  previous_rate: number | null;
  published_period: string;
  published_rate: string;
  source_url: string;
  retrieved_at: string;
}

export interface BelastingrenteRatesResponse {
  periods: BelastingrentePeriod[];
  current: { effective_from: string; belastingrente: number; belastingrente_corporate: number; invorderingsrente: number; invorderingsrente_refund: number };
  years_available: number[];
  published_through?: string;
  source: ApiSourceRef;
  hoge_raad?: { ecli: string; date: string; ruling_url: string; ruling_quote?: string; title: string; url: string; retrieved_at?: string; quote?: string };
  rules?: Record<string, ApiSourceRef & { amount?: number }>;
  page_modified?: string;
  last_verified: string;
  page_url: string;
  calculator_url?: string;
  attribution?: Attribution;
}

export interface BelastingrenteResponse {
  tax: string;
  tax_year: number;
  assessment: string;
  basis: string;
  amount: number;
  assessment_date: string;
  received_date: string | null;
  charged: boolean;
  outcome: string;
  reason: string;
  interest_from: string | null;
  interest_to: string | null;
  end_rule: string | null;
  days: number;
  interest: number;
  periods: { from: string; to: string; days: number; rate: number; interest: number; published_period: string; published_rate: string }[];
  method: string;
  notes: string[];
  sources: ApiSourceRef[];
  page_url: string;
  rates_url: string;
  attribution?: Attribution;
}

/** GET /germany-tax-interest-rates: one § 238(1a) AO range (effective_from null: the provision gives no start date). */
export interface GermanyInterestRange {
  effective_from: string | null;
  effective_to: string | null;
  monthly_rate: number;
  published: string;
  provision: string;
  source_url: string;
  retrieved_at: string;
}

export interface GermanyTaxInterestRatesResponse {
  ranges: GermanyInterestRange[];
  current: { date: string; effective_from: string | null; effective_to: string | null; monthly_rate: number; published: string; provision?: string };
  general_interest?: { provision: string; monthly_rate: number; published: string; applies_to: { provision: string; name: string }[]; source: ApiSourceRef };
  late_payment_surcharge: {
    provision: string;
    monthly_rate: number;
    published: string;
    per: string;
    round_down_to: number;
    grace_days: number;
    grace_excludes: string[];
    effective_from: string;
    source: ApiSourceRef;
  };
  interest_start: { tax_year: number; months: number; start: string; agriculture_months: number; agriculture_start: string; source_url: string; retrieved_at: string }[];
  years_available?: number[];
  source: ApiSourceRef;
  rules?: Record<string, ApiRule>;
  notes?: string;
  last_verified: string;
  page_url: string;
  calculator_url?: string;
  attribution?: Attribution;
}

/** GET /germany-late-payment: type=interest (§ 233a AO) or type=surcharge (§ 240 AO); the fields of the other type are absent. */
export interface GermanyLatePaymentResponse {
  type: "interest" | "surcharge";
  amount: number;
  amount_rounded: number;
  total: number;
  tax_year?: number;
  direction?: string;
  agriculture?: boolean;
  interest_start?: string;
  grace_months?: number;
  paid_on?: string | null;
  interest_from?: string;
  notified_on?: string;
  full_months?: number;
  last_interest_day?: string | null;
  parts?: { from: string; to: string; interest_days: number; monthly_rate: number; provision: string; interest: number }[];
  interest_exact?: number;
  below_minimum?: boolean;
  payment_method?: string;
  due_date?: string;
  effective_due_date?: string;
  deemed_paid_on?: string;
  days_late?: number;
  grace_available?: boolean;
  within_grace?: boolean;
  months?: number;
  monthly_rate?: number;
  periods?: { month: number; from: string; to: string }[];
  method: string;
  notes: string[];
  sources: ApiSourceRef[];
  page_url: string;
  rates_url: string;
  attribution?: Attribution;
}

/** GET /revenue-interest-rates: one dated daily rate of one Irish tax head. */
export interface RevenueRateRow {
  schedule: string;
  title: string;
  legal_basis: string;
  kind: string;
  effective_from: string;
  effective_to: string | null;
  daily_rate: number;
  daily_rate_published: string;
  source_title: string;
  source_url: string;
  retrieved_at: string;
}

export interface RevenueInterestRatesResponse {
  schedules: {
    id: string;
    title: string;
    taxes: string[];
    legal_basis: string;
    kind: string;
    source: ApiSourceRef;
    current_rate: number;
    current_rate_published: string;
    rows: RevenueRateRow[];
  }[];
  current: Record<string, number>;
  rules?: Record<string, ApiSourceRef>;
  source: ApiSourceRef;
  last_verified: string;
  page_url: string;
  calculator_url?: string;
  attribution?: Attribution;
}

export interface IrelandPreliminaryTaxResponse {
  tax_year: number;
  outcome: "met" | "short";
  outcome_text: string;
  interest: number;
  interest_from: string;
  preliminary_tax: {
    due_date: string;
    on_time_by: string;
    required: number;
    paid_on_time: number;
    tests: { id: string; label: string; percent: number; base: number; amount: number; applies: boolean }[];
  };
  balance: { due_date: string; on_time_by: string; ros_date_announced: boolean };
  tax_payable: number;
  total_paid: number;
  paid_towards_year: number;
  overpaid: number;
  unpaid: number;
  interest_to: string | null;
  daily_rate: number;
  daily_rate_published: string;
  lines: {
    part: string;
    amount: number;
    due_date: string;
    on_time_by: string;
    paid_on: string | null;
    late: boolean;
    days: number;
    interest: number;
    periods: { from: string; to: string; days: number; daily_rate: number; interest: number }[];
  }[];
  years_available?: number[];
  method: string;
  notes: string[];
  sources: ApiSourceRef[];
  page_url: string;
  rates_url: string;
  attribution?: Attribution;
}

/** GET /japan-delinquency-tax-rates: one calendar year as the National Tax Agency publishes it. */
export interface JapanDelinquencyYear {
  year: number;
  effective_from: string;
  effective_to: string;
  rate_up_to_two_months: number;
  rate_after_two_months: number;
  rate_up_to_two_months_published: string;
  rate_after_two_months_published: string;
  interest_tax_rate: number;
  refund_addition_rate: number;
  average_lending_rate: number | null;
  period_label: string;
  source_url: string;
  retrieved_at: string;
}

export interface JapanDelinquencyRatesResponse {
  years: JapanDelinquencyYear[];
  current?: { year: number; rate_up_to_two_months: number; rate_after_two_months: number; effective_from: string; effective_to: string };
  latest_year?: number;
  years_available?: number[];
  source: ApiSourceRef;
  rules?: Record<string, ApiSourceRef>;
  last_verified: string;
  page_url: string;
  calculator_url?: string;
  attribution?: Attribution;
}

export interface JapanDelinquencyTaxResponse {
  filing: string;
  tax_amount: number;
  tax_base: number;
  statutory_deadline: string;
  payment_deadline: string;
  lower_rate_until: string;
  payment_date: string;
  first_day_charged: string | null;
  days: number;
  days_lower_rate: number;
  days_higher_rate: number;
  exclusion: { from: string; to: string; days: number } | null;
  no_exclusion_reason: string | null;
  rates: { band: string; rate: number; rate_published: string; years: number[]; days: number; amount: number }[];
  periods: { from: string; to: string; days: number; band: string; rate_year: number; rate: number }[];
  unrounded: number;
  delinquency_tax: number;
  below_minimum: boolean;
  total: number;
  method: string;
  notes: string[];
  sources: ApiSourceRef[];
  page_url: string;
  rates_url: string;
  attribution?: Attribution;
}

/** GET /spain-interest-rates: one calendar year with the budget law provisions in force. */
export interface SpainRateYear {
  year: number;
  effective_from: string;
  effective_to: string;
  late_payment_interest: number;
  legal_interest: number;
  late_payment_interest_published: string;
  legal_interest_published: string;
  budget: string;
  instrument: string;
  provision: string;
  boe_ref: string;
  source_url: string;
  retrieved_at: string;
  instruments: { from: string; to: string; kind: string; law: string; provision: string; boe_ref: string; url: string; quote?: string }[];
  aeat: ApiSourceRef | null;
}

export interface SpainInterestRatesResponse {
  years: SpainRateYear[];
  current: { year: number; late_payment_interest: number; legal_interest: number; budget: string; instrument?: string };
  years_available: number[];
  source: ApiSourceRef;
  rules?: Record<string, ApiSourceRef>;
  last_verified: string;
  page_url: string;
  calculator_url?: string;
  attribution?: Attribution;
}

export interface SpainLateFilingResponse {
  amount: number;
  deadline: string;
  filing_date: string;
  days_late: number;
  full_months_late: number;
  after_12_months: boolean;
  twelve_months_end: string;
  band: string;
  surcharge_rate: number;
  surcharge: number;
  reduction_applied: boolean;
  reduction: number;
  surcharge_payable: number;
  interest: number;
  interest_period: { from: string; to: string; days: number } | null;
  interest_by_year: { year: number; from: string; to: string; days: number; days_in_year: number; rate: number; interest: number }[];
  total: number;
  total_with_tax: number;
  method: string;
  notes: string[];
  sources: ApiSourceRef[];
  page_url: string;
  rates_url: string;
  attribution?: Attribution;
}

/** GET /italy-legal-interest-rates: the legal rate of one calendar year with its MEF decree. */
export interface ItalyLegalRate {
  year: number;
  effective_from: string;
  effective_to: string | null;
  rate: number;
  rate_published: string;
  decree: string;
  gazette: string;
  gazette_code: string;
  source_url: string;
  retrieved_at: string;
}

export interface ItalyLegalInterestRatesResponse {
  rates: ItalyLegalRate[];
  current: { year: number; rate: number; effective_from: string; published: string };
  years_available: number[];
  source: ApiSourceRef;
  rules?: Record<string, ApiSourceRef>;
  last_verified: string;
  page_url: string;
  calculator_url?: string;
  attribution?: Attribution;
}

export interface RavvedimentoResponse {
  amount: number;
  due_date: string;
  payment_date: string;
  days_late: number;
  regime: string;
  regime_label: string;
  stage: string;
  deadline_basis: string;
  base_penalty: { rate: number; amount: number; rule: string; full_rate: number; provision: string };
  reduction: { letter: string; fraction: string; reason: string; provision: string; quote?: string };
  penalty_rate: number;
  penalty: number;
  interest_periods: { year: number; from: string; to: string; days: number; rate: number; interest: number }[];
  interest: number;
  extra: number;
  total: number;
  method: string;
  notes: string[];
  sources: ApiSourceRef[];
  page_url: string;
  rates_url: string;
  attribution?: Attribution;
}

export type QueryValue = string | number | boolean;

/** An error from the CalcBloc API (or from reaching it), with a message written for the person using the assistant. */
export class CalcBlocApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public docs?: string,
    public retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "CalcBlocApiError";
  }
}

/**
 * The API key from the environment: CALCBLOC_API_KEY, or CLAUDE_PLUGIN_OPTION_CALCBLOC_API_KEY, the name the Claude
 * plugin passes its optional `calcbloc_api_key` setting under. Empty values and placeholders that a client left
 * unsubstituted (such as "${user_config.calcbloc_api_key}") count as no key, so the free allowance is used instead
 * of failing every request with an invalid key.
 */
export function apiKeyFromEnv(env: NodeJS.ProcessEnv): string | undefined {
  for (const name of ["CALCBLOC_API_KEY", "CLAUDE_PLUGIN_OPTION_CALCBLOC_API_KEY"]) {
    const value = env[name]?.trim();
    if (value && !/^\$\{[^}]*\}$/.test(value)) return value;
  }
  return undefined;
}

export interface ClientOptions {
  /** Base URL of the API, default https://calcbloc.com/api/v1. */
  apiUrl?: string;
  /** Free API key (sent as X-API-Key). */
  apiKey?: string;
  /** Folder with the calcbloc-data tables (manifest.json, <country>/<year>.json); tax tables are read from it first. */
  dataDir?: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
  cacheTtlMs?: number;
  /** Clock (ms), for tests. */
  now?: () => number;
}

interface Manifest {
  countries: {
    country: string;
    name: string;
    currency?: string;
    current_year: string;
    years: string[];
    regions?: { code: string; name: string; slug?: string }[];
    pageUrl?: string;
  }[];
}

export function humanDuration(seconds: number): string {
  if (seconds < 90) return `${Math.max(1, Math.round(seconds))} seconds`;
  if (seconds < 5400) return `${Math.round(seconds / 60)} minutes`;
  return `${Math.round(seconds / 3600)} hours`;
}

/**
 * Small client for the CalcBloc public API (https://calcbloc.com/developers). Responses that rarely change
 * (country list, tax tables) are cached in memory so a conversation does not use up the daily request allowance.
 */
export class CalcBlocClient {
  readonly apiUrl: string;
  readonly hasApiKey: boolean;
  readonly dataDir?: string;
  /** Set when the last country-list request failed and the local manifest was used instead. */
  offlineReason?: string;
  /** API 1.9+: the day the cached country list (and its tax-calendar summaries) was computed for. */
  countriesAsOf?: string;
  private readonly apiKey?: string;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;
  private readonly cacheTtlMs: number;
  private readonly cache = new Map<string, { expires: number; value: Promise<unknown> }>();
  private manifest?: Promise<Manifest | null>;
  private readonly now: () => number;
  /**
   * After a 429, or once a request without a key reports X-RateLimit-Remaining: 0, no request is sent before this
   * time (ms): the tools answer with the limit message straight away instead of retrying.
   */
  private blockedUntil = 0;
  /** The daily request limit the API last reported (X-RateLimit-Limit). */
  private dailyLimit: number | undefined;

  constructor(opts: ClientOptions = {}) {
    // Trailing slashes are trimmed with a loop rather than /\/+$/, which is polynomial on long runs of "/".
    let apiUrl = opts.apiUrl || DEFAULT_API_URL;
    while (apiUrl.endsWith("/")) apiUrl = apiUrl.slice(0, -1);
    this.apiUrl = apiUrl;
    this.apiKey = opts.apiKey?.trim() || undefined;
    this.hasApiKey = !!this.apiKey;
    this.dataDir = opts.dataDir ? resolveDataDir(opts.dataDir) : undefined;
    this.fetchImpl = opts.fetch ?? globalThis.fetch.bind(globalThis);
    this.timeoutMs = opts.timeoutMs ?? 20_000;
    this.cacheTtlMs = opts.cacheTtlMs ?? 6 * 60 * 60 * 1000;
    this.now = opts.now ?? (() => Date.now());
  }

  /**
   * The rate-limit error. Without a key it says the free allowance is used up and asks for a free key, with where it
   * goes (CALCBLOC_API_KEY); with a key it is the key's limit and when to try again.
   */
  private limitError(retryAfter: number | undefined, docs?: string): CalcBlocApiError {
    const when = retryAfter ? ` Try again in about ${humanDuration(retryAfter)}.` : "";
    // Limits are not typed in here: the daily figure comes from the API's X-RateLimit-Limit header when it has been seen.
    const perDay = this.dailyLimit ? `${this.dailyLimit.toLocaleString("en-US")} requests a day` : "";
    const day = perDay ? ` (${perDay})` : "";
    if (this.apiKey)
      return new CalcBlocApiError(429, "rate_limited", `The CalcBloc API rate limit was reached.${when} Your API key's limits${perDay ? `: ${perDay}` : ""} are listed at ${DEVELOPERS_URL}#limits.`, docs, retryAfter);
    const addKey = ` Get a free API key (email only, much higher limits): ${API_KEY_URL_APP} and set it as the CALCBLOC_API_KEY environment variable in this MCP server's configuration (the "env" block for calcbloc in your MCP client's settings), then restart the server.`;
    const message =
      retryAfter !== undefined && retryAfter <= 60
        ? `The free per-minute allowance without a key is used up for this minute.${when}${addKey}`
        : `The free daily allowance without a key${day} is used up.${addKey}${retryAfter ? ` Without a key, try again in about ${humanDuration(retryAfter)}.` : ""}`;
    return new CalcBlocApiError(429, "rate_limited", message, docs, retryAfter);
  }

  static fromEnv(env: NodeJS.ProcessEnv = process.env): CalcBlocClient {
    return new CalcBlocClient({
      apiUrl: env.CALCBLOC_API_URL,
      apiKey: apiKeyFromEnv(env),
      dataDir: env.CALCBLOC_DATA_DIR,
      timeoutMs: env.CALCBLOC_TIMEOUT_MS ? Number(env.CALCBLOC_TIMEOUT_MS) : undefined,
    });
  }

  /** Every live country with its tax years, regions and per-endpoint parameters (cached). */
  async countries(): Promise<CountryInfo[]> {
    try {
      const body = await this.cached("countries", () => this.get<{ countries: CountryInfo[]; as_of?: string }>("/countries"));
      this.offlineReason = undefined;
      this.countriesAsOf = body.as_of;
      return body.countries;
    } catch (e) {
      // API unreachable but a local data folder is set: tax tables still work, from the folder's manifest.
      const manifest = await this.loadManifest();
      if (!manifest) throw e;
      this.offlineReason = e instanceof Error ? e.message : String(e);
      return manifest.countries.map(manifestCountry);
    }
  }

  netSalary(params: Record<string, QueryValue>): Promise<CalcResponse> {
    return this.get<CalcResponse>("/net-salary", params);
  }

  employerCost(params: Record<string, QueryValue>): Promise<CalcResponse> {
    return this.get<CalcResponse>("/employer-cost", params);
  }

  compare(params: Record<string, QueryValue>): Promise<CompareResponse> {
    return this.get<CompareResponse>("/compare", params);
  }

  /** API 1.8+: tax withheld on a bonus or other supplemental payment, next to the final liability it adds. */
  supplementalWithholding(params: Record<string, QueryValue>): Promise<SupplementalResponse> {
    return this.get<SupplementalResponse>("/supplemental-withholding", params);
  }

  /** API 1.8+: tax on an RSU vest or option exercise, and on a later sale. */
  equityTax(params: Record<string, QueryValue>): Promise<EquityResponse> {
    return this.get<EquityResponse>("/equity-tax", params);
  }

  /** API 1.9+: an RSU vest or option exercise split between the countries worked in, with each share's estimated tax. */
  crossBorderEquity(params: Record<string, QueryValue>): Promise<CrossBorderResponse> {
    return this.get<CrossBorderResponse>("/cross-border-equity", params);
  }

  /** API 1.9+: duties and taxes on one import (landed cost). */
  importDuty(params: Record<string, QueryValue>): Promise<ImportDutyResponse> {
    return this.get<ImportDutyResponse>("/import-duty", params);
  }

  /** API 1.9+: tariff lines by commodity code (cached: the tariffs change with each tariff version only). */
  tariffs(params: Record<string, QueryValue>): Promise<TariffsResponse> {
    return this.cached(`tariffs:${queryKey(params)}`, () => this.get<TariffsResponse>("/tariffs", params));
  }

  /** API 1.9+: agreements and preference schemes in a country's tariff (cached). */
  tradeAgreements(params: Record<string, QueryValue>): Promise<TradeAgreementsResponse> {
    return this.cached(`agreements:${queryKey(params)}`, () => this.get<TradeAgreementsResponse>("/trade-agreements", params));
  }

  /** API 1.9+: tax year, next tax year and upcoming changes for a country. */
  taxCalendar(params: Record<string, QueryValue>): Promise<TaxCalendarResponse> {
    return this.get<TaxCalendarResponse>("/tax-calendar", params);
  }

  /** API 1.10+: the double taxation treaties stored for a country (cached: the treaty records change rarely). */
  taxTreaties(params: Record<string, QueryValue>): Promise<TaxTreatiesResponse> {
    return this.cached(`treaties:${queryKey(params)}`, () => this.get<TaxTreatiesResponse>("/tax-treaties", params));
  }

  /** API 1.14+: the IRS quarterly interest rates (cached: a new quarter is published about every three months). */
  irsInterestRates(params: Record<string, QueryValue>): Promise<IrsInterestRatesResponse> {
    return this.cached(`irs-rates:${queryKey(params)}`, () => this.get<IrsInterestRatesResponse>("/irs-interest-rates", params));
  }

  /** API 1.14+: the US estimated tax penalty (Form 2210, regular method). */
  estimatedTaxPenalty(params: Record<string, QueryValue>): Promise<EstimatedTaxPenaltyResponse> {
    return this.get<EstimatedTaxPenaltyResponse>("/estimated-tax-penalty", params);
  }

  /** API 1.15+: HMRC late payment and repayment interest rates (cached: they change with Bank Rate). */
  hmrcInterestRates(params: Record<string, QueryValue>): Promise<HmrcInterestRatesResponse> {
    return this.cached(`hmrc-rates:${queryKey(params)}`, () => this.get<HmrcInterestRatesResponse>("/hmrc-interest-rates", params));
  }

  /** API 1.15+: UK Self Assessment late payment interest and penalties. */
  hmrcLatePaymentInterest(params: Record<string, QueryValue>): Promise<HmrcLatePaymentResponse> {
    return this.get<HmrcLatePaymentResponse>("/hmrc-late-payment-interest", params);
  }

  /** API 1.15+: India's advance tax instalments and interest rules (cached: they change with the Finance Act). */
  indiaAdvanceTax(params: Record<string, QueryValue>): Promise<IndiaAdvanceTaxResponse> {
    return this.cached(`in-advance-tax:${queryKey(params)}`, () => this.get<IndiaAdvanceTaxResponse>("/india-advance-tax", params));
  }

  /** API 1.15+: India's interest on short or late advance tax and late returns. */
  indiaAdvanceTaxInterest(params: Record<string, QueryValue>): Promise<IndiaAdvanceTaxInterestResponse> {
    return this.get<IndiaAdvanceTaxInterestResponse>("/india-advance-tax-interest", params);
  }

  /** API 1.15+: Inland Revenue use of money interest rates (cached). */
  irdUomiRates(params: Record<string, QueryValue>): Promise<IrdUomiRatesResponse> {
    return this.cached(`ird-uomi:${queryKey(params)}`, () => this.get<IrdUomiRatesResponse>("/ird-uomi-rates", params));
  }

  /** API 1.15+: New Zealand provisional tax use of money interest and late payment penalties. */
  nzProvisionalTaxInterest(params: Record<string, QueryValue>): Promise<NzProvisionalInterestResponse> {
    return this.get<NzProvisionalInterestResponse>("/nz-provisional-tax-interest", params);
  }

  /** API 1.15+: SARS Tables of Interest Rates 1, 2 and 3 (cached). */
  sarsInterestRates(params: Record<string, QueryValue>): Promise<SarsInterestRatesResponse> {
    return this.cached(`sars-rates:${queryKey(params)}`, () => this.get<SarsInterestRatesResponse>("/sars-interest-rates", params));
  }

  /** API 1.15+: South African provisional tax penalties and interest. */
  sarsProvisionalTaxPenalty(params: Record<string, QueryValue>): Promise<SarsProvisionalPenaltyResponse> {
    return this.get<SarsProvisionalPenaltyResponse>("/sars-provisional-tax-penalty", params);
  }

  /** API 1.15+: CRA prescribed interest rates by quarter (cached). */
  craInterestRates(params: Record<string, QueryValue>): Promise<CraInterestRatesResponse> {
    return this.cached(`cra-rates:${queryKey(params)}`, () => this.get<CraInterestRatesResponse>("/cra-interest-rates", params));
  }

  /** API 1.15+: Canadian instalment interest, instalment penalty and balance-owing interest. */
  canadaInstalmentInterest(params: Record<string, QueryValue>): Promise<CanadaInstalmentInterestResponse> {
    return this.get<CanadaInstalmentInterestResponse>("/canada-instalment-interest", params);
  }

  /** API 1.15+: ATO general interest charge and shortfall interest charge rates (cached). */
  atoInterestRates(params: Record<string, QueryValue>): Promise<AtoInterestRatesResponse> {
    return this.cached(`ato-rates:${queryKey(params)}`, () => this.get<AtoInterestRatesResponse>("/ato-interest-rates", params));
  }

  /** API 1.15+: ATO general interest charge or shortfall interest charge on an amount. */
  atoInterestCharge(params: Record<string, QueryValue>): Promise<AtoInterestChargeResponse> {
    return this.get<AtoInterestChargeResponse>("/ato-interest-charge", params);
  }

  /** API 1.16+: Belastingdienst belastingrente and invorderingsrente percentages (cached). */
  belastingrenteRates(params: Record<string, QueryValue>): Promise<BelastingrenteRatesResponse> {
    return this.cached(`nl-br-rates:${queryKey(params)}`, () => this.get<BelastingrenteRatesResponse>("/belastingrente-rates", params));
  }

  /** API 1.16+: belastingrente on a Dutch income tax or corporate tax assessment. */
  belastingrente(params: Record<string, QueryValue>): Promise<BelastingrenteResponse> {
    return this.get<BelastingrenteResponse>("/belastingrente", params);
  }

  /** API 1.16+: German tax interest rates (§ 233a/§ 238 AO), the late-payment surcharge and interest starts (cached). */
  germanyTaxInterestRates(params: Record<string, QueryValue>): Promise<GermanyTaxInterestRatesResponse> {
    return this.cached(`de-rates:${queryKey(params)}`, () => this.get<GermanyTaxInterestRatesResponse>("/germany-tax-interest-rates", params));
  }

  /** API 1.16+: German interest after an assessment or late-payment surcharge. */
  germanyLatePayment(params: Record<string, QueryValue>): Promise<GermanyLatePaymentResponse> {
    return this.get<GermanyLatePaymentResponse>("/germany-late-payment", params);
  }

  /** API 1.16+: Irish Revenue daily interest rates by tax head (cached). */
  revenueInterestRates(params: Record<string, QueryValue>): Promise<RevenueInterestRatesResponse> {
    return this.cached(`ie-rates:${queryKey(params)}`, () => this.get<RevenueInterestRatesResponse>("/revenue-interest-rates", params));
  }

  /** API 1.16+: Irish preliminary tax test and interest on late income tax. */
  irelandPreliminaryTaxInterest(params: Record<string, QueryValue>): Promise<IrelandPreliminaryTaxResponse> {
    return this.get<IrelandPreliminaryTaxResponse>("/ireland-preliminary-tax-interest", params);
  }

  /** API 1.16+: Japan delinquency tax rates by year (cached). */
  japanDelinquencyTaxRates(params: Record<string, QueryValue>): Promise<JapanDelinquencyRatesResponse> {
    return this.cached(`jp-rates:${queryKey(params)}`, () => this.get<JapanDelinquencyRatesResponse>("/japan-delinquency-tax-rates", params));
  }

  /** API 1.16+: Japan delinquency tax on national tax paid late. */
  japanDelinquencyTax(params: Record<string, QueryValue>): Promise<JapanDelinquencyTaxResponse> {
    return this.get<JapanDelinquencyTaxResponse>("/japan-delinquency-tax", params);
  }

  /** API 1.16+: Spain late-payment interest and legal interest rates by year (cached). */
  spainInterestRates(params: Record<string, QueryValue>): Promise<SpainInterestRatesResponse> {
    return this.cached(`es-rates:${queryKey(params)}`, () => this.get<SpainInterestRatesResponse>("/spain-interest-rates", params));
  }

  /** API 1.16+: Spain late filing surcharge with late-payment interest. */
  spainLateFilingSurcharge(params: Record<string, QueryValue>): Promise<SpainLateFilingResponse> {
    return this.get<SpainLateFilingResponse>("/spain-late-filing-surcharge", params);
  }

  /** API 1.16+: Italy legal interest rate by year (cached). */
  italyLegalInterestRates(params: Record<string, QueryValue>): Promise<ItalyLegalInterestRatesResponse> {
    return this.cached(`it-rates:${queryKey(params)}`, () => this.get<ItalyLegalInterestRatesResponse>("/italy-legal-interest-rates", params));
  }

  /** API 1.16+: Italy ravvedimento operoso (reduced penalty and interest) on a late tax payment. */
  ravvedimentoOperoso(params: Record<string, QueryValue>): Promise<RavvedimentoResponse> {
    return this.get<RavvedimentoResponse>("/ravvedimento-operoso", params);
  }

  /** API 1.8+: tax-table figures as facts, filtered and paginated (cached). */
  facts(params: Record<string, QueryValue>): Promise<FactsResponse> {
    return this.cached(`facts:${queryKey(params)}`, () => this.get<FactsResponse>("/facts", params));
  }

  /** A tax table (national, or regional when `region` is a region code). Local data first when a data folder is set. */
  async taxTable(country: string, year = "latest", region?: string): Promise<{ table: TaxTable; origin: "api" | "local" }> {
    const key = `table:${country}:${year}:${region ?? ""}`;
    return this.cached(key, async () => {
      const local = await this.localTable(country, year, region);
      if (local) return { table: local, origin: "local" as const };
      const table = await this.get<TaxTable>(
        `/tax-tables/${encodeURIComponent(country)}/${encodeURIComponent(year)}`,
        region ? { region } : undefined,
      );
      return { table, origin: "api" as const };
    });
  }

  private cached<T>(key: string, load: () => Promise<T>): Promise<T> {
    const hit = this.cache.get(key);
    if (hit && hit.expires > Date.now()) return hit.value as Promise<T>;
    const value = load();
    this.cache.set(key, { expires: Date.now() + this.cacheTtlMs, value });
    // Failed loads are not cached.
    value.catch(() => {
      if (this.cache.get(key)?.value === value) this.cache.delete(key);
    });
    return value;
  }

  private async get<T>(path: string, query?: Record<string, QueryValue>): Promise<T> {
    const url = new URL(this.apiUrl + path);
    for (const [k, v] of Object.entries(query ?? {})) url.searchParams.set(k, String(v));
    const headers: Record<string, string> = {
      Accept: "application/json",
      "User-Agent": `${SERVER_NAME}/${SERVER_VERSION} (+https://github.com/itmarkerz/calcbloc-mcp)`,
    };
    if (this.apiKey) headers["X-API-Key"] = this.apiKey;
    const waitMs = this.blockedUntil - this.now();
    if (waitMs > 0) throw this.limitError(Math.ceil(waitMs / 1000));

    let res: Response;
    try {
      res = await this.fetchImpl(url, { headers, signal: AbortSignal.timeout(this.timeoutMs) });
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);
      throw new CalcBlocApiError(0, "network_error", `Could not reach the CalcBloc API at ${this.apiUrl} (${reason}).`);
    }
    const text = await res.text();
    let body: unknown;
    try {
      body = text ? JSON.parse(text) : {};
    } catch {
      throw new CalcBlocApiError(res.status, "invalid_response", `The CalcBloc API returned a response that is not JSON (HTTP ${res.status}).`);
    }
    const dayLimit = Number(res.headers.get("x-ratelimit-limit"));
    if (Number.isInteger(dayLimit) && dayLimit > 0) this.dailyLimit = dayLimit;
    if (res.ok) {
      // Last keyless request of the day: the next ones would get 429, so ask for a key instead of sending them.
      const remaining = res.headers.get("x-ratelimit-remaining");
      if (!this.apiKey && remaining !== null && remaining.trim() !== "" && Number(remaining) <= 0) {
        const reset = Number(res.headers.get("x-ratelimit-reset"));
        this.blockedUntil = this.now() + (Number.isFinite(reset) && reset > 0 ? reset : 3600) * 1000;
      }
      return body as T;
    }

    const err = (body as { error?: { code?: string; message?: string; docs?: string } }).error ?? {};
    const retry = Number(res.headers.get("retry-after"));
    const retryAfter = Number.isFinite(retry) && retry > 0 ? retry : undefined;
    if (res.status === 429 || err.code === "rate_limited") {
      this.blockedUntil = this.now() + (retryAfter ?? 60) * 1000;
      throw this.limitError(retryAfter, err.docs);
    }
    if (err.code === "invalid_key" || err.code === "api_key_required") {
      throw new CalcBlocApiError(
        res.status,
        err.code,
        `${err.message ?? "The API key was not accepted."} Check CALCBLOC_API_KEY, or get a free key at ${API_KEY_URL_APP}.`,
        err.docs,
      );
    }
    throw new CalcBlocApiError(res.status, err.code ?? `http_${res.status}`, err.message ?? `The CalcBloc API returned HTTP ${res.status}.`, err.docs, retryAfter);
  }

  private async loadManifest(): Promise<Manifest | null> {
    if (!this.dataDir) return null;
    this.manifest ??= readFile(join(this.dataDir, "manifest.json"), "utf8")
      .then((t) => JSON.parse(t) as Manifest)
      .catch(() => null);
    return this.manifest;
  }

  private async localTable(country: string, year: string, region?: string): Promise<TaxTable | null> {
    const manifest = await this.loadManifest();
    if (!manifest || !this.dataDir) return null;
    const entry = manifest.countries.find((c) => c.country === country);
    if (!entry) return null;
    const y = year === "latest" ? entry.current_year : year;
    if (!entry.years.includes(y)) return null;
    let file = join(this.dataDir, country, `${y}.json`);
    if (region) {
      const r = entry.regions?.find((x) => x.code === region || x.slug === region);
      if (!r) return null;
      file = join(this.dataDir, country, y, `${r.code}.json`);
    }
    try {
      return JSON.parse(await readFile(file, "utf8")) as TaxTable;
    } catch {
      return null;
    }
  }
}

/** A stable cache key for a query (parameters sorted). */
function queryKey(params: Record<string, QueryValue>): string {
  return Object.keys(params)
    .sort()
    .map((k) => `${k}=${String(params[k])}`)
    .join("&");
}

/** A tables-only country entry built from the local manifest (used when the API cannot be reached). */
function manifestCountry(c: Manifest["countries"][number]): CountryInfo {
  const pageUrl = c.pageUrl ?? `https://calcbloc.com/${c.country}/tax-tables/${c.current_year}`;
  return {
    code: c.country,
    name: c.name,
    currency: c.currency ?? "",
    current_year: c.current_year,
    years_available: c.years,
    available_endpoints: ["tax-tables"],
    tables_only: true,
    endpoints: {
      "tax-tables": {
        path: `/api/v1/tax-tables/${c.country}/${c.current_year}`,
        pageUrl,
        years: c.years,
        current_year: c.current_year,
        regions: (c.regions ?? []).map((r) => ({ code: r.code, name: r.name })),
      },
    },
  };
}

/** Accepts either the calcbloc-data repository root or its tables/ folder. */
function resolveDataDir(dir: string): string {
  if (existsSync(join(dir, "manifest.json"))) return dir;
  if (existsSync(join(dir, "tables", "manifest.json"))) return join(dir, "tables");
  return dir;
}
