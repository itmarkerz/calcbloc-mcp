import * as z from "zod/v4";
import type { McpServer } from "@modelcontextprotocol/server";
import {
  CalcBlocApiError,
  type CalcBlocClient,
  type CalcResponse,
  type CalendarSource,
  type CompareSide,
  type CountryInfo,
  type CrossBorderCountry,
  type EquityLine,
  type ImportDutyResponse,
  type QueryValue,
  type ResultSource,
  type Source,
  type SupplementalLine,
  type TariffLine,
  type TariffMeta,
  type TaxCalendar,
  type TaxFact,
  type TaxTable,
  type TaxTreatiesResponse,
  type EstimatedTaxPenaltyResponse,
  type IrsInterestRatesResponse,
  type IrsQuarter,
  type ApiSourceRef,
  type AtoInterestChargeResponse,
  type AtoInterestRatesResponse,
  type CanadaInstalmentInterestResponse,
  type CraInterestRatesResponse,
  type HmrcInterestRatesResponse,
  type HmrcLatePaymentResponse,
  type IndiaAdvanceTaxInterestResponse,
  type IndiaAdvanceTaxResponse,
  type IrdUomiRatesResponse,
  type NzProvisionalInterestResponse,
  type SarsInterestRatesResponse,
  type SarsProvisionalPenaltyResponse,
  type BelastingrenteRatesResponse,
  type BelastingrenteResponse,
  type GermanyLatePaymentResponse,
  type GermanyTaxInterestRatesResponse,
  type IrelandPreliminaryTaxResponse,
  type ItalyLegalInterestRatesResponse,
  type JapanDelinquencyRatesResponse,
  type JapanDelinquencyTaxResponse,
  type RavvedimentoResponse,
  type RevenueInterestRatesResponse,
  type SpainInterestRatesResponse,
  type SpainLateFilingResponse,
  type TradeAgreement,
  type TradeMeasure,
  type Treaty,
} from "./api.js";
import { API_KEY_URL_APP, ATTRIBUTION, DATA_LICENCE, DATA_URL, DEVELOPERS_URL, DISCLAIMER, NOT_SUPPORTED, NOT_YET_SUPPORTED } from "./constants.js";
import { COVERAGE } from "./coverage.generated.js";
import { money, pct, renderSection, round2, sectionSources, sourceLines, tableSources, tagPageLinks, tagPageLinksDeep, uniqueSources } from "./format.js";
import {
  type CalcKind,
  checkSalary,
  countryByIso,
  isoCodeOf,
  normalizeYear,
  resolvePartner,
  describeOptions,
  endpointParams,
  enumLabel,
  type ExtraKind,
  optionParams,
  requireCalc,
  requireExtra,
  resolveEnumArg,
  supportsExtra,
  resolveCalcRegion,
  calcYearsOf,
  resolveCalcYear,
  resolveCountry,
  resolveOptions,
  resolveTableRegion,
  resolveTableYear,
  shortCodeOf,
  tableRegionFor,
  ToolInputError,
} from "./resolve.js";

/* ------------------------------------------------------------------ schemas ------------------------------------------------------------------ */

const SourceSchema = z.object({
  title: z.string().optional(),
  url: z.string().describe("Official government or statutory source."),
  retrievedAt: z.string().optional().describe("Date CalcBloc last checked the source."),
});

const CREDIT = {
  sources: z.array(SourceSchema).describe("Official sources for the rates used."),
  calcblocUrl: z.string().describe("The calcbloc.com page for this result."),
  attribution: z.string().describe('Always "Data by CalcBloc"; show it with the figures.'),
  attributionUrl: z.string(),
  licence: z.string(),
  disclaimer: z.string(),
  warnings: z.array(z.string()),
};

const BreakdownSchema = z
  .object({ title: z.string(), columns: z.array(z.string()), rows: z.array(z.object({ label: z.string(), values: z.array(z.number()) })) })
  .nullable();

const OptionsInput = z
  .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
  .optional()
  .describe(
    `Country-specific options. Examples: US {"filing_status":"mfj","children":2} (filing_status: ${COVERAGE.examples.usFilingStatus.join(" | ")}; "married" and "head_of_household" are accepted too), UK {"pension_pct":5,"student_loan":"plan2"} (student_loan: ${COVERAGE.examples.ukStudentLoan.join(" | ")}), Germany {"tax_class":3,"church":true}. Call list_countries with the country to see every option, its allowed values and its default.`,
  );

const VerificationSchema = z
  .object({
    status: z.string().describe("official-example or law-text."),
    label: z.string().describe("The status in words, to show with the figures."),
    urls: z.array(z.string()).describe("The official worked example(s), or the law texts the check was worked from."),
  })
  .nullable()
  .describe(
    "API 1.10+: how the calculation is verified, for countries on CalcBloc's shared take-home engine: official-example (the tests reproduce a worked example published by the tax authority or social security institution) or law-text (no official example is published; the tests are worked by hand from the law). Null for countries with their own engine.",
  );

const TakeHomeOutput = z.object({
  country: z.string(),
  countryName: z.string(),
  region: z.string().nullable(),
  taxYear: z.string(),
  currency: z.string(),
  grossSalary: z.number(),
  salaryMeaning: z.string(),
  netAnnual: z.number().nullable(),
  totalDeductions: z.number().nullable(),
  effectiveRate: z.number().nullable().describe("Share of gross pay deducted, 0 to 1."),
  verification: VerificationSchema,
  results: z.record(z.string(), z.number()),
  breakdown: BreakdownSchema,
  notes: z.array(z.string()),
  inputs: z.record(z.string(), z.unknown()),
  taxTablesUrl: z.string(),
  ...CREDIT,
});

const EmployerCostOutput = z.object({
  country: z.string(),
  countryName: z.string(),
  region: z.string().nullable(),
  taxYear: z.string(),
  currency: z.string(),
  grossSalary: z.number(),
  salaryMeaning: z.string(),
  totalCost: z.number().nullable(),
  monthlyCost: z.number().nullable(),
  multiplier: z.number().nullable(),
  verification: VerificationSchema,
  results: z.record(z.string(), z.number()),
  breakdown: BreakdownSchema,
  notes: z.array(z.string()),
  inputs: z.record(z.string(), z.unknown()),
  taxTablesUrl: z.string(),
  ...CREDIT,
});

const SideSchema = z.object({
  country: z.string(),
  countryName: z.string(),
  place: z.string(),
  taxYear: z.string(),
  currency: z.string(),
  gross: z.number(),
  incomeTax: z.number(),
  contributions: z.number(),
  net: z.number(),
  effectiveRate: z.number(),
  grossInOtherCurrency: z.number(),
  netInOtherCurrency: z.number(),
  parts: z.array(z.object({ label: z.string(), amount: z.number() })),
  assumptions: z.array(z.string()),
  taxTablesUrl: z.string(),
});

const CompareOutput = z.object({
  taxYear: z.string().describe("Tax year of each side, e.g. 2026-27 (United Kingdom) / 2026 (Germany)."),
  salary: z.number(),
  currency: z.string(),
  a: SideSchema,
  b: SideSchema,
  exchangeRate: z.object({ pair: z.string(), rate: z.number().nullable(), date: z.string().nullable(), note: z.string().nullable() }),
  difference: z.object({ inACurrency: z.number(), inBCurrency: z.number(), percentOfA: z.number(), deductionRateGapPoints: z.number() }),
  interpretation: z.string(),
  ...CREDIT,
});

/** A line's official source as the supplemental and equity endpoints return it (with the period the rule applies). */
const LineSourceSchema = SourceSchema.extend({
  effectiveFrom: z.string().optional(),
  effectiveTo: z.string().nullable().optional(),
});

const SupplementalOutput = z.object({
  country: z.string(),
  countryName: z.string(),
  region: z.string().nullable(),
  taxYear: z.string(),
  currency: z.string(),
  type: z.string().describe("Payment type: bonus, commission, rsu_vest, option_exercise or lump_sum."),
  grossSalary: z.number().describe("Regular gross salary for the year, before the payment."),
  amount: z.number().describe("The supplemental payment, gross."),
  method: z.string().describe("The official withholding method used."),
  lines: z.array(
    z.object({
      label: z.string(),
      withheld: z.number().describe("Withheld from the payment by the employer."),
      liability: z.number().nullable().describe("Extra final tax the payment adds at the person's real rates (null where it cannot be computed from official data)."),
      rate: z.number().optional(),
      note: z.string().optional(),
      source: LineSourceSchema,
    }),
  ),
  totalWithheld: z.number(),
  totalLiability: z.number().nullable(),
  difference: z.number().nullable().describe("totalLiability − totalWithheld: positive = more due at filing, negative = refund; null when unknown."),
  netPayment: z.number().describe("The payment after withholding."),
  notes: z.array(z.string()),
  inputs: z.record(z.string(), z.unknown()),
  taxTablesUrl: z.string(),
  ...CREDIT,
});

const EquityLineSchema = z.object({
  label: z.string(),
  stage: z.enum(["event", "sale"]).describe("event = vest or exercise; sale = the later sale (capital gains)."),
  base: z.number(),
  amount: z.number(),
  rate: z.number().optional(),
  withheld: z.number().optional().describe("Withheld by the employer at the event, where the country requires it."),
  note: z.string().optional(),
  source: LineSourceSchema,
});

const EquityOutput = z.object({
  country: z.string(),
  countryName: z.string(),
  region: z.string().nullable(),
  taxYear: z.string(),
  currency: z.string(),
  instrument: z.string(),
  instrumentName: z.string(),
  units: z.number(),
  taxableAtEvent: z.number().describe("Taxable amount at vest / exercise, as the country defines it."),
  lines: z.array(EquityLineSchema),
  totalTaxAtEvent: z.number(),
  totalTaxAtSale: z.number().nullable().describe("Null when no sale was given or it cannot be computed."),
  flags: z.array(z.string()).describe('E.g. "AMT exposure", "Scheme conditions assumed met".'),
  scenarios: z.array(z.object({ name: z.string(), description: z.string(), totalTax: z.number(), lines: z.array(EquityLineSchema) })),
  notes: z.array(z.string()),
  inputs: z.record(z.string(), z.unknown()),
  taxTablesUrl: z.string(),
  ...CREDIT,
});

const TableSectionSchema = z.object({
  id: z.string(),
  title: z.string(),
  group: z.string(),
  kind: z.string(),
  basis: z.string().optional(),
  note: z.string().optional(),
  rows: z.array(z.record(z.string(), z.unknown())),
  source: SourceSchema.optional(),
  underReview: z.boolean(),
});

const TaxTablesOutput = z.object({
  country: z.string(),
  countryName: z.string(),
  region: z.string().nullable(),
  taxYear: z.string(),
  yearLabel: z.string(),
  effectiveFrom: z.string().nullable(),
  effectiveTo: z.string().nullable(),
  currency: z.string(),
  status: z.string().nullable(),
  sectionIndex: z.array(z.object({ id: z.string(), title: z.string(), group: z.string(), rows: z.number() })),
  sections: z.array(TableSectionSchema),
  truncated: z.boolean().describe("True when only the section index is returned; call again with group or sections."),
  yearsAvailable: z.array(z.string()),
  dataOrigin: z.enum(["api", "local"]),
  apiUrl: z.string(),
  csvUrl: z.string(),
  ...CREDIT,
});

const CountrySummarySchema = z.object({
  code: z.string().describe("The API key of the country (kept for compatibility)."),
  shortCode: z.string().describe("The short code to use (ISO 3166-1 alpha-2 in lower case; the UK is uk)."),
  name: z.string(),
  currency: z.string(),
  currentYear: z.string(),
  yearsAvailable: z.array(z.string()),
  calculationYears: z.array(z.string()).describe("Tax years the take-home pay and employer cost tools can calculate (empty for tables only)."),
  takeHomePay: z.boolean(),
  employerCost: z.boolean(),
  compare: z.boolean(),
  supplementalWithholding: z.boolean().describe("calculate_supplemental_withholding works for this country."),
  equityTax: z.boolean().describe("calculate_equity_tax works for this country."),
  taxTables: z.boolean(),
  taxTablesUrl: z.string(),
});

const ExtraDetailsSchema = z
  .object({ values: z.array(z.string()).describe("Payment types or instruments."), regions: z.array(z.string()), regionRequired: z.boolean(), options: z.array(z.record(z.string(), z.unknown())) })
  .nullable();

const ListCountriesOutput = z.object({
  countries: z.array(CountrySummarySchema),
  details: z
    .object({
      code: z.string(),
      taxTableRegions: z.array(z.object({ code: z.string(), name: z.string() })),
      takeHomePay: z.object({ calculatorUrl: z.string(), salary: z.string(), regions: z.array(z.string()), options: z.array(z.record(z.string(), z.unknown())), verification: z.string().nullable().describe("API 1.10+: official-example, law-text, or null (the country's own engine).") }).nullable(),
      employerCost: z.object({ calculatorUrl: z.string(), salary: z.string(), regions: z.array(z.string()), options: z.array(z.record(z.string(), z.unknown())), verification: z.string().nullable() }).nullable(),
      supplementalWithholding: ExtraDetailsSchema,
      equityTax: ExtraDetailsSchema,
    })
    .nullable(),
  ...CREDIT,
});

/* ------------------------------------------------- API 1.9 schemas: cross-border equity, trade, calendar, facts ------------------------------------------------- */

const CrossBorderOutput = z.object({
  estimate: z.literal(true).describe("Always true: every cross-border result is an estimate."),
  label: z.string(),
  instrument: z.string(),
  units: z.number(),
  currency: z.string().describe("Currency of fmv_event, exercise_price and totalIncome."),
  totalIncome: z.number().describe("Income at the event (vest value, or the option spread)."),
  sourcingPeriod: z.object({ start: z.string(), end: z.string(), weekdays: z.number() }),
  eventDate: z.string(),
  residence: z.object({ country: z.string(), how: z.string() }),
  grantCountry: z.object({ country: z.string(), how: z.string() }),
  totalWorkdays: z.number(),
  periods: z.array(z.object({ country: z.string(), start: z.string(), end: z.string(), workdaysGiven: z.number().nullable(), workdaysUsed: z.number(), computed: z.boolean(), clipped: z.boolean() })),
  countries: z.array(
    z.object({
      country: z.string(),
      countryName: z.string(),
      covered: z.boolean().describe("False: the split is shown but CalcBloc has no tax estimate for this country."),
      currency: z.string(),
      workdays: z.number(),
      workdayShare: z.number(),
      method: z.string(),
      methodLabel: z.string(),
      oecdDefault: z.boolean(),
      ruleStatus: z.string(),
      basis: z.string(),
      taxableShare: z.number(),
      taxableAmount: z.number().describe("In `currency`."),
      taxableAmountLocal: z.number().describe("In the country's currency (ECB reference rate)."),
      isResidence: z.boolean(),
      estimate: z
        .object({
          engine: z.string(),
          instrument: z.string(),
          method: z.string(),
          taxYear: z.string(),
          taxableAmount: z.number(),
          estimatedTax: z.number(),
          withheld: z.number().nullable(),
          lines: z.array(z.object({ label: z.string(), amount: z.number(), withheld: z.number().optional(), rate: z.number().optional(), note: z.string().optional() })),
          notes: z.array(z.string()),
        })
        .nullable(),
      notes: z.array(z.string()),
    }),
  ),
  relief: z.array(z.object({ source: z.string(), other: z.string(), overlap: z.number(), kind: z.string(), treaty: z.string(), text: z.string() })).describe("Where two countries tax the same income; the relief itself is not computed."),
  flags: z.array(z.string()),
  notes: z.array(z.string()),
  underReview: z.array(z.string()),
  fx: z.object({ referenceDate: z.string(), rates: z.record(z.string(), z.number()) }),
  inputs: z.record(z.string(), z.unknown()),
  ...CREDIT,
});

const TariffSchema = z.object({
  destination: z.string(),
  nomenclature: z.string(),
  version: z.string(),
  asOf: z.string(),
  publisher: z.string(),
  source: z.string(),
  licence: z.string(),
});

const MeasureSchema = z.object({
  measureType: z.string(),
  type: z.string(),
  area: z.string(),
  agreement: z.string().optional(),
  additionalCode: z.string().optional(),
  quota: z.string().optional(),
  duty: z.string().describe("The duty in plain words (e.g. 6%, Free, a specific duty per unit)."),
  dutyText: z.string().describe("The duty exactly as the tariff states it."),
  conditional: z.boolean().optional().describe("True when the tariff sets conditions (documents, end use)."),
  legalAct: z.string().optional(),
  validFrom: z.string(),
  validTo: z.string().nullable(),
});

const MeasureGroupSchema = z.object({
  type: z.string(),
  extraType: z.string().nullable(),
  area: z.string(),
  duty: z.string(),
  legalAct: z.string().optional(),
  count: z.number().describe("Measures in the group (one per exporter additional code, for example)."),
  additionalCodes: z.array(z.string()).describe("The first additional codes of the group."),
});

const TradeCredit = { ...CREDIT, caveat: z.string().describe("The tariff figures are not a customs ruling; who makes the final determination.") };

const ImportDutyOutput = z.object({
  destination: z.string(),
  memberState: z.object({ code: z.string(), name: z.string() }).nullable(),
  origin: z.object({ iso: z.string(), name: z.string() }),
  tariff: TariffSchema,
  commodity: z.object({ code: z.string(), description: z.string(), path: z.array(z.string()), supplementaryUnit: z.string().nullable() }),
  currency: z.string(),
  customsValue: z.number(),
  lines: z.array(
    z.object({
      kind: z.string().describe("customs_duty, extra_duty, excise, import_vat or fee."),
      label: z.string(),
      measure: MeasureSchema.nullable(),
      base: z.number().nullable(),
      baseDescription: z.string(),
      amount: z.number().nullable().describe("Null when it cannot be computed from the inputs (see notComputed)."),
      notComputed: z.string().nullable(),
      source: z.string(),
    }),
  ),
  totals: z.object({
    customsDuty: z.number().nullable(),
    extraDuties: z.number().nullable(),
    excise: z.number().nullable(),
    importVat: z.number().nullable(),
    fees: z.number().nullable(),
    dutiesAndTaxes: z.number().nullable(),
    landedCost: z.number().nullable(),
    complete: z.boolean().describe("False when a duty or tax could not be computed or is not covered; see incompleteReasons."),
    incompleteReasons: z.array(z.string()),
  }),
  mfn: z.object({ duty: z.string(), dutyText: z.string(), amount: z.number().nullable() }),
  preferential: MeasureSchema.nullable().describe("The preference applied (proof_of_origin true), or the best one available."),
  preferentialOptions: z.array(MeasureSchema),
  extraDutiesPossible: z.array(MeasureGroupSchema).describe("Extra duties that apply to some imports of this origin (e.g. per exporter additional code)."),
  otherCharges: z.array(MeasureSchema).describe("Listed, not added to the totals."),
  notes: z.array(z.string()),
  basis: z.record(z.string(), z.object({ rule: z.string(), source: z.string() })),
  tariffDisclaimer: z.string(),
  inputs: z.record(z.string(), z.unknown()),
  ...TradeCredit,
});

const TariffLineSchema = z.object({
  code: z.string(),
  description: z.string(),
  path: z.array(z.string()),
  supplementaryUnit: z.string().nullable(),
  mfn: z.object({ duty: z.string(), dutyText: z.string() }),
  thirdCountry: z.array(MeasureSchema),
  bestPreferential: MeasureSchema.nullable().describe("With origin: the lowest preference that needs no quota or licence."),
  preferential: z.array(MeasureSchema).describe("With origin: the preferences for that origin."),
  preferentialByDuty: z.array(z.object({ duty: z.string(), agreements: z.array(z.string()) })).describe("Without origin: every preference, grouped by duty."),
  preferentialCount: z.number(),
  suspensions: z.array(MeasureSchema),
  quotas: z.array(MeasureSchema),
  extraDuties: z.array(MeasureGroupSchema),
  surcharges: z.array(MeasureSchema),
  importVat: z.array(MeasureSchema),
  excise: z.array(MeasureSchema),
  otherCharges: z.array(MeasureSchema),
  notes: z.array(z.string()),
  source: z.string(),
  page: z.string().describe("The official tariff page of the code."),
});

const TariffOutput = z.object({
  tariff: TariffSchema,
  origin: z.object({ iso: z.string(), name: z.string() }).nullable(),
  code: z.string(),
  total: z.number().describe("Tariff lines under the code."),
  count: z.number(),
  nextCursor: z.string().nullable().describe("Pass as cursor for the next lines; null on the last page."),
  lines: z.array(TariffLineSchema),
  ...TradeCredit,
});

const AgreementSchema = z.object({
  id: z.string(),
  title: z.string(),
  type: z.string(),
  parties: z.array(z.string()),
  signed: z.string().nullable(),
  inForce: z.string().nullable(),
  origins: z.array(z.string()).describe("Origin countries the tariff gives the preference to (first 40)."),
  originCount: z.number(),
  rulesOfOrigin: z.string().optional().describe("With partner or agreement: the rules of origin."),
  links: z.array(z.object({ text: z.string(), url: z.string() })).optional(),
});

const AgreementsOutput = z.object({
  tariff: TariffSchema,
  partner: z.object({ iso: z.string(), name: z.string() }).nullable(),
  count: z.number(),
  agreements: z.array(AgreementSchema),
  ...TradeCredit,
});

const CalSourceSchema = z.object({ title: z.string(), url: z.string(), retrievedAt: z.string() });

const CalendarDetailSchema = z.object({
  country: z.string(),
  countryName: z.string(),
  region: z.object({ code: z.string(), name: z.string() }).nullable(),
  taxYear: z.object({ label: z.string(), displayLabel: z.string(), start: z.string(), end: z.string(), type: z.string(), daysRemaining: z.number(), dataYear: z.string().nullable() }),
  nextTaxYear: z.object({ label: z.string(), displayLabel: z.string(), start: z.string(), end: z.string() }).nullable(),
  otherPeriods: z.array(z.object({ tax: z.string(), label: z.string(), start: z.string(), end: z.string(), source: CalSourceSchema })),
  upcomingChanges: z.array(
    z.object({
      id: z.string(),
      effectiveFrom: z.string(),
      datePrecision: z.string().describe("day, month or year: how precisely the official page gives the date."),
      effectiveTo: z.string().nullable(),
      title: z.string(),
      detail: z.string().nullable(),
      tax: z.string(),
      region: z.object({ code: z.string(), name: z.string() }).nullable(),
      status: z.string().describe("enacted (in law or final) or announced (budget, bill or decision, not yet law)."),
      source: CalSourceSchema,
      quote: z.string().nullable(),
    }),
  ),
  window: z.object({ from: z.string(), to: z.string() }),
  nextBudget: z.object({ status: z.string().describe("scheduled only when the government has announced the date; otherwise not_announced."), event: z.string().nullable(), date: z.string().nullable() }),
  lastBudget: z.object({ event: z.string(), date: z.string() }).nullable(),
  nextYearNote: z.string().nullable(),
  pageUrl: z.string(),
});

const CalendarSummarySchema = z.object({
  country: z.string(),
  shortCode: z.string(),
  name: z.string(),
  taxYear: z.string(),
  start: z.string(),
  end: z.string(),
  type: z.string(),
  daysRemaining: z.number(),
  nextTaxYearStart: z.string().nullable(),
  upcomingChanges: z.number(),
  nextChange: z.object({ effectiveFrom: z.string(), title: z.string(), status: z.string() }).nullable(),
  nextBudget: z.string(),
});

const TaxCalendarOutput = z.object({
  asOf: z.string().nullable(),
  calendar: CalendarDetailSchema.nullable().describe("With country: its calendar."),
  countries: z.array(CalendarSummarySchema).nullable().describe("Without country: one line per country."),
  ...CREDIT,
});

const FactSchema = z.object({
  id: z.string(),
  country: z.string(),
  jurisdiction: z.string(),
  level: z.string(),
  taxType: z.string(),
  label: z.string(),
  section: z.string().nullable(),
  measure: z.string(),
  value: z.union([z.number(), z.string()]).nullable().describe("Rates are decimals (0.2 = 20%)."),
  bands: z.array(z.object({ label: z.string().optional(), from: z.number(), to: z.number().nullable(), rate: z.number() })).nullable(),
  unit: z.string().nullable(),
  currency: z.string().nullable(),
  basis: z.string().nullable(),
  note: z.string().nullable(),
  appliesWhen: z.string().nullable(),
  taxYear: z.string(),
  validFrom: z.string(),
  validTo: z.string().nullable(),
  status: z.string(),
  source: SourceSchema,
});

const FactsOutput = z.object({
  filters: z.record(z.string(), z.string()),
  total: z.number(),
  count: z.number(),
  nextCursor: z.string().nullable().describe("Pass as cursor for the next facts; null on the last page."),
  facts: z.array(FactSchema),
  ...CREDIT,
});

/* ------------------------------------------------- API 1.10 schemas: double taxation treaties ------------------------------------------------- */

const TreatyRateSchema = z.object({
  kind: z.string().describe("dividend, dividend_substantial (qualifying shareholding), interest, royalty or fts (fees for technical services)."),
  income: z.string().describe("The kind in words."),
  rate: z.number().describe("Maximum tax the source country may charge, as a decimal (0.15 = 15%)."),
  condition: z.string().nullable(),
  article: z.string().nullable().describe("Article and paragraph of the treaty."),
  quote: z.string().nullable().describe("The article's wording, verbatim."),
});

const TreatySchema = z.object({
  countries: z.array(z.string()).describe("The two countries (ISO 3166-1 alpha-2)."),
  partner: z.string(),
  partnerName: z.string(),
  title: z.string(),
  signed: z.string().nullable(),
  inForce: z.string().nullable().describe("Entry into force; null where the source does not state it."),
  mli: z.boolean().nullable().describe("True when the MLI modifies the treaty; null where the source does not say."),
  reliefMethod: z.record(z.string(), z.string()).describe("Each country's method of relief from double taxation: credit, exemption or exemption_with_progression."),
  withholding: z.array(TreatyRateSchema),
  source: z.object({
    url: z.string().optional().describe("Official copy of the treaty (tax authority or treasury)."),
    title: z.string().optional(),
    publisher: z.string().optional(),
    instrument: z.string().optional(),
    retrievedAt: z.string().optional(),
  }),
});

const TaxTreatiesOutput = z.object({
  country: z.string().describe("ISO 3166-1 alpha-2 code of the country asked about."),
  countryName: z.string(),
  partner: z.string().nullable(),
  partnerName: z.string().nullable(),
  count: z.number(),
  treaties: z.array(TreatySchema),
  ...CREDIT,
});

/* ------------------------------------------------------------------ helpers ------------------------------------------------------------------ */

type ToolResult = {
  content: { type: "text"; text: string }[];
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
};

const MAX_SOURCES_PER_TABLE = 12;
const MAX_TABLE_TEXT = 30_000;

/** Every result goes through ok() or fail(), so calcbloc.com page links shown to users carry the referral tag (see pageLink). */
function ok(text: string, structured: Record<string, unknown>): ToolResult {
  return { content: [{ type: "text", text: tagPageLinks(text) }], structuredContent: tagPageLinksDeep(structured) };
}

function fail(message: string): ToolResult {
  return { content: [{ type: "text", text: tagPageLinks(message) }], isError: true };
}

/** Turns any failure into a tool error the assistant can act on (input problems, API errors, rate limits). */
async function guarded(run: () => Promise<ToolResult>): Promise<ToolResult> {
  try {
    return await run();
  } catch (e) {
    if (e instanceof ToolInputError) return fail(e.message);
    if (e instanceof CalcBlocApiError) {
      const docs = e.docs && e.code !== "rate_limited" ? ` (API docs: ${e.docs})` : "";
      const keyHint =
        e.code === "rate_limited" && !/CALCBLOC_API_KEY/.test(e.message)
          ? ` Get a free key (email only) at ${API_KEY_URL_APP} and set it as the CALCBLOC_API_KEY environment variable of this MCP server.`
          : "";
      return fail(`CalcBloc API error [${e.code}]: ${e.message}${docs}${keyHint}`);
    }
    return fail(`Unexpected error: ${e instanceof Error ? e.message : String(e)}`);
  }
}

function creditFooter(sources: Source[], pageUrl: string, warnings: string[]): string[] {
  const lines: string[] = [];
  if (warnings.length) lines.push("", "Warnings:", ...warnings.map((w) => `- ${w}`));
  lines.push("", "Official sources:", ...sourceLines(sources));
  lines.push("", DISCLAIMER, `${ATTRIBUTION}: ${pageUrl} (licence ${DATA_LICENCE}, ${DATA_URL})`);
  return lines;
}

function creditFields(sources: Source[], pageUrl: string, warnings: string[]) {
  return { sources, calcblocUrl: pageUrl, attribution: ATTRIBUTION, attributionUrl: pageUrl, licence: DATA_LICENCE, disclaimer: DISCLAIMER, warnings };
}

/** Section groups whose sources back each kind of calculation. */
const SOURCE_GROUPS: Record<CalcKind | "compare", string[]> = {
  "net-salary": ["income-tax", "employee"],
  "employer-cost": ["employer"],
  compare: ["income-tax", "employee"],
};

function capSources(list: Source[], pageUrl: string, warnings: string[]): Source[] {
  if (list.length <= MAX_SOURCES_PER_TABLE) return list;
  const more = list.length - MAX_SOURCES_PER_TABLE;
  warnings.push(`${more} further official source${more === 1 ? " is" : "s are"} listed on ${pageUrl}.`);
  return list.slice(0, MAX_SOURCES_PER_TABLE);
}

/**
 * Official sources for a calculation, from the country's tax table for the same year (plus the regional table).
 * Never fails the calculation: on error it returns no sources and a warning pointing to the tax-table page.
 */
async function calcSources(
  client: CalcBlocClient,
  country: CountryInfo,
  kind: CalcKind | "compare",
  tableRegion: string | undefined,
  warnings: string[],
  calcYear: string | undefined,
): Promise<{ sources: Source[]; taxTablesUrl: string }> {
  const groups = SOURCE_GROUPS[kind];
  const pick = (t: TaxTable) => {
    const fromSections = sectionSources(t.sections.filter((s) => groups.includes(s.group)));
    return fromSections.length ? fromSections : tableSources(t);
  };
  // The tables of the year that was calculated, which need not be the country's current table year.
  const year = calcYear && country.years_available.includes(calcYear) ? calcYear : country.current_year;
  const jobs = [client.taxTable(country.code, year), ...(tableRegion ? [client.taxTable(country.code, year, tableRegion)] : [])];
  const settled = await Promise.allSettled(jobs);
  let taxTablesUrl = country.endpoints["tax-tables"].pageUrl.replace(country.current_year, year);
  const sources: Source[] = [];
  // Regional table first (most specific), then the national one; both filtered to the groups the calculation uses.
  for (const r of [...settled].reverse()) {
    if (r.status === "fulfilled") {
      const t = r.value.table;
      if (t.region) taxTablesUrl = t.pageUrl;
      sources.push(...pick(t));
    } else {
      const why = r.reason instanceof Error ? r.reason.message : String(r.reason);
      warnings.push(`The official source list for ${country.name} could not be loaded (${why}). The sources are listed on ${taxTablesUrl}.`);
    }
  }
  return { sources: capSources(uniqueSources(sources), taxTablesUrl, warnings), taxTablesUrl };
}

const lowerFirst = (t: string) => t.charAt(0).toLowerCase() + t.slice(1).replace(/\.$/, "");

function inputsLine(inputs: Record<string, unknown>): string {
  return Object.entries(inputs)
    .map(([k, v]) => `${k}=${String(v)}`)
    .join(", ");
}

function breakdownLines(r: CalcResponse): string[] {
  if (!r.breakdown) return [];
  const lines = ["", `${r.breakdown.title} (${r.breakdown.columns.join(" | ")}, ${r.currency}):`];
  for (const row of r.breakdown.rows) lines.push(`- ${row.label}: ${row.values.map((v) => round2(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })).join(" | ")}`);
  return lines;
}

/** API 1.10: the verification statuses in words, as the calculation tools show them. */
const VERIFICATION_LABEL: Record<string, string> = {
  "official-example": "checked against an official worked example",
  "law-text": "computed from the law text; no official example is published",
};

/**
 * The verification marker of a calculation on the shared take-home engine (API 1.10), with the URLs the API gives in
 * the first note (the official worked examples, or the law texts the check was worked from). Null for other engines.
 */
export function verificationOf(r: Pick<CalcResponse, "verification" | "notes">): { status: string; label: string; urls: string[] } | null {
  const status = r.verification;
  if (!status) return null;
  const found = (r.notes[0] ?? "").match(/https?:\/\/[^\s<>"']+/g) ?? [];
  const urls = [...new Set(found.map((u) => u.replace(/[).,;:]+$/, "")))];
  return { status, label: VERIFICATION_LABEL[status] ?? `verification: ${status}`, urls };
}

function verificationLine(v: ReturnType<typeof verificationOf>): string[] {
  if (!v) return [];
  return [`Verification: ${v.label}${v.urls.length ? `; see ${v.urls.join(" ")}` : ""}`];
}

function regionName(country: CountryInfo, region: string | undefined): string {
  if (!region) return "";
  const n = country.endpoints["tax-tables"].regions.find((r) => r.code === region)?.name;
  return n ?? region;
}

/* ------------------------------------------------------------------ handlers ----------------------------------------------------------------- */

export interface CalcArgs {
  country: string;
  gross_salary: number;
  region?: string;
  year?: string;
  options?: Record<string, string | number | boolean>;
}

/** Calculations need the API; with only a local data folder, say so instead of calling every country tables-only. */
async function onlineCountries(client: CalcBlocClient): Promise<CountryInfo[]> {
  const countries = await client.countries();
  if (client.offlineReason)
    throw new CalcBlocApiError(
      0,
      "network_error",
      `${client.offlineReason} Calculations need the CalcBloc API; tax tables are still available from the local data folder (get_tax_tables).`,
    );
  return countries;
}

async function prepareCalc(client: CalcBlocClient, kind: CalcKind, args: CalcArgs) {
  const countries = await onlineCountries(client);
  const country = resolveCountry(countries, args.country);
  const ep = requireCalc(country, kind);
  const year = resolveCalcYear(country, args.year);
  const salaryMeaning = checkSalary(country, kind, args.gross_salary);
  const warnings: string[] = [];
  const { region, warning } = resolveCalcRegion(country, kind, args.region);
  if (warning) warnings.push(warning);
  const options = resolveOptions(country, kind, args.options);
  const query: Record<string, QueryValue> = { country: country.code, salary: args.gross_salary, year, ...(region ? { region } : {}), ...options };
  return { country, ep, year, salaryMeaning, warnings, region, query };
}

export async function takeHomePay(client: CalcBlocClient, args: CalcArgs): Promise<ToolResult> {
  return guarded(async () => {
    const p = await prepareCalc(client, "net-salary", args);
    const r = await client.netSalary(p.query);
    const src = await calcSources(client, p.country, "net-salary", tableRegionFor(p.country, p.region), p.warnings, r.year);
    const warnings = [...p.warnings, ...(r.warnings ?? [])];
    const s = r.summary;
    const gross = s.grossAnnual ?? args.gross_salary;
    const place = p.region ? `${r.countryName} (${regionName(p.country, p.region)})` : r.countryName;
    const lines = [
      `Take-home pay in ${place}, tax year ${r.year}`,
      `Gross salary: ${money(gross, r.currency)} (${lowerFirst(p.salaryMeaning)})`,
      `Take-home pay: ${money(s.netAnnual, r.currency)} a year`,
    ];
    if (s.totalDeductions !== null && s.totalDeductions !== undefined) lines.push(`Total deductions: ${money(s.totalDeductions, r.currency)}`);
    if (s.effectiveRate !== null && s.effectiveRate !== undefined) lines.push(`Effective deduction rate: ${pct(s.effectiveRate)}`);
    const verification = verificationOf(r);
    lines.push(...verificationLine(verification));
    lines.push(...breakdownLines(r));
    if (r.notes.length) lines.push("", "Notes:", ...r.notes.map((n) => `- ${n}`));
    lines.push("", `Inputs used: ${inputsLine(r.inputs)}`);
    lines.push(`Calculator: ${r.calculatorUrl}`, `Tax tables: ${src.taxTablesUrl}`);
    lines.push(...creditFooter(src.sources, r.calculatorUrl, warnings));
    return ok(lines.join("\n"), {
      country: r.country,
      countryName: r.countryName,
      region: p.region ?? null,
      taxYear: r.year,
      currency: r.currency,
      grossSalary: gross,
      salaryMeaning: p.salaryMeaning,
      netAnnual: s.netAnnual ?? null,
      totalDeductions: s.totalDeductions ?? null,
      effectiveRate: s.effectiveRate ?? null,
      verification,
      results: r.results,
      breakdown: r.breakdown,
      notes: r.notes,
      inputs: r.inputs,
      taxTablesUrl: src.taxTablesUrl,
      ...creditFields(src.sources, r.calculatorUrl, warnings),
    });
  });
}

export async function employerCost(client: CalcBlocClient, args: CalcArgs): Promise<ToolResult> {
  return guarded(async () => {
    const p = await prepareCalc(client, "employer-cost", args);
    const r = await client.employerCost(p.query);
    const src = await calcSources(client, p.country, "employer-cost", tableRegionFor(p.country, p.region), p.warnings, r.year);
    const warnings = [...p.warnings, ...(r.warnings ?? [])];
    const s = r.summary;
    const place = p.region ? `${r.countryName} (${regionName(p.country, p.region)})` : r.countryName;
    const lines = [
      `Employer cost in ${place}, tax year ${r.year}`,
      `Gross salary: ${money(args.gross_salary, r.currency)} (${lowerFirst(p.salaryMeaning)})`,
      `Total cost to the employer: ${money(s.totalCost, r.currency)} a year`,
    ];
    if (s.monthlyCost !== null && s.monthlyCost !== undefined) lines.push(`Monthly cost: ${money(s.monthlyCost, r.currency)}`);
    if (s.multiplier !== null && s.multiplier !== undefined) lines.push(`Cost multiplier: ${s.multiplier} × salary`);
    const verification = verificationOf(r);
    lines.push(...verificationLine(verification));
    lines.push(...breakdownLines(r));
    if (r.notes.length) lines.push("", "Notes:", ...r.notes.map((n) => `- ${n}`));
    lines.push("", `Inputs used: ${inputsLine(r.inputs)}`);
    lines.push(`Calculator: ${r.calculatorUrl}`, `Tax tables: ${src.taxTablesUrl}`);
    lines.push(...creditFooter(src.sources, r.calculatorUrl, warnings));
    return ok(lines.join("\n"), {
      country: r.country,
      countryName: r.countryName,
      region: p.region ?? null,
      taxYear: r.year,
      currency: r.currency,
      grossSalary: args.gross_salary,
      salaryMeaning: p.salaryMeaning,
      totalCost: s.totalCost ?? null,
      monthlyCost: s.monthlyCost ?? null,
      multiplier: s.multiplier ?? null,
      verification,
      results: r.results,
      breakdown: r.breakdown,
      notes: r.notes,
      inputs: r.inputs,
      taxTablesUrl: src.taxTablesUrl,
      ...creditFields(src.sources, r.calculatorUrl, warnings),
    });
  });
}

/** Region parameter names of /compare, by country code. */
const COMPARE_REGION_PARAM: Record<string, string> = { us: "us_state", uk: "uk_region", canada: "ca_province", india: "in_state" };

export interface CompareArgs {
  country_a: string;
  country_b: string;
  gross_salary: number;
  currency?: string;
  region_a?: string;
  region_b?: string;
}

export async function compareCountries(client: CalcBlocClient, args: CompareArgs): Promise<ToolResult> {
  return guarded(async () => {
    const countries = await onlineCountries(client);
    const a = resolveCountry(countries, args.country_a);
    const b = resolveCountry(countries, args.country_b);
    if (a.code === b.code) throw new ToolInputError("Choose two different countries. To compare regions or options within one country, call calculate_take_home_pay twice.");
    for (const c of [a, b]) {
      if (!c.available_endpoints.includes("compare"))
        throw new ToolInputError(
          `Salary comparison is not available for ${c.name} yet. Countries that can be compared: ${countries.filter((x) => x.available_endpoints.includes("compare")).map((x) => x.code).join(", ")}. ${c.name}'s tax tables: ${c.endpoints["tax-tables"].pageUrl}.`,
        );
    }
    const currency = (args.currency ?? a.currency).trim().toUpperCase();
    if (currency !== a.currency && currency !== b.currency) throw new ToolInputError(`currency must be ${a.currency} (${a.name}) or ${b.currency} (${b.name}).`);
    const warnings: string[] = [];
    const query: Record<string, QueryValue> = { a: a.code, b: b.code, salary: args.gross_salary, currency };
    const regionOf: Record<string, string | undefined> = {};
    for (const [c, input] of [[a, args.region_a], [b, args.region_b]] as const) {
      if (!input?.trim()) continue;
      const param = COMPARE_REGION_PARAM[c.code];
      if (!param) {
        warnings.push(`Region "${input}" was ignored: the comparison uses ${c.name}'s national defaults.`);
        continue;
      }
      const { region } = resolveCalcRegion(c, "net-salary", input);
      if (region) {
        query[param] = region;
        regionOf[c.code] = region;
      }
    }
    const r = await client.compare(query);
    const [srcA, srcB] = await Promise.all([
      calcSources(client, a, "compare", tableRegionFor(a, regionOf[a.code]), warnings, r.a.taxYear),
      calcSources(client, b, "compare", tableRegionFor(b, regionOf[b.code]), warnings, r.b.taxYear),
    ]);
    warnings.push(...(r.warnings ?? []));
    const pairKey = Object.keys(r.exchangeRate).find((k) => /^[A-Z]{3}_[A-Z]{3}$/.test(k));
    const rate = pairKey ? Number(r.exchangeRate[pairKey]) : null;
    const side = (s: CompareSide, c: CountryInfo, tablesUrl: string) => ({
      country: s.country,
      countryName: c.name,
      place: s.place,
      taxYear: s.taxYear ?? c.current_year,
      currency: s.currency,
      gross: s.gross,
      incomeTax: s.incomeTax,
      contributions: s.contributions,
      net: s.net,
      effectiveRate: s.effectiveRate,
      grossInOtherCurrency: s.grossInOtherCurrency,
      netInOtherCurrency: s.netInOtherCurrency,
      parts: s.parts,
      assumptions: s.assumptions,
      taxTablesUrl: tablesUrl,
    });
    const sa = side(r.a, a, srcA.taxTablesUrl);
    const sb = side(r.b, b, srcB.taxTablesUrl);
    const taxYear = `${sa.taxYear} (${a.name}) / ${sb.taxYear} (${b.name})`;
    const sideLines = (s: typeof sa) => [
      `${s.place === s.countryName || s.place === s.country ? s.countryName : `${s.place}, ${s.countryName}`} (tax year ${s.taxYear}):`,
      `- Gross: ${money(s.gross, s.currency)}`,
      ...s.parts.map((p) => `- ${p.label}: ${money(p.amount, s.currency)}`),
      `- Take-home pay: ${money(s.net, s.currency)} (${pct(s.effectiveRate)} deducted)`,
      `- Assumptions: ${s.assumptions.join("; ")}`,
    ];
    const lines = [
      `Salary comparison: ${a.name} vs ${b.name}, ${money(args.gross_salary, currency)} a year`,
      "",
      ...sideLines(sa),
      "",
      ...sideLines(sb),
      "",
      r.interpretation,
      `Exchange rate: ${pairKey && rate ? `1 ${pairKey.slice(0, 3)} = ${Number(rate.toFixed(4))} ${pairKey.slice(4)}` : "n/a"}${r.exchangeRate.note ? `, ${r.exchangeRate.note}` : ""}`,
      `Comparison page: ${r.calculatorUrl}`,
      `Tax tables: ${sa.taxTablesUrl} and ${sb.taxTablesUrl}`,
      ...creditFooter([...srcA.sources, ...srcB.sources], r.calculatorUrl, warnings),
    ];
    return ok(lines.join("\n"), {
      taxYear,
      salary: args.gross_salary,
      currency,
      a: sa,
      b: sb,
      exchangeRate: { pair: pairKey ?? "", rate, date: r.exchangeRate.date ?? null, note: r.exchangeRate.note ?? null },
      difference: r.difference,
      interpretation: r.interpretation,
      ...creditFields(uniqueSources([...srcA.sources, ...srcB.sources]), r.calculatorUrl, warnings),
    });
  });
}

/** Official sources returned by the supplemental and equity endpoints, deduplicated and capped like the other tools. */
function resultSources(list: ResultSource[] | undefined, pageUrl: string, warnings: string[]): Source[] {
  return capSources(uniqueSources(list ?? []), pageUrl, warnings);
}

/**
 * The calcbloc.com page credited for a supplemental or equity result: the calculator page the API names (US bonus tax
 * calculator, stock option tax calculator), else the country's tax-table page rather than the generic developers page.
 */
function resultPage(attributionUrl: string | undefined, country: CountryInfo): string {
  if (attributionUrl && !/\/developers\/?(?:[?#].*)?$/.test(attributionUrl)) return attributionUrl;
  return country.endpoints["tax-tables"].pageUrl;
}

/**
 * Lines reduced to the fields the output schemas declare: MCP clients check structured content against the schema
 * with additionalProperties false, so a field the API adds later must not break the tool.
 */
function lineSource(s: ResultSource) {
  return {
    url: s.url,
    ...(s.title !== undefined ? { title: s.title } : {}),
    ...(s.retrievedAt !== undefined ? { retrievedAt: s.retrievedAt } : {}),
    ...(s.effectiveFrom !== undefined ? { effectiveFrom: s.effectiveFrom } : {}),
    ...(s.effectiveTo !== undefined ? { effectiveTo: s.effectiveTo } : {}),
  };
}

function supplementalLine(l: SupplementalLine) {
  return {
    label: l.label,
    withheld: l.withheld,
    liability: l.liability ?? null,
    ...(l.rate !== undefined ? { rate: l.rate } : {}),
    ...(l.note !== undefined ? { note: l.note } : {}),
    source: lineSource(l.source),
  };
}

function equityLine(l: EquityLine) {
  return {
    label: l.label,
    stage: l.stage,
    base: l.base,
    amount: l.amount,
    ...(l.rate !== undefined ? { rate: l.rate } : {}),
    ...(l.withheld !== undefined ? { withheld: l.withheld } : {}),
    ...(l.note !== undefined ? { note: l.note } : {}),
    source: lineSource(l.source),
  };
}

function placeOf(country: CountryInfo, kind: ExtraKind, region: string | null | undefined): string {
  if (!region) return country.name;
  const label = enumLabel(country, kind, "region", region);
  return `${country.name} (${label !== region ? label : regionName(country, region)})`;
}

export interface SupplementalArgs {
  country: string;
  gross_salary: number;
  amount: number;
  type?: string;
  region?: string;
  options?: Record<string, string | number | boolean>;
}

export async function supplementalWithholding(client: CalcBlocClient, args: SupplementalArgs): Promise<ToolResult> {
  return guarded(async () => {
    const kind = "supplemental-withholding" as const;
    const countries = await onlineCountries(client);
    const country = resolveCountry(countries, args.country);
    requireExtra(countries, country, kind);
    checkSalary(country, kind, args.gross_salary);
    const type = resolveEnumArg(country, kind, "type", "Payment type", args.type);
    const warnings: string[] = [];
    const { region, warning } = resolveCalcRegion(country, kind, args.region);
    if (warning) warnings.push(warning);
    const options = resolveOptions(country, kind, args.options);
    const query: Record<string, QueryValue> = {
      country: country.code,
      salary: args.gross_salary,
      amount: args.amount,
      ...(type ? { type } : {}),
      ...(region ? { region } : {}),
      ...options,
    };
    const r = await client.supplementalWithholding(query);
    warnings.push(...(r.warnings ?? []));
    const taxTablesUrl = country.endpoints["tax-tables"].pageUrl;
    const pageUrl = resultPage(r.attribution?.url, country);
    const sources = resultSources(r.sources, pageUrl, warnings);
    const s = r.summary;
    const cur = r.currency;
    const gap =
      s.difference === null || s.difference === undefined
        ? "the final tax could not be computed for every line (see the lines and notes)"
        : s.difference > 0
          ? `${money(s.difference, cur)} more than is withheld, settled after the year`
          : s.difference < 0
            ? `${money(-s.difference, cur)} less than is withheld, refunded after the year`
            : "the same as the withholding";
    const lines = [
      `Supplemental withholding in ${placeOf(country, kind, r.region)}, tax year ${r.year}`,
      `Payment: ${money(s.amount, cur)} (${enumLabel(country, kind, "type", r.type)}) on a regular gross salary of ${money(args.gross_salary, cur)} a year`,
      `Method: ${r.method}`,
      `Withheld from the payment: ${money(s.totalWithheld, cur)}; net payment: ${money(s.netPayment, cur)}`,
      `Final tax the payment adds: ${money(s.totalLiability, cur)} (${gap})`,
      "",
      `Lines (withheld | final tax added, ${cur}):`,
      ...r.lines.map((l) => `- ${l.label}: ${money(l.withheld, cur)} | ${l.liability === null ? "n/a" : money(l.liability, cur)}${l.note ? ` (${l.note})` : ""}`),
    ];
    if (r.notes.length) lines.push("", "Notes:", ...r.notes.map((n) => `- ${n}`));
    lines.push("", `Inputs used: ${inputsLine(r.inputs)}`, `Page: ${pageUrl}`, `Tax tables: ${taxTablesUrl}`);
    lines.push(...creditFooter(sources, pageUrl, warnings));
    return ok(lines.join("\n"), {
      country: r.country,
      countryName: r.countryName,
      region: r.region ?? null,
      taxYear: r.year,
      currency: cur,
      type: r.type,
      grossSalary: args.gross_salary,
      amount: s.amount,
      method: r.method,
      lines: r.lines.map(supplementalLine),
      totalWithheld: s.totalWithheld,
      totalLiability: s.totalLiability ?? null,
      difference: s.difference ?? null,
      netPayment: s.netPayment,
      notes: r.notes,
      inputs: r.inputs,
      taxTablesUrl,
      ...creditFields(sources, pageUrl, warnings),
    });
  });
}

export interface EquityArgs {
  country: string;
  instrument: string;
  units: number;
  grant_date: string;
  event_date: string;
  fmv_event: number;
  gross_salary: number;
  fmv_grant?: number;
  exercise_price?: number;
  sale_price?: number;
  sale_date?: string;
  region?: string;
  options?: Record<string, string | number | boolean>;
}

/** What the taxing event is called for an instrument. */
function eventWord(instrument: string): string {
  if (instrument === "rsu") return "vest";
  if (instrument.startsWith("ess_")) return "taxing point";
  return "exercise";
}

export async function equityTax(client: CalcBlocClient, args: EquityArgs): Promise<ToolResult> {
  return guarded(async () => {
    const kind = "equity-tax" as const;
    const countries = await onlineCountries(client);
    const country = resolveCountry(countries, args.country);
    requireExtra(countries, country, kind);
    const instrument = resolveEnumArg(country, kind, "instrument", "Instrument", args.instrument);
    if (!instrument) throw new ToolInputError(`instrument is required for ${country.name}: one of ${country.equity_tax?.instruments.join(", ")}.`);
    checkSalary(country, kind, args.gross_salary);
    if ((args.sale_price === undefined) !== (args.sale_date === undefined)) throw new ToolInputError("sale_price and sale_date go together: give both for the tax on a sale, or neither.");
    if (args.event_date < args.grant_date) throw new ToolInputError(`event_date (${args.event_date}) cannot be before grant_date (${args.grant_date}).`);
    if (args.sale_date && args.sale_date < args.event_date) throw new ToolInputError(`sale_date (${args.sale_date}) cannot be before event_date (${args.event_date}).`);
    const warnings: string[] = [];
    const { region, warning } = resolveCalcRegion(country, kind, args.region);
    if (warning) warnings.push(warning);
    const options = resolveOptions(country, kind, args.options);
    const optional: Record<string, QueryValue | undefined> = { fmv_grant: args.fmv_grant, exercise_price: args.exercise_price, sale_price: args.sale_price, sale_date: args.sale_date };
    const query: Record<string, QueryValue> = {
      country: country.code,
      instrument,
      units: args.units,
      grant_date: args.grant_date,
      event_date: args.event_date,
      fmv_event: args.fmv_event,
      salary: args.gross_salary,
      ...Object.fromEntries(Object.entries(optional).filter((e): e is [string, QueryValue] => e[1] !== undefined)),
      ...(region ? { region } : {}),
      ...options,
    };
    const r = await client.equityTax(query);
    const x = r.result;
    warnings.push(...(r.warnings ?? []));
    const taxTablesUrl = country.endpoints["tax-tables"].pageUrl;
    const pageUrl = resultPage(r.attribution?.url, country);
    const sources = resultSources(x.sources, pageUrl, warnings);
    const cur = x.currency;
    const instrumentName = enumLabel(country, kind, "instrument", x.instrument);
    const when = eventWord(x.instrument);
    const lineText = (l: EquityLine) =>
      `- ${l.label}: ${money(l.amount, cur)} on ${money(l.base, cur)}${l.rate !== undefined ? ` at ${pct(l.rate)}` : ""}${l.withheld !== undefined ? ` (withheld ${money(l.withheld, cur)})` : ""}${l.note ? `. ${l.note}` : ""}`;
    const atEvent = x.lines.filter((l) => l.stage === "event");
    const atSale = x.lines.filter((l) => l.stage === "sale");
    const lines = [
      `Equity tax in ${placeOf(country, kind, x.region)}, tax year ${x.taxYear}`,
      `Instrument: ${instrumentName}, ${x.units.toLocaleString("en-US")} units; taxable at ${when}: ${money(x.taxableAtEvent, cur)}`,
    ];
    if (atEvent.length) lines.push("", `At ${when} (${args.event_date}):`, ...atEvent.map(lineText));
    if (atSale.length) lines.push("", `At sale (${args.sale_date ?? "sale"}):`, ...atSale.map(lineText));
    lines.push("", `Total tax at ${when}: ${money(x.totalTaxAtEvent, cur)}`);
    lines.push(`Total tax at sale: ${x.totalTaxAtSale === null ? (args.sale_date ? "not computed (see notes)" : "n/a (no sale given)") : money(x.totalTaxAtSale, cur)}`);
    if (x.flags.length) lines.push(`Flags: ${x.flags.join("; ")}`);
    if (x.scenarios.length) lines.push("", "Scenarios:", ...x.scenarios.map((sc) => `- ${sc.name}: ${sc.description} Total tax: ${money(sc.totalTax, cur)}.`));
    if (x.notes.length) lines.push("", "Notes:", ...x.notes.map((n) => `- ${n}`));
    lines.push("", `Inputs used: ${inputsLine(r.inputs)}`, `Page: ${pageUrl}`, `Tax tables: ${taxTablesUrl}`);
    lines.push(...creditFooter(sources, pageUrl, warnings));
    return ok(lines.join("\n"), {
      country: r.country,
      countryName: r.countryName,
      region: x.region ?? null,
      taxYear: x.taxYear,
      currency: cur,
      instrument: x.instrument,
      instrumentName,
      units: x.units,
      taxableAtEvent: x.taxableAtEvent,
      lines: x.lines.map(equityLine),
      totalTaxAtEvent: x.totalTaxAtEvent,
      totalTaxAtSale: x.totalTaxAtSale ?? null,
      flags: x.flags,
      scenarios: x.scenarios.map((sc) => ({ name: sc.name, description: sc.description, totalTax: sc.totalTax, lines: sc.lines.map(equityLine) })),
      notes: x.notes,
      inputs: r.inputs,
      taxTablesUrl,
      ...creditFields(sources, pageUrl, warnings),
    });
  });
}

export interface TaxTablesArgs {
  country: string;
  year?: string;
  region?: string;
  group?: "income-tax" | "employee" | "employer" | "other";
  sections?: string[];
}

export async function taxTables(client: CalcBlocClient, args: TaxTablesArgs): Promise<ToolResult> {
  return guarded(async () => {
    const countries = await client.countries();
    const country = resolveCountry(countries, args.country);
    const year = resolveTableYear(country, args.year);
    const warnings: string[] = [];
    const { region, warning } = resolveTableRegion(country, args.region);
    if (warning) warnings.push(warning);
    const { table: t, origin } = await client.taxTable(country.code, year, region);
    const underReview = t.underReview ?? [];
    if (t.notice) warnings.push(t.notice);

    let sections = t.sections;
    if (args.group) sections = sections.filter((s) => s.group === args.group);
    if (args.sections?.length) {
      const wanted = new Set(args.sections.map((s) => s.trim()));
      const unknown = [...wanted].filter((id) => !t.sections.some((s) => s.id === id));
      if (unknown.length) warnings.push(`Unknown section id(s): ${unknown.join(", ")}. See sectionIndex for the ids.`);
      sections = sections.filter((s) => wanted.has(s.id));
    }
    if (args.group && !sections.length) warnings.push(`No "${args.group}" sections in this table.`);

    const index = t.sections.map((s) => ({ id: s.id, title: s.title, group: s.group, rows: s.rows.length }));
    const body = sections.flatMap((s) => ["", ...renderSection(s, t.currency, underReview)]);
    const truncated = body.join("\n").length > MAX_TABLE_TEXT && !args.sections?.length;
    const regionPart = t.region ? `, ${t.region.name}` : "";
    const period = t.effectiveFrom ? ` (in force ${t.effectiveFrom} to ${t.effectiveTo ?? "further notice"})` : "";
    const apiUrl = `${client.apiUrl}/tax-tables/${t.country}/${t.year}${t.region ? `?region=${t.region.code}` : ""}`;
    const csvUrl = `${apiUrl}${t.region ? "&" : "?"}format=csv`;
    const lines = [`Tax tables: ${t.countryName}${regionPart}, tax year ${t.yearLabel ?? t.year}${period}`, `Currency: ${t.currency}. Status: ${t.status ?? "n/a"}${underReview.length ? `; under review: ${underReview.join(", ")}` : ""}.`];
    if (country.years_available.length > 1) lines.push(`Other years: ${country.years_available.filter((y) => y !== t.year).join(", ")}.`);
    if (truncated) {
      warnings.push("The full table is long, so only the section index is shown. Call get_tax_tables again with group (income-tax, employee, employer, other) or sections (ids below).");
      lines.push("", "Sections:", ...index.map((s) => `- ${s.id} [${s.group}]: ${s.title} (${s.rows} rows)`));
    } else {
      lines.push(...body);
    }
    const shown = truncated ? [] : sections;
    const sources = args.group || args.sections?.length ? sectionSources(sections) : tableSources(t);
    lines.push("", `Page: ${t.pageUrl}`, `Download: ${csvUrl}`);
    if (origin === "local") lines.push("(Read from the local CalcBloc data folder set in CALCBLOC_DATA_DIR.)");
    lines.push(...creditFooter(sources, t.pageUrl, warnings));
    return ok(lines.join("\n"), {
      country: t.country,
      countryName: t.countryName,
      region: t.region?.code ?? null,
      taxYear: t.year,
      yearLabel: t.yearLabel ?? t.year,
      effectiveFrom: t.effectiveFrom ?? null,
      effectiveTo: t.effectiveTo ?? null,
      currency: t.currency,
      status: t.status ?? null,
      sectionIndex: index,
      sections: shown.map((s) => ({
        id: s.id,
        title: s.title,
        group: s.group,
        kind: s.kind,
        ...(s.basis ? { basis: s.basis } : {}),
        ...(s.note ? { note: s.note } : {}),
        rows: s.rows as unknown as Record<string, unknown>[],
        ...(s.source ? { source: s.source } : {}),
        underReview: underReview.includes(s.id),
      })),
      truncated,
      yearsAvailable: country.years_available,
      dataOrigin: origin,
      apiUrl,
      csvUrl,
      ...creditFields(sources, t.pageUrl, warnings),
    });
  });
}

export async function listCountries(client: CalcBlocClient, args: { country?: string }): Promise<ToolResult> {
  return guarded(async () => {
    const countries = await client.countries();
    const summary = countries.map((c) => ({
      code: c.code,
      shortCode: shortCodeOf(c),
      name: c.name,
      currency: c.currency,
      currentYear: c.current_year,
      yearsAvailable: c.years_available,
      calculationYears: c.endpoints["net-salary"] || c.endpoints["employer-cost"] ? calcYearsOf(c) : [],
      takeHomePay: !!c.endpoints["net-salary"],
      employerCost: !!c.endpoints["employer-cost"],
      compare: c.available_endpoints.includes("compare"),
      supplementalWithholding: supportsExtra(c, "supplemental-withholding"),
      equityTax: supportsExtra(c, "equity-tax"),
      taxTables: true,
      taxTablesUrl: c.endpoints["tax-tables"].pageUrl,
    }));
    const pageUrl = "https://calcbloc.com/developers";
    const warnings: string[] = [];
    if (!args.country) {
      const calc = summary.filter((c) => c.takeHomePay);
      const lines = [
        `CalcBloc covers ${summary.length} countries. Tax tables are available for all of them; take-home pay calculations for ${calc.length}, employer cost for ${summary.filter((c) => c.employerCost).length}, compare for ${summary.filter((c) => c.compare).length}, supplemental (bonus) withholding for ${summary.filter((c) => c.supplementalWithholding).length}, equity tax (RSUs, stock options) for ${summary.filter((c) => c.equityTax).length}. Use the code shown (older keys such as new-zealand also work).`,
        "",
        ...summary.map((c) => {
          const what = [
            c.takeHomePay && "take-home pay",
            c.employerCost && "employer cost",
            c.compare && "compare",
            c.supplementalWithholding && "supplemental withholding",
            c.equityTax && "equity tax",
            "tax tables",
          ]
            .filter(Boolean)
            .join(", ");
          return `- ${c.shortCode}: ${c.name} (${c.currency}), tax year ${c.currentYear}${c.yearsAvailable.length > 1 ? ` (tables also ${c.yearsAvailable.slice(1).join(", ")})` : ""}${c.calculationYears.length > 1 ? `, calculations for ${c.calculationYears.join(", ")}` : ""}: ${what}`;
        }),
        "",
        "Call list_countries with a country code for its regions and calculation options.",
        "",
        `${ATTRIBUTION}: ${pageUrl}`,
      ];
      return ok(lines.join("\n"), { countries: summary, details: null, ...creditFields([], pageUrl, warnings) });
    }
    const c = resolveCountry(countries, args.country);
    const calc = (kind: CalcKind) => {
      const ep = c.endpoints[kind];
      if (!ep) return null;
      const salary = ep.parameters.find((p) => p.name === "salary")?.description ?? "";
      const regions = ep.parameters.find((p) => p.name === "region")?.values ?? [];
      return { calculatorUrl: ep.calculatorUrl, salary, regions, options: optionParams(c, kind) as unknown as Record<string, unknown>[], verification: ep.verification ?? null };
    };
    const extra = (kind: ExtraKind) => {
      const params = endpointParams(c, kind);
      if (!params) return null;
      const rp = params.find((p) => p.name === "region");
      const values = kind === "equity-tax" ? (c.equity_tax?.instruments ?? []) : (c.endpoints["supplemental-withholding"]?.types ?? []);
      return { values, regions: rp?.values ?? [], regionRequired: !!rp?.required, options: optionParams(c, kind) as unknown as Record<string, unknown>[] };
    };
    const details = {
      code: c.code,
      taxTableRegions: c.endpoints["tax-tables"].regions,
      takeHomePay: calc("net-salary"),
      employerCost: calc("employer-cost"),
      supplementalWithholding: extra("supplemental-withholding"),
      equityTax: extra("equity-tax"),
    };
    const lines = [`${c.name} (${shortCodeOf(c)}), currency ${c.currency}, current tax year ${c.current_year}; tax-table years: ${c.years_available.join(", ")}${c.endpoints["net-salary"] || c.endpoints["employer-cost"] ? `; calculation years: ${calcYearsOf(c).join(", ")}` : ""}.`, `Tax tables: ${c.endpoints["tax-tables"].pageUrl}`];
    lines.push(details.taxTableRegions.length ? `Regional tax tables: ${details.taxTableRegions.map((r) => `${r.code} (${r.name})`).join(", ")}` : "No regional tax tables.");
    for (const [label, kind, d] of [["Take-home pay", "net-salary", details.takeHomePay], ["Employer cost", "employer-cost", details.employerCost]] as const) {
      if (!d) {
        lines.push("", `${label}: not available yet (tax tables only).`);
        continue;
      }
      lines.push("", `${label} (${d.calculatorUrl}):`, `- gross_salary: ${d.salary}`);
      if (d.verification) lines.push(`- verification: ${VERIFICATION_LABEL[d.verification] ?? d.verification}`);
      const rp = c.endpoints[kind]?.parameters.find((p) => p.name === "region");
      if (d.regions.length) lines.push(`- region${rp?.required ? " (REQUIRED)" : ""}: ${d.regions.map((r) => (rp?.labels?.[r] ? `${r} (${rp.labels[r]})` : r)).join(", ")}`);
      lines.push(`- options: ${describeOptions(c, kind)}`);
    }
    for (const [label, kind, d, what] of [
      ["Supplemental withholding (calculate_supplemental_withholding)", "supplemental-withholding", details.supplementalWithholding, "type"],
      ["Equity tax (calculate_equity_tax)", "equity-tax", details.equityTax, "instrument"],
    ] as const) {
      if (!d) {
        lines.push("", `${label}: not available for ${c.name} yet.`);
        continue;
      }
      lines.push("", `${label}:`, `- ${what}: ${d.values.map((v) => { const l = enumLabel(c, kind, what, v); return l !== v ? `${v} (${l})` : v; }).join(", ")}`);
      const rp = endpointParams(c, kind)?.find((p) => p.name === "region");
      if (d.regions.length) lines.push(`- region${d.regionRequired ? " (REQUIRED)" : ""}: ${d.regions.map((r) => (rp?.labels?.[r] ? `${r} (${rp.labels[r]})` : r)).join(", ")}`);
      lines.push(`- options: ${describeOptions(c, kind)}`);
    }
    lines.push("", `${ATTRIBUTION}: ${pageUrl}`);
    return ok(lines.join("\n"), { countries: summary.filter((s) => s.code === c.code), details, ...creditFields([], c.endpoints["tax-tables"].pageUrl, warnings) });
  });
}

/* ----------------------------------------------------------- API 1.9: cross-border equity ----------------------------------------------------------- */

export interface CrossBorderArgs {
  instrument: string;
  units: number;
  grant_date: string;
  vest_date?: string;
  event_date: string;
  fmv_event: number;
  exercise_price?: number;
  currency?: string;
  periods: { country: string; start: string; end: string; workdays?: number }[];
  salaries?: Record<string, number>;
  options?: Record<string, Record<string, string | number | boolean>>;
  residence?: string;
  grant_country?: string;
  us_citizen?: boolean;
}

/** The module /cross-border-equity estimates a country with: its equity-tax module, else its supplemental module. */
function crossBorderKind(c: CountryInfo): ExtraKind | null {
  if (c.equity_tax) return "equity-tax";
  if (c.endpoints["supplemental-withholding"]) return "supplemental-withholding";
  return null;
}

/** A value of the compact encodings (country:start:end, country.option:value) must not carry its separators. */
function compactValue(where: string, v: string | number | boolean): string {
  const s = String(v).trim();
  if (!s || /[,:]/.test(s) || s.length > 40) throw new ToolInputError(`${where}: "${s.slice(0, 40)}" must be 1 to 40 characters without commas or colons.`);
  return s;
}

/**
 * Per-country options for /cross-border-equity, checked against the parameters of the module that estimates each
 * country (region and the country's own instrument included), in the API's country.option:value encoding.
 */
function crossBorderOptions(countries: CountryInfo[], periodCountries: CountryInfo[], options: CrossBorderArgs["options"], warnings: string[]): string[] {
  const out: string[] = [];
  const regionGiven = new Set<string>();
  for (const [rawCountry, opts] of Object.entries(options ?? {})) {
    const c = resolveCountry(countries, rawCountry);
    const kind = crossBorderKind(c);
    if (!kind) {
      warnings.push(`Options for ${c.name} were ignored: CalcBloc has no tax estimate for ${c.name}, only the split of the income.`);
      continue;
    }
    const rest: Record<string, string | number | boolean> = {};
    for (const [k, v] of Object.entries(opts ?? {})) {
      const key = k.trim().toLowerCase();
      if (key === "region") {
        const { region } = resolveCalcRegion(c, kind, String(v));
        if (region) {
          out.push(`${c.code}.region:${compactValue(`options.${rawCountry}.region`, region)}`);
          regionGiven.add(c.code);
        }
      } else if (key === "instrument") {
        if (kind !== "equity-tax") throw new ToolInputError(`options.${rawCountry}.instrument: ${c.name} is estimated with its supplemental-withholding module, which has no instruments.`);
        const inst = resolveEnumArg(c, kind, "instrument", "Instrument", String(v));
        if (inst) out.push(`${c.code}.instrument:${compactValue(`options.${rawCountry}.instrument`, inst)}`);
      } else rest[k] = v;
    }
    for (const [k, v] of Object.entries(resolveOptions(c, kind, rest))) out.push(`${c.code}.${k}:${compactValue(`options.${rawCountry}.${k}`, v)}`);
  }
  // A region the module requires (Canada's province) is checked here, with the codes, before any request.
  for (const c of periodCountries) {
    const kind = crossBorderKind(c);
    const rp = kind ? endpointParams(c, kind)?.find((p) => p.name === "region") : undefined;
    if (kind && rp?.required && !regionGiven.has(c.code)) {
      const values = rp.values ?? [];
      const list = values.map((v) => (rp.labels?.[v] ? `${v} (${rp.labels[v]})` : v)).join(", ");
      throw new ToolInputError(`${c.name} needs a region for its estimate: pass options {"${shortCodeOf(c)}": {"region": "${values[0] ?? "…"}"}} with one of ${list}.`);
    }
  }
  return out;
}

export async function crossBorderEquity(client: CalcBlocClient, args: CrossBorderArgs): Promise<ToolResult> {
  return guarded(async () => {
    const countries = await onlineCountries(client);
    const instrument = args.instrument.trim().toLowerCase();
    if (instrument === "stock_option" && args.exercise_price === undefined) throw new ToolInputError("exercise_price is required for stock_option.");
    if (args.event_date < args.grant_date) throw new ToolInputError(`event_date (${args.event_date}) cannot be before grant_date (${args.grant_date}).`);
    if (args.vest_date && (args.vest_date < args.grant_date || args.vest_date > args.event_date))
      throw new ToolInputError(`vest_date (${args.vest_date}) must lie between grant_date (${args.grant_date}) and event_date (${args.event_date}).`);
    if (!args.periods.length) throw new ToolInputError("periods needs at least one work period: { country, start, end, workdays? }.");
    const warnings: string[] = [];
    const periodCountries: CountryInfo[] = [];
    const periods = args.periods.map((p, i) => {
      const c = resolveCountry(countries, p.country);
      if (p.end < p.start) throw new ToolInputError(`periods[${i}]: end (${p.end}) is before start (${p.start}).`);
      if (!periodCountries.includes(c)) periodCountries.push(c);
      return `${c.code}:${p.start}:${p.end}${p.workdays !== undefined ? `:${p.workdays}` : ""}`;
    });
    const salaries = Object.entries(args.salaries ?? {}).map(([k, v]) => `${resolveCountry(countries, k).code}:${v}`);
    const options = crossBorderOptions(countries, periodCountries, args.options, warnings);
    const optional: Record<string, QueryValue | undefined> = {
      vest_date: args.vest_date,
      exercise_price: args.exercise_price,
      currency: args.currency?.trim().toUpperCase(),
      residence: args.residence ? resolveCountry(countries, args.residence).code : undefined,
      grant_country: args.grant_country ? resolveCountry(countries, args.grant_country).code : undefined,
      us_citizen: args.us_citizen,
      salaries: salaries.length ? salaries.join(",") : undefined,
      options: options.length ? options.join(",") : undefined,
    };
    const query: Record<string, QueryValue> = {
      instrument,
      units: args.units,
      grant_date: args.grant_date,
      event_date: args.event_date,
      fmv_event: args.fmv_event,
      periods: periods.join(","),
      ...Object.fromEntries(Object.entries(optional).filter((e): e is [string, QueryValue] => e[1] !== undefined)),
    };
    const r = await client.crossBorderEquity(query);
    const x = r.result;
    warnings.push(...(r.warnings ?? []));
    const pageUrl = r.attribution?.url ?? DEVELOPERS_URL;
    const allSources: ResultSource[] = [...x.sources, ...x.countries.flatMap((c) => [...c.sources, ...(c.estimate?.sources ?? [])]), ...x.relief.flatMap((rl) => (rl.treatySource ? [rl.treatySource] : []))];
    const sources = resultSources(allSources, pageUrl, warnings);
    const nameOf = (code: string) => countries.find((c) => c.code === code)?.name ?? code;
    const cur = x.currency;
    const countryOut = (c: CrossBorderCountry) => ({
      country: c.country,
      countryName: nameOf(c.country),
      covered: c.covered,
      currency: c.currency,
      workdays: c.workdays,
      workdayShare: c.workdayShare,
      method: c.method,
      methodLabel: c.methodLabel,
      oecdDefault: c.oecdDefault,
      ruleStatus: c.ruleStatus,
      basis: c.basis,
      taxableShare: c.taxableShare,
      taxableAmount: c.taxableAmount,
      taxableAmountLocal: c.taxableAmountLocal,
      isResidence: c.isResidence,
      estimate: c.estimate
        ? {
            engine: c.estimate.engine,
            instrument: c.estimate.instrument,
            method: c.estimate.method,
            taxYear: c.estimate.taxYear,
            taxableAmount: c.estimate.taxableAmount,
            estimatedTax: c.estimate.estimatedTax,
            withheld: c.estimate.withheld ?? null,
            lines: c.estimate.lines.map((l) => ({
              label: l.label,
              amount: l.amount,
              ...(l.withheld !== undefined ? { withheld: l.withheld } : {}),
              ...(l.rate !== undefined ? { rate: l.rate } : {}),
              ...(l.note !== undefined ? { note: l.note } : {}),
            })),
            notes: c.estimate.notes,
          }
        : null,
      notes: c.notes,
    });
    const shown = x.countries.map(countryOut);
    const lines = [
      `Cross-border equity (estimate): ${x.instrument === "rsu" ? "RSUs" : "stock options"}, ${x.units.toLocaleString("en-US")} units, income ${money(x.totalIncome, cur)} at the event (${x.eventDate})`,
      `Sourcing period ${x.sourcingPeriod.start} to ${x.sourcingPeriod.end} (${x.sourcingPeriod.weekdays} weekdays, ${x.totalWorkdays} workdays counted); residence at the event: ${nameOf(x.residence.country)}; grant country: ${nameOf(x.grantCountry.country)}`,
      `Work periods: ${x.periods.map((p) => `${nameOf(p.country)} ${p.start} to ${p.end}: ${p.workdaysUsed} workdays${p.computed ? " (Monday to Friday, counted)" : ""}${p.clipped ? " (clipped to the sourcing period)" : ""}`).join("; ")}`,
      "",
      "By country:",
    ];
    for (const c of shown) {
      lines.push(
        `- ${c.countryName}${c.isResidence ? " (residence)" : ""}: ${pct(c.workdayShare)} of the workdays; taxable share ${pct(c.taxableShare)} = ${money(c.taxableAmount, cur)}${c.currency !== cur ? ` (${money(c.taxableAmountLocal, c.currency)})` : ""}; basis ${c.basis}; rule: ${c.methodLabel}${c.oecdDefault ? " (OECD default)" : ""} [${c.ruleStatus}]`,
      );
      if (c.estimate) {
        lines.push(`  Estimated tax ${money(c.estimate.estimatedTax, c.currency)}${c.estimate.withheld !== null ? `, withheld ${money(c.estimate.withheld, c.currency)}` : ""} (${c.estimate.method}, tax year ${c.estimate.taxYear}):`);
        for (const l of c.estimate.lines) lines.push(`    - ${l.label}: ${money(l.amount, c.currency)}${l.withheld !== undefined ? ` (withheld ${money(l.withheld, c.currency)})` : ""}${l.rate !== undefined ? ` at ${pct(l.rate)}` : ""}`);
      } else if (!c.covered) lines.push("  No tax estimate for this country (the split only).");
      for (const n of c.notes) lines.push(`  Note: ${n}`);
    }
    if (x.relief.length) lines.push("", "Double taxation (relief not computed):", ...x.relief.map((rl) => `- ${nameOf(rl.source)} / ${nameOf(rl.other)}, overlap ${money(rl.overlap, cur)}, treaty ${rl.treaty}: ${rl.text}`));
    if (x.flags.length) lines.push("", `Flags: ${x.flags.join(", ")}`);
    if (x.underReview.length) lines.push(`Rules not yet confirmed (OECD default used): ${x.underReview.join(", ")}`);
    if (x.notes.length) lines.push("", "Notes:", ...x.notes.map((n) => `- ${n}`));
    const rates = Object.entries(x.fx.rates).map(([k, v]) => `${k.replace("_", "/")} ${v}`);
    if (rates.length) lines.push(`Exchange rates (ECB reference, ${x.fx.referenceDate}): ${rates.join(", ")}`);
    lines.push("", `Inputs used: ${inputsLine(r.inputs)}`, `Page: ${pageUrl}`);
    lines.push(...creditFooter(sources, pageUrl, warnings));
    return ok(lines.join("\n"), {
      estimate: true,
      label: x.label,
      instrument: x.instrument,
      units: x.units,
      currency: cur,
      totalIncome: x.totalIncome,
      sourcingPeriod: x.sourcingPeriod,
      eventDate: x.eventDate,
      residence: x.residence,
      grantCountry: x.grantCountry,
      totalWorkdays: x.totalWorkdays,
      periods: x.periods.map((p) => ({ country: p.country, start: p.start, end: p.end, workdaysGiven: p.workdaysGiven ?? null, workdaysUsed: p.workdaysUsed, computed: p.computed, clipped: p.clipped })),
      countries: shown,
      relief: x.relief.map((rl) => ({ source: rl.source, other: rl.other, overlap: rl.overlap, kind: rl.kind, treaty: rl.treaty, text: rl.text })),
      flags: x.flags,
      notes: x.notes,
      underReview: x.underReview,
      fx: { referenceDate: x.fx.referenceDate, rates: x.fx.rates },
      inputs: r.inputs,
      ...creditFields(sources, pageUrl, warnings),
    });
  });
}

/* ----------------------------------------------------------- API 1.9: trade ----------------------------------------------------------- */

/** Who makes the final determination, by tariff (the figures are never a customs ruling). */
const TRADE_CAVEAT: Record<string, string> = {
  eu: "TARIC is not legally binding (the Official Journal of the European Union is); the customs authority of the member state of import makes the final determination of classification, origin and duty.",
  us: "The Harmonized Tariff Schedule figures are not a ruling: U.S. Customs and Border Protection makes the final determination of classification, origin and duty.",
  gb: "The UK Trade Tariff figures are not a ruling: HMRC makes the final determination of classification, origin and duty.",
  in: "The tariff figures are not a ruling: Indian customs (CBIC) makes the final determination of classification, origin and duty.",
};
export const tradeCaveat = (destination: string): string =>
  TRADE_CAVEAT[destination] ?? "The tariff figures are not a ruling: the customs authority of the importing country makes the final determination of classification, origin and duty.";

const MAX_LIST = 10;
const MAX_TARIFF_TEXT = 30_000;
const DESTINATIONS_HINT = 'gb (the UK), eu or an EU member state (de, fr, it, es, nl…; its import VAT applies), us (the United States) or in (India)';

/** destination and its alias importer: one of them is required; both must name the same country. */
function destinationOf(args: { destination?: string; importer?: string }, name = "destination"): string {
  const a = args.destination?.trim();
  const b = args.importer?.trim();
  if (a && b && a.toLowerCase() !== b.toLowerCase()) throw new ToolInputError(`${name} and importer name different importing countries ("${a}", "${b}"); give one of them.`);
  const d = a || b;
  if (!d) throw new ToolInputError(`${name} (the importing country) is required: ${DESTINATIONS_HINT}.`);
  return d;
}

function hsCode(raw: string, min: number): string {
  const digits = raw.replace(/[\s.]/g, "");
  if (!new RegExp(`^\\d{${min},10}$`).test(digits)) throw new ToolInputError(`hs_code must be ${min} to 10 digits of a commodity code (an HS prefix or the full 10-digit code); dots and spaces are ignored. Got "${raw}".`);
  return digits;
}

/** Additional or document codes: an array or a comma-separated string of 4-character codes. */
function codeList(name: string, raw: string | string[] | undefined, max: number): string | undefined {
  if (raw === undefined) return undefined;
  const list = (Array.isArray(raw) ? raw : raw.split(",")).map((s) => s.trim().toUpperCase()).filter(Boolean);
  if (!list.length) return undefined;
  if (list.length > max) throw new ToolInputError(`${name}: at most ${max} codes.`);
  const bad = list.find((c) => !/^[A-Z0-9]{4}$/.test(c));
  if (bad) throw new ToolInputError(`${name}: "${bad}" is not a 4-character code (letters and digits, e.g. ${name === "documents" ? "D008" : "8A95"}).`);
  return list.join(",");
}

const tariffOut = (t: TariffMeta) => ({ destination: t.destination, nomenclature: t.nomenclature, version: t.version, asOf: t.as_of, publisher: t.publisher, source: t.source, licence: t.licence });

function measureBrief(m: TradeMeasure) {
  const q = m.quota;
  return {
    measureType: m.measure_type,
    type: m.measure_type_description,
    area: m.geographical_area_description,
    ...(m.agreement ? { agreement: m.agreement } : {}),
    ...(m.additional_code ? { additionalCode: `${m.additional_code.code} ${m.additional_code.description}`.trim() } : {}),
    ...(q ? { quota: `${q.order_number}${q.volume !== null ? `: ${q.volume.toLocaleString("en-US")}${q.unit ? ` ${q.unit}` : ""}` : ""}${q.period_start ? ` (${q.period_start} to ${q.period_end ?? "…"})` : ""}` } : {}),
    duty: m.duty_described,
    dutyText: m.duty_text,
    ...(m.conditions?.length ? { conditional: true } : {}),
    ...(m.legal_acts[0] ? { legalAct: m.legal_acts[0].code } : {}),
    validFrom: m.valid_from,
    validTo: m.valid_to ?? null,
  };
}

/** Measures that differ only by additional code (exporter-specific anti-dumping duties, say), counted with the first codes. */
function groupMeasures(list: TradeMeasure[]) {
  const groups = new Map<string, { type: string; extraType: string | null; area: string; duty: string; legalAct?: string; count: number; additionalCodes: string[] }>();
  for (const m of list) {
    const legalAct = m.legal_acts[0]?.code;
    const key = [m.measure_type, m.geographical_area, m.duty_described, legalAct ?? ""].join("|");
    let g = groups.get(key);
    if (!g) {
      g = { type: m.measure_type_description, extraType: m.extra_type ?? null, area: m.geographical_area_description, duty: m.duty_described, ...(legalAct ? { legalAct } : {}), count: 0, additionalCodes: [] };
      groups.set(key, g);
    }
    g.count++;
    if (m.additional_code && g.additionalCodes.length < MAX_LIST) g.additionalCodes.push(m.additional_code.code);
  }
  return [...groups.values()];
}

const groupText = (g: ReturnType<typeof groupMeasures>[number]) =>
  `${g.type} (${g.area}): ${g.duty}${g.legalAct ? `, ${g.legalAct}` : ""}${g.count > 1 || g.additionalCodes.length ? `; ${g.count} measure${g.count === 1 ? "" : "s"}${g.additionalCodes.length ? `, additional codes ${g.additionalCodes.join(", ")}${g.count > g.additionalCodes.length ? ", …" : ""}` : ""}` : ""}`;

const briefText = (m: ReturnType<typeof measureBrief>) =>
  `${m.agreement ? `${m.agreement} ` : ""}${m.area}: ${m.duty}${m.additionalCode ? ` [${m.additionalCode}]` : ""}${m.quota ? ` (quota ${m.quota})` : ""}${m.conditional ? " (conditional)" : ""}`;

/** Official sources of a trade answer: the tariff, the code's own page and the legal acts of the measures shown. */
function tradeSources(t: TariffMeta, pages: { code: string; page: string }[], measures: TradeMeasure[], extra: Source[] = []): Source[] {
  const list: Source[] = [{ title: `${t.publisher}: ${t.nomenclature} version ${t.version}`, url: t.source, retrievedAt: t.retrieved_at }];
  for (const p of pages) list.push({ title: `Commodity code ${p.code}`, url: p.page, retrievedAt: t.retrieved_at });
  for (const m of measures) for (const a of m.legal_acts) if (a.url) list.push({ title: `${a.code}: ${a.title}`, url: a.url });
  return uniqueSources([...list, ...extra]);
}

function tradeFooter(t: TariffMeta, sources: Source[], pageUrl: string, warnings: string[], apiDisclaimer?: string): string[] {
  const lines: string[] = [];
  if (warnings.length) lines.push("", "Warnings:", ...warnings.map((w) => `- ${w}`));
  lines.push("", "Official sources:", ...sourceLines(sources));
  lines.push("", `Tariff: ${t.publisher}, ${t.nomenclature} version ${t.version} (as of ${t.as_of}). Licence: ${t.licence}`);
  if (apiDisclaimer) lines.push(apiDisclaimer);
  lines.push(tradeCaveat(t.destination), DISCLAIMER, `${ATTRIBUTION}: ${pageUrl}`);
  return lines;
}

const tradeCredit = (t: TariffMeta, sources: Source[], pageUrl: string, warnings: string[]) => ({
  ...creditFields(sources, pageUrl, warnings),
  licence: t.licence,
  caveat: tradeCaveat(t.destination),
});

const lineNotes = (l: TariffLine): string[] =>
  [...(l.footnotes ?? []).map((f) => f.text), ...(l.notes ?? []).map((n) => (typeof n === "string" ? n : n.text))].filter(Boolean).slice(0, MAX_LIST);

export interface ImportDutyArgs {
  destination?: string;
  importer?: string;
  origin: string;
  hs_code: string;
  customs_value: number;
  quantity?: number;
  unit?: string;
  proof_of_origin?: boolean;
  additional_code?: string | string[];
  documents?: string | string[];
  excise_code?: string;
  vat_code?: string;
  transport?: string;
}

export async function importDuty(client: CalcBlocClient, args: ImportDutyArgs): Promise<ToolResult> {
  return guarded(async () => {
    const destination = destinationOf(args);
    const code = hsCode(args.hs_code, 4);
    if ((args.quantity === undefined) !== (args.unit === undefined || !args.unit.trim())) throw new ToolInputError("quantity and unit go together: give both (e.g. quantity 100, unit \"kg\") or neither.");
    const four = (name: string, v: string | undefined) => {
      if (v === undefined || !v.trim()) return undefined;
      const s = v.trim().toUpperCase();
      if (!/^[A-Z0-9]{4}$/.test(s)) throw new ToolInputError(`${name}: "${v}" is not a 4-character code (e.g. ${name === "vat_code" ? "VATZ" : "X311"}).`);
      return s;
    };
    const optional: Record<string, QueryValue | undefined> = {
      quantity: args.quantity,
      unit: args.unit?.trim() || undefined,
      proof_of_origin: args.proof_of_origin,
      additional_code: codeList("additional_code", args.additional_code, 4),
      documents: codeList("documents", args.documents, 10),
      excise_code: four("excise_code", args.excise_code),
      vat_code: four("vat_code", args.vat_code),
      transport: args.transport,
    };
    const query: Record<string, QueryValue> = {
      destination,
      origin: args.origin.trim(),
      code,
      customs_value: args.customs_value,
      ...Object.fromEntries(Object.entries(optional).filter((e): e is [string, QueryValue] => e[1] !== undefined)),
    };
    const r: ImportDutyResponse = await client.importDuty(query);
    const t = r.tariff;
    const warnings = [...(r.warnings ?? [])];
    const cur = r.totals.currency;
    const pageUrl = r.attribution?.url ?? DEVELOPERS_URL;
    const applied = r.lines.flatMap((l) => (l.measure ? [l.measure] : []));
    const basisSources = Object.values(r.basis ?? {}).map((b) => ({ url: b.source }));
    const sources = capSources(tradeSources(t, [{ code: r.line.code, page: r.line.page }], applied, basisSources), pageUrl, warnings);
    const extras = groupMeasures(r.extra_duties_possible);
    const options = r.preferential_all.map(measureBrief);
    const others = r.other_charges.map(measureBrief);
    const into = r.member_state ? `${r.member_state.name} (EU)` : ({ gb: "the United Kingdom", eu: "the European Union", us: "the United States", in: "India" } as Record<string, string>)[t.destination] ?? t.destination;
    const amt = (v: number | null | undefined) => (v === null || v === undefined ? "not computed" : money(v, cur));
    const lines = [
      `Import duty: ${r.line.code} ${r.line.description}, from ${r.origin.name} into ${into}`,
      `Classification: ${[...r.line.path, r.line.description].join(" > ")}`,
      `Customs value: ${money(Number(r.inputs.customs_value), cur)}${r.inputs.quantity !== null && r.inputs.quantity !== undefined ? `; quantity ${String(r.inputs.quantity)} ${String(r.inputs.unit)}` : ""}; proof of origin: ${r.inputs.proof_of_origin ? "yes" : "no"}`,
      `Tariff: ${t.nomenclature} version ${t.version} (as of ${t.as_of}); MFN duty ${r.mfn.duty_described} (${r.mfn.duty_text})`,
      "",
      `Breakdown (${cur}):`,
      ...r.lines.map((l) => `- ${l.label}: ${amt(l.amount)}${l.base !== null ? ` on ${money(l.base, cur)}` : ""}${l.not_computed ? ` (${l.not_computed})` : ""}`),
      "",
      `Customs duty ${amt(r.totals.customs_duty)}; extra duties ${amt(r.totals.extra_duties)}; excise ${amt(r.totals.excise)}; import VAT ${amt(r.totals.import_vat)}${r.totals.fees !== undefined ? `; fees ${amt(r.totals.fees)}` : ""}`,
      `Duties and taxes: ${amt(r.totals.duties_and_taxes)}; landed cost: ${amt(r.totals.landed_cost)}`,
      r.totals.complete ? "Complete: every duty and tax that applies was computed." : "INCOMPLETE: the totals leave out:",
      ...r.totals.incomplete_reasons.map((x) => `- ${x}`),
    ];
    if (options.length) lines.push("", `Preferences for ${r.origin.name} (with a valid proof of origin):`, ...options.slice(0, MAX_LIST).map((m) => `- ${briefText(m)}`));
    if (extras.length) lines.push("", "Extra duties that may apply to this origin:", ...extras.map((g) => `- ${groupText(g)}`));
    if (others.length) lines.push("", "Other charges (listed, not in the totals):", ...others.map((m) => `- ${m.type}: ${m.duty}${m.legalAct ? `, ${m.legalAct}` : ""}`));
    if (r.notes.length) lines.push("", "Notes:", ...r.notes.map((n) => `- ${n}`));
    const basis = Object.entries(r.basis ?? {});
    if (basis.length) lines.push("", "Basis:", ...basis.map(([k, b]) => `- ${k.replace(/_/g, " ")}: ${b.rule}`));
    lines.push("", `Tariff page: ${r.line.page}`, `Page: ${pageUrl}`);
    lines.push(...tradeFooter(t, sources, pageUrl, warnings, r.disclaimer));
    return ok(lines.join("\n"), {
      destination: t.destination,
      memberState: r.member_state ?? null,
      origin: { iso: r.origin.iso, name: r.origin.name },
      tariff: tariffOut(t),
      commodity: { code: r.line.code, description: r.line.description, path: r.line.path, supplementaryUnit: r.line.supplementary_unit ?? null },
      currency: cur,
      customsValue: Number(r.inputs.customs_value),
      lines: r.lines.map((l) => ({
        kind: l.kind,
        label: l.label,
        measure: l.measure ? measureBrief(l.measure) : null,
        base: l.base ?? null,
        baseDescription: l.base_description,
        amount: l.amount ?? null,
        notComputed: l.not_computed ?? null,
        source: l.source,
      })),
      totals: {
        customsDuty: r.totals.customs_duty ?? null,
        extraDuties: r.totals.extra_duties ?? null,
        excise: r.totals.excise ?? null,
        importVat: r.totals.import_vat ?? null,
        fees: r.totals.fees ?? null,
        dutiesAndTaxes: r.totals.duties_and_taxes ?? null,
        landedCost: r.totals.landed_cost ?? null,
        complete: r.totals.complete,
        incompleteReasons: r.totals.incomplete_reasons,
      },
      mfn: { duty: r.mfn.duty_described, dutyText: r.mfn.duty_text, amount: r.mfn.amount ?? null },
      preferential: r.preferential ? measureBrief(r.preferential) : null,
      preferentialOptions: options,
      extraDutiesPossible: extras,
      otherCharges: others,
      notes: r.notes,
      basis: r.basis ?? {},
      tariffDisclaimer: r.disclaimer,
      inputs: r.inputs,
      ...tradeCredit(t, sources, pageUrl, warnings),
    });
  });
}

export interface TariffArgs {
  destination?: string;
  importer?: string;
  hs_code: string;
  origin?: string;
  limit?: number;
  cursor?: string;
}

export async function tariff(client: CalcBlocClient, args: TariffArgs): Promise<ToolResult> {
  return guarded(async () => {
    const destination = destinationOf(args);
    const code = hsCode(args.hs_code, 2);
    const limit = args.limit ?? MAX_LIST;
    const query: Record<string, QueryValue> = { destination, code, limit, ...(args.origin?.trim() ? { origin: args.origin.trim() } : {}), ...(args.cursor?.trim() ? { cursor: args.cursor.trim() } : {}) };
    const r = await client.tariffs(query);
    const t = r.tariff;
    const warnings: string[] = [];
    const pageUrl = r.attribution?.url ?? DEVELOPERS_URL;
    const withOrigin = !!r.origin;
    const shown = r.lines.map((l) => {
      const prefs = l.preferential.map(measureBrief);
      const byDuty = new Map<string, string[]>();
      if (!withOrigin) for (const p of prefs) byDuty.set(p.duty, [...(byDuty.get(p.duty) ?? []), p.agreement ?? p.area]);
      return {
        code: l.code,
        description: l.description,
        path: l.path,
        supplementaryUnit: l.supplementary_unit ?? null,
        mfn: { duty: l.mfn.duty_described, dutyText: l.mfn.duty_text },
        thirdCountry: l.third_country.slice(0, MAX_LIST).map(measureBrief),
        bestPreferential: l.best_preferential ? measureBrief(l.best_preferential) : null,
        preferential: withOrigin ? prefs.slice(0, 2 * MAX_LIST) : [],
        preferentialByDuty: [...byDuty.entries()].map(([duty, agreements]) => ({ duty, agreements: [...new Set(agreements)] })),
        preferentialCount: prefs.length,
        suspensions: l.suspensions.slice(0, MAX_LIST).map(measureBrief),
        quotas: l.quotas.slice(0, MAX_LIST).map(measureBrief),
        extraDuties: groupMeasures(l.extra_duties),
        surcharges: (l.surcharges ?? []).slice(0, MAX_LIST).map(measureBrief),
        importVat: l.import_vat.slice(0, MAX_LIST).map(measureBrief),
        excise: l.excise.slice(0, MAX_LIST).map(measureBrief),
        otherCharges: (l.other_charges ?? []).slice(0, MAX_LIST).map(measureBrief),
        notes: lineNotes(l),
        source: l.source,
        page: l.page,
      };
    });
    const lineText = (s: (typeof shown)[number]): string[] => {
      const out = [`### ${s.code} ${s.description}`, `(${s.path.join(" > ")}${s.supplementaryUnit ? `; supplementary unit ${s.supplementaryUnit}` : ""})`, `- MFN (third-country) duty: ${s.mfn.duty} (${s.mfn.dutyText})`];
      if (s.thirdCountry.length > 1) out.push(...s.thirdCountry.map((m) => `- ${m.type}: ${briefText(m)}`));
      if (withOrigin) {
        out.push(`- Best preference for ${r.origin!.name}: ${s.bestPreferential ? briefText(s.bestPreferential) : "none without a quota, licence or condition"}`);
        if (s.preferential.length) out.push(`- Preferences for ${r.origin!.name}: ${s.preferential.map(briefText).join("; ")}`);
      } else if (s.preferentialCount) out.push(`- Preferences (${s.preferentialCount}): ${s.preferentialByDuty.map((g) => `${g.duty}: ${g.agreements.slice(0, 2 * MAX_LIST).join(", ")}${g.agreements.length > 2 * MAX_LIST ? ", …" : ""}`).join("; ")}`);
      if (s.suspensions.length) out.push(`- Suspensions: ${s.suspensions.map(briefText).join("; ")}`);
      if (s.quotas.length) out.push(`- Tariff quotas: ${s.quotas.map(briefText).join("; ")}`);
      if (s.extraDuties.length) out.push(...s.extraDuties.map((g) => `- Extra duty: ${groupText(g)}`));
      if (s.surcharges.length) out.push(`- Surcharges: ${s.surcharges.map(briefText).join("; ")}`);
      if (s.importVat.length) out.push(`- Import VAT: ${s.importVat.map((m) => `${m.duty}${m.additionalCode ? ` [${m.additionalCode}]` : ""}`).join("; ")}`);
      if (s.excise.length) out.push(`- Excise: ${s.excise.map((m) => `${m.duty}${m.additionalCode ? ` [${m.additionalCode}]` : ""}`).join("; ")}`);
      if (s.otherCharges.length) out.push(`- Other charges (not in duty totals): ${s.otherCharges.map((m) => `${m.type}: ${m.duty}`).join("; ")}`);
      for (const n of s.notes) out.push(`- Note: ${n}`);
      out.push(`- Tariff page: ${s.page}`);
      return out;
    };
    const lines = [
      `Tariff: ${t.nomenclature} version ${t.version} (as of ${t.as_of}), code ${code}${r.origin ? `, origin ${r.origin.name}` : ""}: lines ${r.count} of ${r.total}`,
    ];
    let cut = shown.length;
    for (let i = 0; i < shown.length; i++) {
      const block = ["", ...lineText(shown[i]!)];
      if (i > 0 && lines.join("\n").length + block.join("\n").length > MAX_TARIFF_TEXT) {
        cut = i;
        break;
      }
      lines.push(...block);
    }
    if (cut < shown.length) warnings.push(`The text shows ${cut} of the ${shown.length} lines of this page (all are in the structured result); use a longer code or a smaller limit.`);
    if (!withOrigin && shown.some((s) => s.preferentialCount)) warnings.push("Pass origin for the preferences, extra duties and best rate that apply to one country of origin.");
    if (r.next_cursor) lines.push("", `More lines: call get_tariff again with cursor "${r.next_cursor}" (${r.total - r.count} after this page, if pages are full).`);
    const sources = capSources(tradeSources(t, r.lines.slice(0, MAX_LIST), []), pageUrl, warnings);
    lines.push(...tradeFooter(t, sources, pageUrl, warnings));
    return ok(lines.join("\n"), {
      tariff: tariffOut(t),
      origin: r.origin ? { iso: r.origin.iso, name: r.origin.name } : null,
      code,
      total: r.total,
      count: r.count,
      nextCursor: r.next_cursor ?? null,
      lines: shown,
      ...tradeCredit(t, sources, pageUrl, warnings),
    });
  });
}

export interface AgreementsArgs {
  destination?: string;
  importer?: string;
  partner?: string;
  agreement?: string;
}

export async function tradeAgreements(client: CalcBlocClient, args: AgreementsArgs): Promise<ToolResult> {
  return guarded(async () => {
    const country = destinationOf(args);
    const r = await client.tradeAgreements({ country, ...(args.partner?.trim() ? { partner: args.partner.trim() } : {}) });
    const t = r.tariff;
    const warnings: string[] = [];
    const pageUrl = r.attribution?.url ?? DEVELOPERS_URL;
    let list: TradeAgreement[] = r.agreements;
    const wanted = args.agreement?.trim().toLowerCase();
    if (wanted) {
      list = list.filter((a) => a.id.toLowerCase() === wanted || a.title.toLowerCase().includes(wanted));
      if (!list.length) throw new ToolInputError(`No agreement "${args.agreement}" in the ${t.destination} tariff${r.partner ? ` for ${r.partner.name}` : ""}. Agreements: ${r.agreements.map((a) => a.id).join(", ")}.`);
    }
    const detailed = !!(wanted || r.partner);
    const shown = list.map((a) => ({
      id: a.id,
      title: a.title,
      type: a.type,
      parties: a.parties,
      signed: a.signed ?? null,
      inForce: a.in_force ?? null,
      origins: a.direction.origins.slice(0, 4 * MAX_LIST),
      originCount: a.direction.origins.length,
      ...(detailed ? { rulesOfOrigin: a.rules_of_origin.summary, links: a.links ?? [] } : {}),
    }));
    const lines = [`Trade agreements and preference schemes in the ${t.nomenclature} tariff (imports into ${t.destination}, version ${t.version})${r.partner ? ` covering ${r.partner.name}` : ""}: ${shown.length}`, ""];
    for (const a of shown) {
      lines.push(`- ${a.id}: ${a.title} [${a.type}]${a.signed ? `, signed ${a.signed}` : ""}${a.inForce ? `, in force ${a.inForce}` : ""}; origins: ${a.originCount ? `${a.origins.join(", ")}${a.originCount > a.origins.length ? `, … (${a.originCount})` : ""}` : "as the program defines them"}`);
      if (a.rulesOfOrigin) lines.push(`  Rules of origin: ${a.rulesOfOrigin}`);
      for (const l of a.links ?? []) lines.push(`  ${l.text}: ${l.url}`);
    }
    lines.push("", "Agreements are directional: these are the preferences for imports into this tariff's territory. get_tariff or calculate_import_duty with origin shows the rate for a code.");
    if (!detailed) lines.push("Call again with partner (an origin country) or agreement (an id) for the rules of origin and official links.");
    const agreementSources = (detailed ? list : []).flatMap((a) => [a.rules_of_origin.source, ...a.sources]).flatMap((s) => (s.url ? [{ url: s.url, ...(s.title ? { title: s.title } : {}), ...(s.retrieved_at ? { retrievedAt: s.retrieved_at } : {}) }] : []));
    const sources = capSources(tradeSources(t, [], [], agreementSources), pageUrl, warnings);
    lines.push(...tradeFooter(t, sources, pageUrl, warnings));
    return ok(lines.join("\n"), {
      tariff: tariffOut(t),
      partner: r.partner ? { iso: r.partner.iso, name: r.partner.name } : null,
      count: shown.length,
      agreements: shown,
      ...tradeCredit(t, sources, pageUrl, warnings),
    });
  });
}

/* ----------------------------------------------------------- API 1.9: tax calendar ----------------------------------------------------------- */

const calSource = (s: CalendarSource) => ({ title: s.title, url: s.url, retrievedAt: s.retrieved_at });
const regionOut = (r: { code: string; name: string } | null | undefined) => (r ? { code: r.code, name: r.name } : null);
const MAX_CHANGES = 40;

export async function taxCalendar(client: CalcBlocClient, args: { country?: string; region?: string }): Promise<ToolResult> {
  return guarded(async () => {
    const countries = await onlineCountries(client);
    const warnings: string[] = [];
    if (!args.country?.trim()) {
      if (args.region?.trim()) throw new ToolInputError("region needs country (e.g. country us, region ca).");
      const withCal = countries.filter((c) => c.tax_calendar);
      if (!withCal.length) throw new ToolInputError("The tax calendar is not offered by the CalcBloc API in use (it needs API 1.9 or later).");
      const summary = withCal.map((c) => {
        const k = c.tax_calendar!;
        return {
          country: c.code,
          shortCode: shortCodeOf(c),
          name: c.name,
          taxYear: k.tax_year.label,
          start: k.tax_year.start,
          end: k.tax_year.end,
          type: k.tax_year.type,
          daysRemaining: k.days_remaining,
          nextTaxYearStart: k.next_tax_year?.start ?? null,
          upcomingChanges: k.upcoming_changes,
          nextChange: k.next_change ? { effectiveFrom: k.next_change.effective_from, title: k.next_change.title, status: k.next_change.status } : null,
          nextBudget: k.next_budget.status === "scheduled" && k.next_budget.date ? `${k.next_budget.event ?? "Budget"} on ${k.next_budget.date}` : k.next_budget.status,
        };
      });
      const lines = [
        `Tax calendars for ${summary.length} countries${client.countriesAsOf ? `, as of ${client.countriesAsOf}` : ""}: tax year in force, days remaining, upcoming enacted or announced changes, next budget.`,
        "",
        ...summary.map(
          (s) =>
            `- ${s.shortCode}: ${s.name}, tax year ${s.taxYear} (${s.start} to ${s.end}, ${s.type}), ${s.daysRemaining} days left; next year from ${s.nextTaxYearStart ?? "n/a"}; ${s.upcomingChanges} upcoming change${s.upcomingChanges === 1 ? "" : "s"}${s.nextChange ? `, next ${s.nextChange.effectiveFrom}: ${s.nextChange.title} [${s.nextChange.status}]` : ""}; next budget: ${s.nextBudget.replace(/_/g, " ")}`,
        ),
        "",
        "Call get_tax_calendar with a country for every change with its official source.",
        "",
        `${ATTRIBUTION}: ${DEVELOPERS_URL}`,
      ];
      return ok(lines.join("\n"), { asOf: client.countriesAsOf ?? null, calendar: null, countries: summary, ...creditFields([], DEVELOPERS_URL, warnings) });
    }
    const country = resolveCountry(countries, args.country);
    const { region, warning } = resolveTableRegion(country, args.region);
    if (warning) warnings.push(warning);
    const r = await client.taxCalendar({ country: country.code, ...(region ? { region } : {}) });
    const k: TaxCalendar = r.calendar;
    const changes = k.upcoming_changes.slice(0, MAX_CHANGES);
    if (k.upcoming_changes.length > changes.length) warnings.push(`${k.upcoming_changes.length - changes.length} later changes are listed on ${k.page_url}.`);
    const pageUrl = k.page_url;
    const sources = capSources(
      uniqueSources([...changes.map((c) => calSource(c.source)), ...(k.other_periods ?? []).map((p) => calSource(p.source)), ...(k.last_budget ? [calSource(k.last_budget.source)] : []), ...(k.next_budget.source ? [calSource(k.next_budget.source)] : [])]),
      pageUrl,
      warnings,
    );
    const place = k.region ? `${k.country_name} (${k.region.name})` : k.country_name;
    const lines = [
      `Tax calendar: ${place}, as of ${k.as_of}`,
      `Tax year in force: ${k.tax_year.display_label} (${k.tax_year.start} to ${k.tax_year.end}, ${k.tax_year.type} year), ${k.tax_year.days_remaining} days remaining${k.tax_year.data_year && k.tax_year.data_year !== k.tax_year.label ? `; the tax tables still hold ${k.tax_year.data_year}` : ""}`,
      `Next tax year: ${k.next_tax_year ? `${k.next_tax_year.display_label} from ${k.next_tax_year.start}` : "n/a"}`,
    ];
    for (const p of k.other_periods ?? []) lines.push(`Other period: ${p.tax}, ${p.label} (${p.start} to ${p.end})`);
    lines.push(`Next budget: ${k.next_budget.status === "scheduled" ? `${k.next_budget.event ?? "Budget"} on ${k.next_budget.date}` : "not announced"}${k.last_budget ? `; last: ${k.last_budget.event} (${k.last_budget.date})` : ""}`);
    if (k.next_year_note) lines.push(`Next year check (${k.next_year_note.checked_at}): ${k.next_year_note.text}`);
    lines.push("", `Upcoming changes, ${k.window.from} to ${k.window.to} (${k.upcoming_changes.length}):`);
    if (!changes.length) lines.push("- none enacted or announced in this window");
    for (const c of changes)
      lines.push(
        `- ${c.effective_from}${c.date_precision !== "day" ? ` (${c.date_precision})` : ""}${c.effective_to ? ` to ${c.effective_to}` : ""} [${c.status}] ${c.tax}${c.region ? ` (${c.region.name})` : ""}: ${c.title}${c.detail ? `. ${c.detail}` : ""}. Source: ${c.source.url}`,
      );
    lines.push("", "Nothing is estimated: changes are listed only when enacted or officially announced; announced changes can still change before they become law.", `Tax tables: ${pageUrl}`);
    lines.push(...creditFooter(sources, pageUrl, warnings));
    return ok(lines.join("\n"), {
      asOf: k.as_of,
      calendar: {
        country: k.country,
        countryName: k.country_name,
        region: regionOut(k.region),
        taxYear: { label: k.tax_year.label, displayLabel: k.tax_year.display_label, start: k.tax_year.start, end: k.tax_year.end, type: k.tax_year.type, daysRemaining: k.tax_year.days_remaining, dataYear: k.tax_year.data_year ?? null },
        nextTaxYear: k.next_tax_year ? { label: k.next_tax_year.label, displayLabel: k.next_tax_year.display_label, start: k.next_tax_year.start, end: k.next_tax_year.end } : null,
        otherPeriods: (k.other_periods ?? []).map((p) => ({ tax: p.tax, label: p.label, start: p.start, end: p.end, source: calSource(p.source) })),
        upcomingChanges: changes.map((c) => ({
          id: c.id,
          effectiveFrom: c.effective_from,
          datePrecision: c.date_precision,
          effectiveTo: c.effective_to ?? null,
          title: c.title,
          detail: c.detail ?? null,
          tax: c.tax,
          region: regionOut(c.region),
          status: c.status,
          source: calSource(c.source),
          quote: c.quote ?? null,
        })),
        window: k.window,
        nextBudget: { status: k.next_budget.status, event: k.next_budget.event ?? null, date: k.next_budget.date ?? null },
        lastBudget: k.last_budget ? { event: k.last_budget.event, date: k.last_budget.date } : null,
        nextYearNote: k.next_year_note?.text ?? null,
        pageUrl,
      },
      countries: null,
      ...creditFields(sources, pageUrl, warnings),
    });
  });
}

/* ----------------------------------------------------------- facts (/facts, API 1.8+) ----------------------------------------------------------- */

export interface FactsArgs {
  country?: string;
  tax_type?: string;
  jurisdiction?: string;
  level?: string;
  year?: string;
  limit?: number;
  cursor?: string;
}

function factValue(f: TaxFact): string {
  if (f.measure === "bands" && f.bands?.length) return f.bands.map((b) => `${b.label ? `${b.label} ` : ""}${b.from.toLocaleString("en-US")} ${b.to === null ? "and above" : `to ${b.to.toLocaleString("en-US")}`} at ${pct(b.rate, 3)}`).join("; ");
  if (typeof f.value === "number") {
    if (f.unit === "rate") return pct(f.value, 3);
    if (f.unit === "money" && f.currency) return money(f.value, f.currency);
    return f.value.toLocaleString("en-US");
  }
  if (typeof f.value === "string") return f.value;
  return f.measure === "none" ? "none" : "";
}

export async function searchFacts(client: CalcBlocClient, args: FactsArgs): Promise<ToolResult> {
  return guarded(async () => {
    const query: Record<string, QueryValue> = { limit: args.limit ?? 25 };
    if (args.country?.trim()) query.country = resolveCountry(await onlineCountries(client), args.country).code;
    if (args.tax_type?.trim()) query.tax_type = args.tax_type.trim().toLowerCase();
    if (args.jurisdiction?.trim()) query.jurisdiction = args.jurisdiction.trim().toLowerCase();
    if (args.level) query.level = args.level;
    if (args.year?.trim()) query.year = normalizeYear(args.year);
    if (args.cursor?.trim()) query.cursor = args.cursor.trim();
    const r = await client.facts(query);
    const warnings: string[] = [];
    const pageUrl = r.attribution?.url ?? DEVELOPERS_URL;
    const facts = r.facts.map((f) => ({
      id: f.id,
      country: f.country_code ?? f.country,
      jurisdiction: f.jurisdiction,
      level: f.level,
      taxType: f.tax_type,
      label: f.label ?? f.section ?? f.id,
      section: f.section ?? null,
      measure: f.measure,
      value: f.value ?? null,
      bands: f.bands ? f.bands.map((b) => ({ ...(b.label ? { label: b.label } : {}), from: b.from, to: b.to ?? null, rate: b.rate })) : null,
      unit: f.unit ?? null,
      currency: f.currency ?? null,
      basis: f.basis || null,
      note: f.note || null,
      appliesWhen: f.applies_when ?? null,
      taxYear: f.tax_year,
      validFrom: f.valid_from,
      validTo: f.valid_to ?? null,
      status: f.status,
      source: { url: f.source.url, ...(f.source.title ? { title: f.source.title } : {}), ...(f.source.retrieved_at ? { retrievedAt: f.source.retrieved_at } : {}) },
    }));
    const filters = Object.entries(r.filters ?? {}).map(([k, v]) => `${k}=${v}`).join(", ") || "none";
    const lines = [`Tax facts (filters: ${filters}): ${r.count} of ${r.total}`, ""];
    for (let i = 0; i < facts.length; i++) {
      const f = facts[i]!;
      const v = factValue(r.facts[i]!);
      lines.push(
        `- [${f.taxType}] ${f.label}${v ? `: ${v}` : ""} (${f.jurisdiction}, ${f.level}, tax year ${f.taxYear}, ${f.validFrom} to ${f.validTo ?? "further notice"}${f.status !== "verified" ? `, ${f.status}` : ""})${f.basis ? `. Basis: ${f.basis}` : ""}${f.appliesWhen ? `. Applies when: ${f.appliesWhen}` : ""}${f.note ? `. ${f.note}` : ""} Source: ${f.source.url}`,
      );
    }
    if (!facts.length) lines.push("- no facts match these filters (tax_type takes a code or a dotted prefix such as income.pit or consumption.)");
    if (r.next_cursor) lines.push("", `More facts: call search_tax_facts again with the same filters and cursor "${r.next_cursor}".`);
    const sources = capSources(uniqueSources(facts.map((f) => f.source)), pageUrl, warnings);
    lines.push("", `Page: ${pageUrl}`, ...creditFooter(sources, pageUrl, warnings));
    return ok(lines.join("\n"), {
      filters: r.filters ?? {},
      total: r.total,
      count: r.count,
      nextCursor: r.next_cursor ?? null,
      facts,
      ...creditFields(sources, pageUrl, warnings),
    });
  });
}

/* ----------------------------------------------------------- API 1.10: double taxation treaties ----------------------------------------------------------- */

export interface TreatiesArgs {
  country: string;
  partner?: string;
}

const TREATY_INCOME: Record<string, string> = {
  dividend: "Dividends",
  dividend_substantial: "Dividends (qualifying shareholding)",
  interest: "Interest",
  royalty: "Royalties",
  fts: "Fees for technical services",
};

const RELIEF_METHOD: Record<string, string> = { credit: "credit", exemption: "exemption", exemption_with_progression: "exemption with progression" };

export const TREATY_CAVEAT =
  "The rates are the most the country where the income arises (the source country) may tax it under the treaty; nothing is computed. A lower domestic rate applies where it is lower, and beneficial ownership, the MLI principal purpose test, a tax residency certificate and other anti-abuse and documentation rules still apply.";

export async function taxTreaties(client: CalcBlocClient, args: TreatiesArgs): Promise<ToolResult> {
  return guarded(async () => {
    const countries = await onlineCountries(client);
    const country = resolveCountry(countries, args.country);
    const partner = args.partner?.trim() ? resolvePartner(countries, args.partner) : undefined;
    if (partner && partner.code === country.code) throw new ToolInputError("partner must be a different country from country: a treaty is between two countries.");
    const nameOf = (iso: string) => countryByIso(countries, iso)?.name ?? iso.toUpperCase();
    let r: TaxTreatiesResponse;
    try {
      r = await client.taxTreaties({ country: isoCodeOf(country), ...(partner ? { partner: isoCodeOf(partner) } : {}) });
    } catch (e) {
      if (e instanceof CalcBlocApiError && e.status === 404 && e.code === "not_found")
        throw new ToolInputError("Tax treaties are not offered by the CalcBloc API in use (they need API 1.10 or later).");
      if (e instanceof CalcBlocApiError && e.code === "unsupported_country") {
        // The API names the countries with stored treaties ("… Countries: in."); shown with their names.
        const listed = /Countries:\s*([a-z]{2}(?:\s*,\s*[a-z]{2})*)/i.exec(e.message)?.[1]?.split(/\s*,\s*/) ?? [];
        const which = listed.length ? ` Treaties are stored for: ${listed.map((iso) => `${iso.toLowerCase()} (${nameOf(iso)})`).join(", ")}.` : ` ${e.message}`;
        throw new ToolInputError(`No double taxation treaties are stored for ${country.name} yet.${which} Its domestic withholding tax rates, where CalcBloc has them, are in its tax tables (get_tax_tables).`);
      }
      throw e;
    }
    const warnings: string[] = [];
    const pageUrl = r.attribution?.url ?? DEVELOPERS_URL;
    const treaties = r.treaties.map((t: Treaty) => ({
      countries: t.countries,
      partner: t.partner,
      partnerName: t.partner_name ?? nameOf(t.partner),
      title: t.title,
      signed: t.signed ?? null,
      inForce: t.in_force ?? null,
      mli: t.mli ?? null,
      reliefMethod: t.relief_method,
      withholding: t.withholding.map((w) => ({
        kind: w.kind,
        income: TREATY_INCOME[w.kind] ?? w.kind,
        rate: w.rate,
        condition: w.condition ?? null,
        article: w.article ?? null,
        quote: w.quote ?? null,
      })),
      source: {
        ...(t.source.url ? { url: t.source.url } : {}),
        ...(t.source.title ? { title: t.source.title } : {}),
        ...(t.source.publisher ? { publisher: t.source.publisher } : {}),
        ...(t.source.instrument ? { instrument: t.source.instrument } : {}),
        ...(t.source.retrieved_at ? { retrievedAt: t.source.retrieved_at } : {}),
      },
    }));
    const sources = capSources(
      uniqueSources(treaties.flatMap((t) => (t.source.url ? [{ url: t.source.url, title: t.source.publisher ? `${t.source.publisher}: ${t.title}` : t.title, ...(t.source.retrievedAt ? { retrievedAt: t.source.retrievedAt } : {}) }] : []))),
      pageUrl,
      warnings,
    );
    const partnerName = partner ? (treaties[0]?.partnerName ?? partner.name) : null;
    // The article wording is shown for one treaty; for a list it stays in the structured result.
    const detailed = !!partner || treaties.length === 1;
    const lines = [partner ? `Double taxation treaty: ${country.name} and ${partnerName}` : `Double taxation treaties of ${country.name}: ${r.count} stored`];
    if (!treaties.length)
      lines.push("", `No treaty between ${country.name} and ${partnerName} is stored in CalcBloc. Call get_tax_treaties with country "${shortCodeOf(country)}" alone for the treaties that are.`);
    for (const t of treaties) {
      const mli = t.mli === true ? "modifies this treaty" : t.mli === false ? "does not modify this treaty" : "not stated in the source";
      lines.push(
        "",
        `### ${country.name} and ${t.partnerName}`,
        t.title,
        `Signed: ${t.signed ?? "not stated in the source"}; in force: ${t.inForce ?? "not stated in the source"}; MLI: ${mli}`,
        `Relief from double taxation: ${Object.entries(t.reliefMethod)
          .sort(([a], [b]) => Number(b === r.country) - Number(a === r.country))
          .map(([iso, m]) => `${nameOf(iso)} ${RELIEF_METHOD[m] ?? m}`)
          .join("; ")}`,
        "Maximum withholding tax in the source country:",
      );
      for (const w of t.withholding) {
        lines.push(`- ${w.income}: ${pct(w.rate)}${w.article ? ` (${w.article})` : ""}${w.condition ? `: ${w.condition}` : ""}`);
        if (detailed && w.quote) lines.push(`  Wording: "${w.quote}"`);
      }
      lines.push(`Official copy: ${t.source.publisher ? `${t.source.publisher}, ` : ""}${t.source.url ?? "see the CalcBloc page"}${t.source.retrievedAt ? ` (retrieved ${t.source.retrievedAt})` : ""}`);
    }
    if (treaties.length) lines.push("", TREATY_CAVEAT);
    if (!detailed && treaties.length) lines.push("Call get_tax_treaties with partner for one treaty with the wording of each article.");
    lines.push("", `Page: ${pageUrl}`, ...creditFooter(sources, pageUrl, warnings));
    return ok(lines.join("\n"), {
      country: r.country,
      countryName: country.name,
      partner: r.partner ?? null,
      partnerName,
      count: r.count,
      treaties,
      ...creditFields(sources, pageUrl, warnings),
    });
  });
}

/* --------------------------------------------------- API 1.14: IRS interest rates and the estimated tax penalty --------------------------------------------------- */

const IrsQuarterSchema = z.object({
  quarter: z.string().describe('Calendar quarter, e.g. "2027-Q1".'),
  effectiveFrom: z.string(),
  effectiveTo: z.string(),
  underpayment: z.number().describe("Underpayment rate (individuals and corporations; also the estimated tax penalty rate), as a decimal (0.08 = 8%)."),
  largeCorporateUnderpayment: z.number(),
  overpaymentNonCorporate: z.number(),
  overpaymentCorporate: z.number(),
  overpaymentCorporateOver10000: z.number().describe("Rate on the part of a corporate overpayment over $10,000."),
  revenueRuling: z.string(),
  internalRevenueBulletin: z.string(),
  irbDate: z.string(),
  sourceUrl: z.string(),
  retrievedAt: z.string(),
});

const IrsRatesOutput = z.object({
  quarters: z.array(IrsQuarterSchema),
  latestQuarter: z.string().describe("The latest quarter the IRS has published; later quarters are not projected."),
  rateOnDate: IrsQuarterSchema.nullable().describe("With date: the quarter in force on that date (null when it is not published yet)."),
  rules: z.array(z.object({ title: z.string(), url: z.string(), quote: z.string().nullable() })),
  lastVerified: z.string(),
  ...CREDIT,
});

const PenaltyPeriodSchema = z.object({ from: z.string(), to: z.string(), days: z.number(), amount: z.number(), rate: z.number(), daysInYear: z.number(), penalty: z.number() });

const PenaltyOutput = z.object({
  taxYear: z.number(),
  method: z.string(),
  instructionsFinal: z.boolean().describe("false while the IRS has not published the final Form 2210 instructions for the year."),
  totalPenalty: z.number().describe("USD."),
  outcome: z.string().describe("small-balance, no-prior-year-liability, withholding-covers, paid-on-time or penalty."),
  outcomeText: z.string(),
  safeHarbor: z.boolean().describe("True when no penalty is due because a safe harbor or exception applies."),
  requiredAnnualPayment: z.object({
    tax: z.number(),
    ninetyPercent: z.number(),
    withholding: z.number(),
    taxMinusWithholding: z.number(),
    priorYear: z.number().nullable(),
    required: z.number().describe("Form 2210 line 9."),
    installment: z.number(),
    priorYearShare: z.number().describe("1 or 1.1 (the 110% rule)."),
    higherIncome: z.boolean(),
    basis: z.string(),
  }),
  installments: z.array(
    z.object({
      number: z.number(),
      dueDate: z.string(),
      payableBy: z.string().describe("The due date moved to the next business day when it falls on a weekend or legal holiday."),
      required: z.number(),
      paidOnTime: z.number(),
      underpayment: z.number(),
      daysLate: z.number(),
      latePayments: z.array(z.object({ date: z.string(), amount: z.number(), daysLate: z.number() })),
      unpaidAtEnd: z.number(),
      penalty: z.number(),
      january31Rule: z.boolean(),
      periods: z.array(PenaltyPeriodSchema),
    }),
  ),
  ratePeriods: z.array(z.object({ from: z.string(), to: z.string(), rate: z.number(), daysInYear: z.number(), quarter: z.string(), revenueRuling: z.string(), sourceUrl: z.string() })),
  penaltyEndsOn: z.string(),
  notes: z.array(z.string()),
  ratesUrl: z.string(),
  ...CREDIT,
});

function irsQuarter(q: IrsQuarter) {
  return {
    quarter: q.quarter,
    effectiveFrom: q.effective_from,
    effectiveTo: q.effective_to,
    underpayment: q.underpayment,
    largeCorporateUnderpayment: q.large_corporate_underpayment,
    overpaymentNonCorporate: q.overpayment_non_corporate,
    overpaymentCorporate: q.overpayment_corporate,
    overpaymentCorporateOver10000: q.overpayment_corporate_over_10000,
    revenueRuling: q.revenue_ruling,
    internalRevenueBulletin: q.internal_revenue_bulletin,
    irbDate: q.irb_date,
    sourceUrl: q.source_url,
    retrievedAt: q.retrieved_at,
  };
}

/** A 404 from an API older than 1.14 becomes a plain answer. */
function needsApi114(e: unknown, what: string): never {
  if (e instanceof CalcBlocApiError && e.status === 404 && e.code === "not_found") throw new ToolInputError(`${what} is not offered by the CalcBloc API in use (it needs API 1.14 or later).`);
  throw e;
}

export interface IrsRatesArgs {
  year?: number;
  date?: string;
}

export async function irsInterestRates(client: CalcBlocClient, args: IrsRatesArgs): Promise<ToolResult> {
  return guarded(async () => {
    if (args.year !== undefined && args.date) throw new ToolInputError("Give year or date, not both.");
    const params: Record<string, QueryValue> = args.date ? { from: args.date, to: args.date } : args.year !== undefined ? { year: args.year } : {};
    let r: IrsInterestRatesResponse;
    try {
      r = await client.irsInterestRates(params);
    } catch (e) {
      needsApi114(e, "The IRS interest rate table");
    }
    const warnings: string[] = [];
    const quarters = r.quarters.map(irsQuarter);
    const rateOnDate = args.date ? (quarters[0] ?? null) : null;
    const pageUrl = r.attribution?.url ?? r.page_url;
    if (args.date && !rateOnDate) warnings.push(`The IRS has not published the rate for ${args.date} yet (latest quarter: ${r.latest_quarter}). Nothing is projected.`);
    if (args.year !== undefined && !quarters.length) warnings.push(`No quarters stored for ${args.year}${r.years_available?.length ? `; years available: ${r.years_available.join(", ")}` : ""}.`);
    const rules = [r.rules?.penalty_rate, r.rules?.no_compounding].filter((x): x is NonNullable<typeof x> => !!x);
    const sources = capSources(
      uniqueSources([{ url: r.source.url, title: r.source.title, ...(r.source.retrieved_at ? { retrievedAt: r.source.retrieved_at } : {}) }, ...quarters.map((q) => ({ url: q.sourceUrl, title: `${q.revenueRuling} (IRB ${q.internalRevenueBulletin})`, retrievedAt: q.retrievedAt }))]),
      pageUrl,
      warnings,
    );
    const lines = [
      args.date ? `IRS interest rates in force on ${args.date}` : `IRS quarterly interest rates${args.year !== undefined ? ` for ${args.year}` : ""} (IRC 6621)`,
      `Latest published quarter: ${r.latest_quarter}. Rates are set every quarter; the underpayment rate is also the estimated tax penalty rate.`,
      "",
      "Quarter | Underpayment | Large corporate | Overpayment (non-corporate) | Overpayment (corporate) | Corporate over $10,000 | Revenue Ruling",
      ...[...quarters].reverse().map((q) => `${q.quarter} (${q.effectiveFrom} to ${q.effectiveTo}) | ${pct(q.underpayment)} | ${pct(q.largeCorporateUnderpayment)} | ${pct(q.overpaymentNonCorporate)} | ${pct(q.overpaymentCorporate)} | ${pct(q.overpaymentCorporateOver10000, 3)} | ${q.revenueRuling}`),
    ];
    if (r.notes) lines.push("", r.notes);
    lines.push("", `Last verified: ${r.last_verified}`, `Page: ${r.page_url}`, ...creditFooter(sources, pageUrl, warnings));
    return ok(lines.join("\n"), {
      quarters,
      latestQuarter: r.latest_quarter,
      rateOnDate,
      rules: rules.map((x) => ({ title: x.title, url: x.url, quote: x.quote ?? null })),
      lastVerified: r.last_verified,
      ...creditFields(sources, pageUrl, warnings),
    });
  });
}

export interface PenaltyArgs {
  tax_year?: number;
  filing_status?: string;
  tax: number;
  withholding?: number;
  prior_year_tax: number;
  prior_year_agi: number;
  payments?: { date: string; amount: number; type?: "estimated" | "withholding" }[];
  withholding_dates?: "even" | "actual";
  filed_by_jan31?: boolean;
  prior_year_full_year?: boolean;
  prior_year_resident?: boolean;
}

export const PENALTY_MAX_PAYMENTS = 8;

export async function estimatedTaxPenalty(client: CalcBlocClient, args: PenaltyArgs): Promise<ToolResult> {
  return guarded(async () => {
    const payments = args.payments ?? [];
    if (payments.length > PENALTY_MAX_PAYMENTS) throw new ToolInputError(`At most ${PENALTY_MAX_PAYMENTS} payments; add up payments made on the same day.`);
    const params: Record<string, QueryValue> = {
      tax: args.tax,
      prior_year_tax: args.prior_year_tax,
      prior_year_agi: args.prior_year_agi,
      ...(args.tax_year !== undefined ? { year: args.tax_year } : {}),
      ...(args.filing_status ? { filing_status: args.filing_status } : {}),
      ...(args.withholding !== undefined ? { withholding: args.withholding } : {}),
      ...(args.withholding_dates ? { withholding_dates: args.withholding_dates } : {}),
      ...(args.filed_by_jan31 !== undefined ? { filed_by_jan31: args.filed_by_jan31 } : {}),
      ...(args.prior_year_full_year !== undefined ? { prior_year_full_year: args.prior_year_full_year } : {}),
      ...(args.prior_year_resident !== undefined ? { prior_year_resident: args.prior_year_resident } : {}),
    };
    payments.forEach((p, i) => {
      params[`payment_${i + 1}_date`] = p.date;
      params[`payment_${i + 1}_amount`] = p.amount;
      if (p.type) params[`payment_${i + 1}_type`] = p.type;
    });
    let r: EstimatedTaxPenaltyResponse;
    try {
      r = await client.estimatedTaxPenalty(params);
    } catch (e) {
      needsApi114(e, "The estimated tax penalty calculation");
    }
    const warnings: string[] = [];
    const pageUrl = r.attribution?.url ?? r.page_url;
    const sources = capSources(
      uniqueSources([...r.sources.map((s) => ({ url: s.url, title: s.title, ...(s.retrieved_at ? { retrievedAt: s.retrieved_at } : {}) })), ...r.rate_periods.map((p) => ({ url: p.source_url, title: p.revenue_ruling }))]),
      pageUrl,
      warnings,
    );
    const a = r.required_annual_payment;
    const usd = (n: number) => money(n, "USD");
    const basis = a.basis === "prior-year" ? `${pct(a.prior_year_share, 0)} of last year's tax${a.higher_income ? " (the 110% rule: last year's AGI was over the threshold)" : ""}` : "90% of this year's tax";
    const lines = [
      `Estimated tax penalty, tax year ${r.tax_year} (${r.method}): ${usd(r.total_penalty)}`,
      r.outcome_text,
      `Required annual payment (Form 2210 line 9): ${usd(a.line9_required_annual_payment)}, the smaller of 90% of this year's tax (${usd(a.line5_90_percent)}) and ${a.line8_prior_year === null ? "last year's tax (not used: no 12-month return last year)" : `${pct(a.prior_year_share, 0)} of last year's tax (${usd(a.line8_prior_year)})`}; based on ${basis}. Each installment: ${usd(a.required_installment)}.`,
      "",
      "Installments:",
    ];
    for (const i of r.installments) {
      const moved = i.payable_by !== i.due_date ? ` (payable by ${i.payable_by})` : "";
      lines.push(
        `${i.number}. Due ${i.due_date}${moved}: required ${usd(i.required)}, paid on time ${usd(i.paid_on_time)}${i.underpayment > 0 ? `, underpaid ${usd(i.underpayment)}, ${i.days_late} days late` : ""}, penalty ${usd(i.penalty)}${i.january_31_rule ? " (none: return filed and tax paid by January 31)" : ""}${i.unpaid_at_end > 0 ? `; ${usd(i.unpaid_at_end)} unpaid at ${r.penalty_ends_on}` : ""}`,
      );
      for (const p of i.periods) lines.push(`   - ${p.from} to ${p.to}: ${usd(p.amount)} × ${p.days} days ÷ ${p.days_in_year} × ${pct(p.rate)} = ${usd(p.penalty)}`);
    }
    lines.push("", "IRS underpayment rates used:", ...r.rate_periods.map((p) => `- ${p.from} to ${p.to}: ${pct(p.rate)} (${p.revenue_ruling})`));
    lines.push("", ...r.notes.map((n) => `Note: ${n}`), "", `Calculator: ${r.page_url}`, `IRS interest rates: ${r.rates_url}`, ...creditFooter(sources, pageUrl, warnings));
    return ok(lines.join("\n"), {
      taxYear: r.tax_year,
      method: r.method,
      instructionsFinal: r.instructions_final,
      totalPenalty: r.total_penalty,
      outcome: r.outcome,
      outcomeText: r.outcome_text,
      safeHarbor: r.safe_harbor,
      requiredAnnualPayment: {
        tax: a.line4_tax,
        ninetyPercent: a.line5_90_percent,
        withholding: a.line6_withholding,
        taxMinusWithholding: a.line7_tax_minus_withholding,
        priorYear: a.line8_prior_year,
        required: a.line9_required_annual_payment,
        installment: a.required_installment,
        priorYearShare: a.prior_year_share,
        higherIncome: a.higher_income,
        basis: a.basis,
      },
      installments: r.installments.map((i) => ({
        number: i.number,
        dueDate: i.due_date,
        payableBy: i.payable_by,
        required: i.required,
        paidOnTime: i.paid_on_time,
        underpayment: i.underpayment,
        daysLate: i.days_late,
        latePayments: i.late_payments.map((l) => ({ date: l.date, amount: l.amount, daysLate: l.days_late })),
        unpaidAtEnd: i.unpaid_at_end,
        penalty: i.penalty,
        january31Rule: i.january_31_rule,
        periods: i.periods.map((p) => ({ from: p.from, to: p.to, days: p.days, amount: p.amount, rate: p.rate, daysInYear: p.days_in_year, penalty: p.penalty })),
      })),
      ratePeriods: r.rate_periods.map((p) => ({ from: p.from, to: p.to, rate: p.rate, daysInYear: p.days_in_year, quarter: p.quarter, revenueRuling: p.revenue_ruling, sourceUrl: p.source_url })),
      penaltyEndsOn: r.penalty_ends_on,
      notes: r.notes,
      ratesUrl: r.rates_url,
      ...creditFields(sources, pageUrl, warnings),
    });
  });
}

/* ------------------------- API 1.15: tax authority interest rates and late payment interest (UK, India, New Zealand, South Africa, Canada, Australia) ------------------------- */

/** A 404 from an API older than 1.15 becomes a plain answer. */
function needsApi115(e: unknown, what: string): never {
  if (e instanceof CalcBlocApiError && e.status === 404 && e.code === "not_found") throw new ToolInputError(`${what} is not offered by the CalcBloc API in use (it needs API 1.15 or later).`);
  throw e;
}

export const INTEREST_MAX_PAYMENTS = 8;

const apiSource = (s: ApiSourceRef): Source => ({ url: s.url, title: s.title, ...(s.retrieved_at ? { retrievedAt: s.retrieved_at } : {}) });

const RuleSchema = z.object({ id: z.string(), title: z.string(), url: z.string(), quote: z.string().nullable() });

/** The rules of a rates answer (each an official source with its quoted text), as a list. */
function ruleList(rules: Record<string, ApiSourceRef | undefined> | undefined) {
  return Object.entries(rules ?? {})
    .filter((e): e is [string, ApiSourceRef] => !!e[1])
    .map(([id, r]) => ({ id, title: r.title, url: r.url, quote: r.quote ?? null }));
}

/** The arguments that are set, copied to the query under the same names. */
function setArgs<T extends object>(args: T, names: (keyof T & string)[]): Record<string, QueryValue> {
  const out: Record<string, QueryValue> = {};
  for (const n of names) {
    const v = args[n];
    if (v !== undefined && v !== null) out[n] = v as QueryValue;
  }
  return out;
}

/** Up to INTEREST_MAX_PAYMENTS payments as payment_N_date, payment_N_amount (and payment_N_period). */
function paymentParams(params: Record<string, QueryValue>, payments: { date: string; amount: number; period?: string }[] | undefined): void {
  const list = payments ?? [];
  if (list.length > INTEREST_MAX_PAYMENTS) throw new ToolInputError(`At most ${INTEREST_MAX_PAYMENTS} payments; add up payments made on the same day.`);
  list.forEach((p, i) => {
    if (p.period) params[`payment_${i + 1}_period`] = p.period;
    params[`payment_${i + 1}_date`] = p.date;
    params[`payment_${i + 1}_amount`] = p.amount;
  });
}

const spanText = (from: string, to: string | null) => (to ? `${from} to ${to}` : `${from} onwards`);

/* ---- United Kingdom (HMRC) ---- */

const HmrcRangeSchema = z.object({
  effectiveFrom: z.string(),
  effectiveTo: z.string().nullable().describe("null: in force until HMRC publishes the next change."),
  latePayment: z.number().optional().describe("Late payment interest rate (table main), as a decimal (0.08 = 8%)."),
  repayment: z.number().optional().describe("Repayment interest rate (table main)."),
  underpaidInstalments: z.number().optional().describe("Corporation Tax: rate on underpaid quarterly instalment payments (table ct-instalments)."),
  overpaidInstalments: z.number().optional().describe("Corporation Tax: rate on overpaid quarterly instalment payments (table ct-instalments)."),
  sourceUrl: z.string(),
  retrievedAt: z.string(),
});

const HmrcRatesOutput = z.object({
  table: z.string().describe("main (late payment and repayment interest) or ct-instalments (Corporation Tax quarterly instalments)."),
  ranges: z.array(HmrcRangeSchema),
  current: z.object({ effectiveFrom: z.string(), latePayment: z.number().optional(), repayment: z.number().optional(), underpaidInstalments: z.number().optional(), overpaidInstalments: z.number().optional() }).describe("The rates in force now from the table asked for: late payment and repayment (main table), or underpaid and overpaid instalments (Corporation Tax instalment table)."),
  taxYearsAvailable: z.array(z.string()),
  rules: z.array(RuleSchema),
  notes: z.string().nullable(),
  lastVerified: z.string(),
  calculatorUrl: z.string(),
  ...CREDIT,
});

const HmrcLatePaymentOutput = z.object({
  taxYear: z.string(),
  penaltyRegime: z.string().describe("standard (Schedule 56) or mtd (Making Tax Digital for Income Tax)."),
  mtdFirstYear: z.boolean(),
  total: z.number().describe("GBP: interest plus penalties."),
  totalInterest: z.number(),
  totalPenalties: z.number(),
  projected: z.boolean().describe("true when some interest days fall after the rates were last checked (the rate then in force is used)."),
  ratesCheckedAt: z.string(),
  charges: z.array(
    z.object({
      charge: z.string().describe("poa1, poa2 or balancing."),
      label: z.string(),
      amount: z.number(),
      dueDate: z.string(),
      paidOn: z.string(),
      daysLate: z.number(),
      interest: z.number(),
      lines: z.array(z.object({ from: z.string(), to: z.string(), days: z.number(), rate: z.number(), daysInYear: z.number(), interest: z.number(), rateFrom: z.string(), projected: z.boolean() })),
    }),
  ),
  penalties: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      date: z.string(),
      base: z.number(),
      rate: z.number(),
      amount: z.number(),
      lines: z.array(z.object({ from: z.string(), to: z.string(), days: z.number(), daysInYear: z.number(), amount: z.number() })).optional(),
    }),
  ),
  dueDates: z.object({ paymentOnAccount1: z.string(), paymentOnAccount2: z.string(), balancingPayment: z.string() }),
  notes: z.array(z.string()),
  ratesUrl: z.string(),
  ...CREDIT,
});

export interface HmrcRatesArgs {
  tax_year?: string;
  from?: string;
  to?: string;
  table?: "main" | "ct-instalments";
}

export async function hmrcInterestRates(client: CalcBlocClient, args: HmrcRatesArgs): Promise<ToolResult> {
  return guarded(async () => {
    let r: HmrcInterestRatesResponse;
    try {
      r = await client.hmrcInterestRates(setArgs(args, ["tax_year", "from", "to", "table"]));
    } catch (e) {
      needsApi115(e, "The HMRC interest rate table");
    }
    const warnings: string[] = [];
    const main = r.table !== "ct-instalments";
    const pageUrl = r.attribution?.url ?? r.page_url;
    const ranges = r.ranges.map((x) => ({
      effectiveFrom: x.effective_from,
      effectiveTo: x.effective_to,
      ...(x.late_payment !== undefined ? { latePayment: x.late_payment } : {}),
      ...(x.repayment !== undefined ? { repayment: x.repayment } : {}),
      ...(x.underpaid_instalments !== undefined ? { underpaidInstalments: x.underpaid_instalments } : {}),
      ...(x.overpaid_instalments !== undefined ? { overpaidInstalments: x.overpaid_instalments } : {}),
      sourceUrl: x.source_url,
      retrievedAt: x.retrieved_at,
    }));
    if (!ranges.length) warnings.push(`No rates stored for that period. Tax years with pages: ${r.tax_years_available.join(", ")}.`);
    const rules = ruleList(r.rules);
    const sources = capSources(uniqueSources([apiSource(r.source), ...Object.values(r.rules ?? {}).map(apiSource), ...ranges.map((x) => ({ url: x.sourceUrl, retrievedAt: x.retrievedAt }))]), pageUrl, warnings);
    const scope = [args.tax_year ? `tax year ${args.tax_year}` : "", args.from || args.to ? `${args.from ?? "start"} to ${args.to ?? "latest"}` : ""].filter(Boolean).join(", ");
    const lines = [
      `${main ? "HMRC late payment and repayment interest rates (Income Tax, National Insurance, CGT, SDLT, VAT and other main taxes)" : "HMRC Corporation Tax quarterly instalment interest rates"}${scope ? `, ${scope}` : ""}`,
      `${main ? `Current late payment rate ${pct(r.current.late_payment)} and repayment rate ${pct(r.current.repayment)}` : `Current rate on underpaid instalments ${pct(r.current.underpaid_instalments)} and on overpaid instalments ${pct(r.current.overpaid_instalments)}`}, from ${r.current.effective_from}. Simple interest; each rate applies until HMRC publishes the next change. Nothing is projected.`,
      "",
      main ? "Period | Late payment | Repayment" : "Period | Underpaid instalments | Overpaid instalments",
      ...[...r.ranges].reverse().map((x) => `${spanText(x.effective_from, x.effective_to)} | ${main ? `${pct(x.late_payment)} | ${pct(x.repayment)}` : `${pct(x.underpaid_instalments)} | ${pct(x.overpaid_instalments)}`}`),
    ];
    if (r.notes) lines.push("", r.notes);
    lines.push("", `Last verified: ${r.last_verified}`, `Page: ${r.page_url}`, `Late payment interest calculator: ${r.calculator_url}`, ...creditFooter(sources, pageUrl, warnings));
    return ok(lines.join("\n"), {
      table: r.table,
      ranges,
      current: main ? { effectiveFrom: r.current.effective_from, latePayment: r.current.late_payment, repayment: r.current.repayment } : { effectiveFrom: r.current.effective_from, underpaidInstalments: r.current.underpaid_instalments, overpaidInstalments: r.current.overpaid_instalments },
      taxYearsAvailable: r.tax_years_available,
      rules,
      notes: r.notes ?? null,
      lastVerified: r.last_verified,
      calculatorUrl: r.calculator_url,
      ...creditFields(sources, pageUrl, warnings),
    });
  });
}

export interface HmrcLatePaymentArgs {
  tax_year?: string;
  penalty_regime?: "standard" | "mtd";
  mtd_first_year?: boolean;
  poa1_amount?: number;
  poa1_paid_on?: string;
  poa2_amount?: number;
  poa2_paid_on?: string;
  balancing_amount?: number;
  balancing_paid_on?: string;
}

export async function hmrcLatePaymentInterest(client: CalcBlocClient, args: HmrcLatePaymentArgs): Promise<ToolResult> {
  return guarded(async () => {
    const pairs = [
      ["poa1_amount", "poa1_paid_on"],
      ["poa2_amount", "poa2_paid_on"],
      ["balancing_amount", "balancing_paid_on"],
    ] as const;
    for (const [a, d] of pairs) if ((args[a] === undefined) !== (args[d] === undefined)) throw new ToolInputError(`Give both ${a} and ${d}.`);
    if (pairs.every(([a]) => args[a] === undefined))
      throw new ToolInputError("Give at least one payment: poa1_amount and poa1_paid_on, poa2_amount and poa2_paid_on, or balancing_amount and balancing_paid_on.");
    let r: HmrcLatePaymentResponse;
    try {
      r = await client.hmrcLatePaymentInterest(setArgs(args, ["tax_year", "penalty_regime", "mtd_first_year", "poa1_amount", "poa1_paid_on", "poa2_amount", "poa2_paid_on", "balancing_amount", "balancing_paid_on"]));
    } catch (e) {
      needsApi115(e, "The HMRC late payment interest calculation");
    }
    const warnings: string[] = [];
    const pageUrl = r.attribution?.url ?? r.page_url;
    const sources = capSources(uniqueSources(r.sources.map(apiSource)), pageUrl, warnings);
    const gbp = (n: number) => money(n, "GBP");
    const lines = [
      `UK Self Assessment late payment interest and penalties, tax year ${r.tax_year} (${r.penalty_regime === "mtd" ? `Making Tax Digital penalties${r.mtd_first_year ? ", first year" : ""}` : "standard penalties"}): ${gbp(r.total)}`,
      `Interest ${gbp(r.total_interest)}, penalties ${gbp(r.total_penalties)}. Due dates: ${r.due_dates.payment_on_account_1} and ${r.due_dates.payment_on_account_2} (payments on account), ${r.due_dates.balancing_payment} (balancing payment).`,
      "",
      "Payments:",
    ];
    for (const c of r.charges) {
      lines.push(`- ${c.label}: ${gbp(c.amount)} due ${c.due_date}, paid ${c.paid_on}${c.days_late > 0 ? `, ${c.days_late} days late: interest ${gbp(c.interest)}` : " (on time)"}`);
      for (const l of c.lines) lines.push(`   - ${l.from} to ${l.to}: ${gbp(c.amount)} × ${l.days} days ÷ ${l.days_in_year} × ${pct(l.rate)} = ${gbp(l.interest)}${l.projected ? " (rate in force when last checked)" : ""}`);
    }
    lines.push("", r.penalties.length ? "Penalties:" : "Penalties: none.", ...r.penalties.map((p) => `- ${p.label} (${p.date}): ${pct(p.rate)} of ${gbp(p.base)} = ${gbp(p.amount)}`));
    lines.push("", ...r.notes.map((n) => `Note: ${n}`), "", `Calculator: ${r.page_url}`, `HMRC interest rates: ${r.rates_url}`, ...creditFooter(sources, pageUrl, warnings));
    return ok(lines.join("\n"), {
      taxYear: r.tax_year,
      penaltyRegime: r.penalty_regime,
      mtdFirstYear: r.mtd_first_year,
      total: r.total,
      totalInterest: r.total_interest,
      totalPenalties: r.total_penalties,
      projected: r.projected,
      ratesCheckedAt: r.rates_checked_at,
      charges: r.charges.map((c) => ({
        charge: c.charge,
        label: c.label,
        amount: c.amount,
        dueDate: c.due_date,
        paidOn: c.paid_on,
        daysLate: c.days_late,
        interest: c.interest,
        lines: c.lines.map((l) => ({ from: l.from, to: l.to, days: l.days, rate: l.rate, daysInYear: l.days_in_year, interest: l.interest, rateFrom: l.rate_from, projected: l.projected })),
      })),
      penalties: r.penalties.map((p) => ({
        id: p.id,
        label: p.label,
        date: p.date,
        base: p.base,
        rate: p.rate,
        amount: p.amount,
        ...(p.lines ? { lines: p.lines.map((l) => ({ from: l.from, to: l.to, days: l.days, daysInYear: l.days_in_year, amount: l.amount })) } : {}),
      })),
      dueDates: { paymentOnAccount1: r.due_dates.payment_on_account_1, paymentOnAccount2: r.due_dates.payment_on_account_2, balancingPayment: r.due_dates.balancing_payment },
      notes: r.notes,
      ratesUrl: r.rates_url,
      ...creditFields(sources, pageUrl, warnings),
    });
  });
}

/* ---- India (advance tax) ---- */

const IndiaRuleSectionSchema = z.object({ rule: z.string(), section: z.string(), correspondingSection: z.string(), sourceUrl: z.string() });

const IndiaRulesOutput = z.object({
  years: z.array(
    z.object({
      year: z.string(),
      act: z.string().describe("Income-tax Act, 1961 (to 2025-26) or Income-tax Act, 2025 (from 2026-27)."),
      label: z.string(),
      yearStart: z.string(),
      yearEnd: z.string(),
      sections: z.object({ lateReturn: z.string(), shortfall: z.string(), deferral: z.string() }).describe("Interest sections in the year's Act: 234A/234B/234C or 423/424/425."),
      threshold: z.number().describe("INR: no advance tax below this tax for the year."),
      seniorAge: z.number(),
      instalments: z.array(z.object({ dueDate: z.string(), requiredShare: z.number(), noInterestIfPaidShare: z.number().nullable(), rate: z.number(), rateText: z.string() })),
      presumptiveDueDate: z.string(),
      presumptiveRate: z.number(),
      countsIfPaidBy: z.string(),
      shortfallInterest: z.object({ monthlyRate: z.number(), freeIfPaidShare: z.number(), startsOn: z.string() }),
      lateReturnInterest: z.object({
        monthlyRate: z.number(),
        computed: z.boolean().describe("false when CalcBloc does not compute it for the year (see notes)."),
        dueDates: z.object({ other: z.string(), businessNoAudit: z.string(), audit: z.string(), transferPricing: z.string() }).nullable(),
        notes: z.string().nullable(),
      }),
      reliefIncomes: z.array(z.object({ id: z.string(), label: z.string(), reference: z.string() })),
      rounding: z.object({ amountMultiple: z.number(), partMonthIsFullMonth: z.boolean() }),
      ruleSections: z.array(IndiaRuleSectionSchema).describe("Each rule's section in the year's Act and the corresponding section in the other Act."),
      notes: z.string().nullable(),
      lastVerified: z.string(),
      pageUrl: z.string(),
    }),
  ),
  latestYear: z.string(),
  yearsAvailable: z.array(z.string()),
  calculatorUrl: z.string(),
  ...CREDIT,
});

const IndiaMonthSchema = z.object({ month: z.string(), from: z.string(), to: z.string(), amount: z.number(), rate: z.number(), interest: z.number() });

const IndiaInterestOutput = z.object({
  year: z.string(),
  act: z.string(),
  totalInterest: z.number().describe("INR."),
  netTax: z.number(),
  advanceTaxPaid: z.number(),
  liableToAdvanceTax: z.boolean(),
  notLiableReason: z.string().nullable().describe("senior, below-threshold, or null when advance tax is payable."),
  presumptive: z.boolean(),
  deferralInterest: z.object({
    section: z.string(),
    interest: z.number(),
    reliefApplied: z.boolean(),
    reliefRefused: z.boolean(),
    instalments: z.array(
      z.object({
        number: z.number(),
        dueDate: z.string(),
        requiredShare: z.number(),
        taxDue: z.number(),
        required: z.number(),
        paidByDueDate: z.number(),
        noInterestIfPaidShare: z.number().nullable(),
        noInterestRuleMet: z.boolean(),
        shortfall: z.number(),
        amountForInterest: z.number(),
        rate: z.number(),
        interest: z.number(),
        reliefExcluded: z.number(),
      }),
    ),
  }),
  shortfallInterest: z.object({
    section: z.string(),
    applies: z.boolean(),
    paidShare: z.number(),
    shortfall: z.number(),
    amountForInterest: z.number(),
    from: z.string().nullable(),
    to: z.string().nullable(),
    months: z.number(),
    interest: z.number(),
    byMonth: z.array(IndiaMonthSchema),
  }),
  lateReturnInterest: z.object({
    section: z.string(),
    computed: z.boolean(),
    dueDate: z.string().nullable(),
    filedOn: z.string().nullable(),
    late: z.boolean(),
    amountForInterest: z.number(),
    months: z.number(),
    interest: z.number().nullable().describe("null when not computed for the year."),
    byMonth: z.array(IndiaMonthSchema),
    notComputedReason: z.string().nullable(),
  }),
  notes: z.array(z.string()),
  rulesUrl: z.string(),
  ...CREDIT,
});

export interface IndiaRulesArgs {
  year?: string;
}

export async function indiaAdvanceTax(client: CalcBlocClient, args: IndiaRulesArgs): Promise<ToolResult> {
  return guarded(async () => {
    let r: IndiaAdvanceTaxResponse;
    try {
      r = await client.indiaAdvanceTax(setArgs(args, ["year"]));
    } catch (e) {
      needsApi115(e, "India's advance tax rules");
    }
    const warnings: string[] = [];
    const pageUrl = r.attribution?.url ?? r.page_url;
    const inr = (n: number) => money(n, "INR");
    const ruleKeys = ["liability", "instalments", "deferral_interest", "deferral_relief", "shortfall_interest", "late_return_interest", "rounding"] as const;
    const sources = capSources(
      uniqueSources(r.years.flatMap((y) => [apiSource(y.source), ...ruleKeys.map((k) => apiSource(y[k].source)), ...(y.late_return_interest.due_dates ? [apiSource(y.late_return_interest.due_dates.source)] : [])])),
      pageUrl,
      warnings,
    );
    const lines: string[] = [`India advance tax: instalments and interest${args.year ? ` for ${args.year}` : ` (latest year ${r.latest_year})`}`];
    for (const y of r.years) {
      const d = y.deferral_interest;
      const s = y.shortfall_interest;
      const lr = y.late_return_interest;
      lines.push(
        "",
        `${y.label} (${y.year_start} to ${y.year_end}), ${y.act}: interest under sections ${y.sections.late_return} (late return), ${y.sections.shortfall} (shortfall) and ${y.sections.deferral} (deferment of instalments)`,
        `Who pays: anyone whose tax for the year (after TDS/TCS) is ${inr(y.liability.threshold)} or more; not a resident individual aged ${y.liability.senior_age} or more with no business or professional income (${y.liability.section}; ${y.liability.corresponding_section}).`,
        `Instalments (${y.instalments.section}) and interest for deferment (${d.section}; ${d.corresponding_section}):`,
        ...d.regular.map((i) => `- By ${i.due_date}: ${pct(i.required_share, 0)} of the tax${i.no_interest_if_paid_share !== null ? ` (no interest when ${pct(i.no_interest_if_paid_share, 0)} is paid)` : ""}; interest ${i.rate_text} of the shortfall`),
        `- Presumptive business or professional income: all by ${d.presumptive.due_date}; interest ${d.presumptive.rate_text} of the shortfall. Tax paid by ${y.instalments.counts_if_paid_by} counts as advance tax.`,
        `Interest for default (${s.section}; ${s.corresponding_section}): ${pct(s.monthly_rate, 0)} a month from ${s.starts_on} when less than ${pct(s.free_if_paid_share, 0)} of the tax was paid in advance.`,
        `Interest for a late return (${lr.section}; ${lr.corresponding_section}): ${pct(lr.monthly_rate, 0)} a month${lr.computed_by_calculator ? "" : "; not computed by CalcBloc for this year"}.${lr.due_dates ? ` Return due dates: ${lr.due_dates.other} (most people), ${lr.due_dates.business_no_audit} (business without audit), ${lr.due_dates.audit} (audit), ${lr.due_dates.transfer_pricing} (transfer pricing).` : ""}`,
        `No deferment interest on the tax on income that could not be estimated earlier (${y.deferral_relief.section}): ${y.deferral_relief.incomes.map((x) => x.label).join("; ")}.`,
        `Rounding (${y.rounding.section}; ${y.rounding.corresponding_section}): the amount is rounded down to a multiple of ${inr(y.rounding.amount_multiple)}${y.rounding.part_month_is_full_month ? " and part of a month counts as a full month" : ""}.`,
      );
      if (!lr.computed_by_calculator && lr.notes) lines.push(`Late return interest note: ${lr.notes}`);
      lines.push(`Last verified: ${y.last_verified}`, `Page: ${y.page_url}`);
    }
    lines.push("", `Interest calculator: ${r.calculator_url}`, ...creditFooter(sources, pageUrl, warnings));
    return ok(lines.join("\n"), {
      years: r.years.map((y) => ({
        year: y.year,
        act: y.act,
        label: y.label,
        yearStart: y.year_start,
        yearEnd: y.year_end,
        sections: { lateReturn: y.sections.late_return, shortfall: y.sections.shortfall, deferral: y.sections.deferral },
        threshold: y.liability.threshold,
        seniorAge: y.liability.senior_age,
        instalments: y.deferral_interest.regular.map((i) => ({ dueDate: i.due_date, requiredShare: i.required_share, noInterestIfPaidShare: i.no_interest_if_paid_share, rate: i.rate, rateText: i.rate_text })),
        presumptiveDueDate: y.deferral_interest.presumptive.due_date,
        presumptiveRate: y.deferral_interest.presumptive.rate,
        countsIfPaidBy: y.instalments.counts_if_paid_by,
        shortfallInterest: { monthlyRate: y.shortfall_interest.monthly_rate, freeIfPaidShare: y.shortfall_interest.free_if_paid_share, startsOn: y.shortfall_interest.starts_on },
        lateReturnInterest: {
          monthlyRate: y.late_return_interest.monthly_rate,
          computed: y.late_return_interest.computed_by_calculator,
          dueDates: y.late_return_interest.due_dates
            ? { other: y.late_return_interest.due_dates.other, businessNoAudit: y.late_return_interest.due_dates.business_no_audit, audit: y.late_return_interest.due_dates.audit, transferPricing: y.late_return_interest.due_dates.transfer_pricing }
            : null,
          notes: y.late_return_interest.notes ?? null,
        },
        reliefIncomes: y.deferral_relief.incomes.map((x) => ({ id: x.id, label: x.label, reference: x.reference })),
        rounding: { amountMultiple: y.rounding.amount_multiple, partMonthIsFullMonth: y.rounding.part_month_is_full_month },
        ruleSections: ruleKeys.map((k) => ({ rule: k, section: y[k].section, correspondingSection: y[k].corresponding_section, sourceUrl: y[k].source.url })),
        notes: y.notes ?? null,
        lastVerified: y.last_verified,
        pageUrl: y.page_url,
      })),
      latestYear: r.latest_year,
      yearsAvailable: r.years_available ?? r.years.map((y) => y.year),
      calculatorUrl: r.calculator_url,
      ...creditFields(sources, pageUrl, warnings),
    });
  });
}

export interface IndiaInterestArgs {
  year?: string;
  net_tax: number;
  payments?: { date: string; amount: number }[];
  presumptive?: boolean;
  senior_no_business?: boolean;
  balance_paid_on?: string;
  return_filed_on?: string;
  due_date_kind?: "other" | "businessNoAudit" | "audit" | "transferPricing";
  special_income_tax?: number;
  special_income_arose?: string;
}

const NOT_LIABLE: Record<string, string> = {
  senior: "a resident individual aged 60 or more with no business or professional income pays no advance tax",
  "below-threshold": "the tax for the year is below the advance tax threshold",
};

export async function indiaAdvanceTaxInterest(client: CalcBlocClient, args: IndiaInterestArgs): Promise<ToolResult> {
  return guarded(async () => {
    const params = setArgs(args, ["year", "net_tax", "presumptive", "senior_no_business", "balance_paid_on", "return_filed_on", "due_date_kind", "special_income_tax", "special_income_arose"]);
    paymentParams(params, args.payments);
    let r: IndiaAdvanceTaxInterestResponse;
    try {
      r = await client.indiaAdvanceTaxInterest(params);
    } catch (e) {
      needsApi115(e, "The India advance tax interest calculation");
    }
    const warnings: string[] = [];
    const pageUrl = r.attribution?.url ?? r.page_url;
    const sources = capSources(uniqueSources(r.sources.map(apiSource)), pageUrl, warnings);
    const inr = (n: number) => money(n, "INR");
    const d = r.deferral_interest;
    const s = r.shortfall_interest;
    const lr = r.late_return_interest;
    const lines = [
      `India interest on advance tax, ${r.year} (${r.act}): ${inr(r.total_interest)}`,
      r.liable_to_advance_tax
        ? `Tax for the year ${inr(r.net_tax)}; advance tax paid ${inr(r.advance_tax_paid)}${r.presumptive ? " (presumptive income: one instalment)" : ""}.`
        : `No advance tax was payable: ${NOT_LIABLE[r.not_liable_reason ?? ""] ?? r.not_liable_reason}.`,
      "",
      `Deferment of instalments (section ${d.section}): ${inr(d.interest)}${d.relief_applied ? " (relief applied for income that could not be estimated earlier)" : ""}${d.relief_refused ? " (relief not applied: see the notes)" : ""}`,
      ...d.instalments.map(
        (i) =>
          `- ${i.number}. Due ${i.due_date}: ${pct(i.required_share, 0)} of ${inr(i.tax_due)} = ${inr(i.required)}, paid ${inr(i.paid_by_due_date)}${i.no_interest_rule_met ? " (enough to owe no interest)" : i.shortfall > 0 ? `, short ${inr(i.shortfall)}: ${i.rate_text} of ${inr(i.amount_for_interest)} = ${inr(i.interest)}` : ""}`,
      ),
      "",
      s.applies
        ? `Default in advance tax (section ${s.section}): ${pct(s.paid_share, 0)} of the tax paid in advance, so ${s.months} month(s) at ${pct(s.by_month[0]?.rate ?? 0.01, 0)} on ${inr(s.amount_for_interest)} from ${s.from} to ${s.to} = ${inr(s.interest)}`
        : `Default in advance tax (section ${s.section}): none (${pct(s.paid_share, 0)} of the tax paid in advance).`,
      !lr.computed
        ? `Late return (section ${lr.section}): not computed. ${lr.not_computed_reason ?? ""}`.trim()
        : lr.late
          ? `Late return (section ${lr.section}): filed ${lr.filed_on}, due ${lr.due_date}: ${lr.months} month(s) on ${inr(lr.amount_for_interest)} = ${inr(lr.interest ?? 0)}`
          : `Late return (section ${lr.section}): none${lr.filed_on ? ` (filed ${lr.filed_on}, due ${lr.due_date})` : " (no filing date given)"}.`,
      "",
      ...r.notes.map((n) => `Note: ${n}`),
      "",
      `Calculator: ${r.page_url}`,
      `Rules and due dates: ${r.rules_url}`,
      ...creditFooter(sources, pageUrl, warnings),
    ];
    const month = (m: { month: string; from: string; to: string; amount: number; rate: number; interest: number }) => ({ month: m.month, from: m.from, to: m.to, amount: m.amount, rate: m.rate, interest: m.interest });
    return ok(lines.join("\n"), {
      year: r.year,
      act: r.act,
      totalInterest: r.total_interest,
      netTax: r.net_tax,
      advanceTaxPaid: r.advance_tax_paid,
      liableToAdvanceTax: r.liable_to_advance_tax,
      notLiableReason: r.not_liable_reason,
      presumptive: r.presumptive,
      deferralInterest: {
        section: d.section,
        interest: d.interest,
        reliefApplied: d.relief_applied,
        reliefRefused: d.relief_refused,
        instalments: d.instalments.map((i) => ({
          number: i.number,
          dueDate: i.due_date,
          requiredShare: i.required_share,
          taxDue: i.tax_due,
          required: i.required,
          paidByDueDate: i.paid_by_due_date,
          noInterestIfPaidShare: i.no_interest_if_paid_share,
          noInterestRuleMet: i.no_interest_rule_met,
          shortfall: i.shortfall,
          amountForInterest: i.amount_for_interest,
          rate: i.rate,
          interest: i.interest,
          reliefExcluded: i.relief_excluded,
        })),
      },
      shortfallInterest: {
        section: s.section,
        applies: s.applies,
        paidShare: s.paid_share,
        shortfall: s.shortfall,
        amountForInterest: s.amount_for_interest,
        from: s.from ?? null,
        to: s.to ?? null,
        months: s.months,
        interest: s.interest,
        byMonth: s.by_month.map(month),
      },
      lateReturnInterest: {
        section: lr.section,
        computed: lr.computed,
        dueDate: lr.due_date,
        filedOn: lr.filed_on,
        late: lr.late,
        amountForInterest: lr.amount_for_interest,
        months: lr.months,
        interest: lr.interest,
        byMonth: lr.by_month.map(month),
        notComputedReason: lr.not_computed_reason ?? null,
      },
      notes: r.notes,
      rulesUrl: r.rules_url,
      ...creditFields(sources, pageUrl, warnings),
    });
  });
}

/* ---- New Zealand (Inland Revenue) ---- */

const UomiPeriodSchema = z.object({
  effectiveFrom: z.string(),
  effectiveTo: z.string().nullable().describe("null: still in force."),
  underpayment: z.number().describe("Rate charged on unpaid tax, as a decimal."),
  overpayment: z.number().describe("Rate paid on overpaid tax, as a decimal."),
  instrument: z.string().describe("The regulations that set the rates."),
  instrumentRef: z.string(),
  madeOn: z.string(),
  sourceUrl: z.string(),
  retrievedAt: z.string(),
});

const UomiRatesOutput = z.object({
  periods: z.array(UomiPeriodSchema),
  current: z.object({ effectiveFrom: z.string(), underpayment: z.number(), overpayment: z.number() }),
  dayCountDivisor: z.number().nullable().describe("Interest = tax × rate × days ÷ this (365)."),
  thresholdAmount: z.number().nullable().describe("NZD: no interest on this amount or less."),
  yearsAvailable: z.array(z.number()),
  rules: z.array(RuleSchema),
  lastVerified: z.string(),
  calculatorUrl: z.string(),
  ...CREDIT,
});

const NzProvisionalOutput = z.object({
  taxYear: z.number().describe("The tax year ending 31 March of this year."),
  period: z.object({ start: z.string(), end: z.string() }),
  method: z.string(),
  rit: z.number().describe("NZD: residual income tax for the year."),
  priorRit: z.number(),
  provisionalTaxpayer: z.boolean(),
  provisionalTax: z.number(),
  interestRule: z.string().describe("under-60000, 60000-or-more or not-provisional."),
  outcomeText: z.string(),
  interestFrom: z.string(),
  interestTo: z.string(),
  creditInterestAllowed: z.boolean(),
  debitInterest: z.number(),
  creditInterest: z.number(),
  netInterest: z.number(),
  latePaymentPenalties: z.number(),
  totalInterestAndPenalties: z.number(),
  totalPaid: z.number(),
  balanceAtEnd: z.number(),
  instalments: z.array(
    z.object({ number: z.number(), dueDate: z.string(), payableBy: z.string(), amount: z.number(), basis: z.string(), dueForInterest: z.number(), paidOnTime: z.number(), unpaidAfterDueDate: z.number(), onTime: z.boolean() }),
  ),
  endOfYearTax: z.object({ dueDate: z.string(), payableBy: z.string(), amount: z.number(), unpaidAfterDueDate: z.number() }),
  interestPeriods: z.array(z.object({ from: z.string(), to: z.string(), days: z.number(), kind: z.string(), amount: z.number(), rate: z.number(), interest: z.number(), instrumentRef: z.string(), sourceUrl: z.string() })),
  penalties: z.array(z.object({ on: z.string(), dueDate: z.string(), stage: z.string(), imposedOn: z.string(), base: z.number(), rate: z.number(), penalty: z.number() })),
  ratesProjectedAfter: z.string().nullable(),
  holidaysUnchecked: z.array(z.string()),
  notes: z.array(z.string()),
  ratesUrl: z.string(),
  ...CREDIT,
});

export interface UomiRatesArgs {
  year?: number;
  from?: string;
  to?: string;
}

export async function irdUomiRates(client: CalcBlocClient, args: UomiRatesArgs): Promise<ToolResult> {
  return guarded(async () => {
    let r: IrdUomiRatesResponse;
    try {
      r = await client.irdUomiRates(setArgs(args, ["year", "from", "to"]));
    } catch (e) {
      needsApi115(e, "The Inland Revenue use of money interest rate table");
    }
    const warnings: string[] = [];
    const pageUrl = r.attribution?.url ?? r.page_url;
    const periods = r.periods.map((p) => ({
      effectiveFrom: p.effective_from,
      effectiveTo: p.effective_to,
      underpayment: p.underpayment,
      overpayment: p.overpayment,
      instrument: p.instrument,
      instrumentRef: p.instrument_ref,
      madeOn: p.made_on,
      sourceUrl: p.source_url,
      retrievedAt: p.retrieved_at,
    }));
    if (!periods.length) warnings.push(`No rates stored for that period${r.years_available?.length ? `; years with pages: ${r.years_available.join(", ")}` : ""}.`);
    const divisor = r.rules?.formula?.divisor ?? null;
    const threshold = r.rules?.threshold?.amount ?? null;
    const sources = capSources(
      uniqueSources([apiSource(r.source), ...Object.values(r.rules ?? {}).filter((x): x is ApiSourceRef => !!x).map(apiSource), ...periods.map((p) => ({ url: p.sourceUrl, title: `${p.instrument} (${p.instrumentRef})`, retrievedAt: p.retrievedAt }))]),
      pageUrl,
      warnings,
    );
    const lines = [
      `Inland Revenue (New Zealand) use of money interest rates${args.year !== undefined ? ` in force in ${args.year}` : ""}`,
      `Current: underpayment ${pct(r.current.underpayment)} (charged on unpaid tax), overpayment ${pct(r.current.overpayment)} (paid on overpaid tax), from ${r.current.effective_from}. Interest is daily and simple: tax × rate × days ÷ ${divisor ?? 365}${threshold !== null ? `; none on NZD ${threshold} or less` : ""}. Nothing is projected.`,
      "",
      "Period | Underpayment | Overpayment | Regulations",
      ...[...periods].reverse().map((p) => `${spanText(p.effectiveFrom, p.effectiveTo)} | ${pct(p.underpayment)} | ${pct(p.overpayment)} | ${p.instrument} (${p.instrumentRef}, made ${p.madeOn})`),
      "",
      `Last verified: ${r.last_verified}`,
      `Page: ${r.page_url}`,
      ...(r.calculator_url ? [`Provisional tax interest calculator: ${r.calculator_url}`] : []),
      ...creditFooter(sources, pageUrl, warnings),
    ];
    return ok(lines.join("\n"), {
      periods,
      current: { effectiveFrom: r.current.effective_from, underpayment: r.current.underpayment, overpayment: r.current.overpayment },
      dayCountDivisor: divisor,
      thresholdAmount: threshold,
      yearsAvailable: r.years_available ?? [],
      rules: ruleList(r.rules),
      lastVerified: r.last_verified,
      calculatorUrl: r.calculator_url ?? pageUrl,
      ...creditFields(sources, pageUrl, warnings),
    });
  });
}

export interface NzProvisionalArgs {
  year?: number;
  rit: number;
  prior_rit: number;
  agent_extension?: boolean;
  prior_return_filed?: "by-p1" | "by-p2" | "by-p3" | "after-p3";
  rit_two_years_ago?: number;
  interest_to?: string;
  payments?: { date: string; amount: number }[];
}

export async function nzProvisionalTaxInterest(client: CalcBlocClient, args: NzProvisionalArgs): Promise<ToolResult> {
  return guarded(async () => {
    const params = setArgs(args, ["year", "rit", "prior_rit", "agent_extension", "prior_return_filed", "rit_two_years_ago", "interest_to"]);
    paymentParams(params, args.payments);
    let r: NzProvisionalInterestResponse;
    try {
      r = await client.nzProvisionalTaxInterest(params);
    } catch (e) {
      needsApi115(e, "The New Zealand provisional tax interest calculation");
    }
    const warnings: string[] = [];
    const pageUrl = r.attribution?.url ?? r.page_url;
    const sources = capSources(uniqueSources([...r.sources.map(apiSource), ...r.interest_periods.map((p) => ({ url: p.source_url, title: p.instrument_ref }))]), pageUrl, warnings);
    if (r.holidays_unchecked.length) warnings.push(`Public holidays were not checked for the due dates ${r.holidays_unchecked.join(", ")}.`);
    if (r.rates_projected_after) warnings.push(`Days after ${r.rates_projected_after} (when the rates were last checked) use the rate then in force.`);
    const nzd = (n: number) => money(n, "NZD");
    const lines = [
      `New Zealand provisional tax interest and penalties, tax year ${r.tax_year} (${r.period.start} to ${r.period.end}; ${r.method}): ${nzd(r.total_interest_and_penalties)}`,
      r.outcome_text,
      `RIT ${nzd(r.rit)}; last year's RIT ${nzd(r.prior_rit)}; provisional tax ${nzd(r.provisional_tax)}. Debit interest ${nzd(r.debit_interest)}, credit interest ${nzd(r.credit_interest)} (net ${nzd(r.net_interest)}), late payment penalties ${nzd(r.late_payment_penalties)}.`,
      "",
      r.instalments.length ? "Instalments:" : "Instalments: none.",
      ...r.instalments.map(
        (i) =>
          `- ${i.number}. Due ${i.due_date}${i.payable_by !== i.due_date ? ` (payable by ${i.payable_by})` : ""}: ${nzd(i.amount)} (${i.basis}); paid on time ${nzd(i.paid_on_time)}${i.unpaid_after_due_date > 0 ? `, unpaid after the due date ${nzd(i.unpaid_after_due_date)}` : ""}`,
      ),
      `End-of-year tax: due ${r.end_of_year_tax.due_date}${r.end_of_year_tax.payable_by !== r.end_of_year_tax.due_date ? ` (payable by ${r.end_of_year_tax.payable_by})` : ""}: ${nzd(r.end_of_year_tax.amount)}${r.end_of_year_tax.unpaid_after_due_date > 0 ? `, unpaid after the due date ${nzd(r.end_of_year_tax.unpaid_after_due_date)}` : ""}`,
      "",
      r.interest_periods.length ? `Use of money interest (${r.interest_from} to ${r.interest_to}):` : "Use of money interest: none.",
      ...r.interest_periods.map((p) => `- ${p.from} to ${p.to}: ${p.kind} ${nzd(p.amount)} × ${p.days} days ÷ 365 × ${pct(p.rate)} = ${nzd(p.interest)} (${p.instrument_ref})`),
    ];
    if (r.penalties.length) lines.push("", "Late payment penalties:", ...r.penalties.map((p) => `- ${p.stage} penalty on ${p.on} (due ${p.due_date}), imposed ${p.imposed_on}: ${pct(p.rate)} of ${nzd(p.base)} = ${nzd(p.penalty)}`));
    lines.push("", ...r.notes.map((n) => `Note: ${n}`), "", `Calculator: ${r.page_url}`, `Inland Revenue interest rates: ${r.rates_url}`, ...creditFooter(sources, pageUrl, warnings));
    return ok(lines.join("\n"), {
      taxYear: r.tax_year,
      period: { start: r.period.start, end: r.period.end },
      method: r.method,
      rit: r.rit,
      priorRit: r.prior_rit,
      provisionalTaxpayer: r.provisional_taxpayer,
      provisionalTax: r.provisional_tax,
      interestRule: r.interest_rule,
      outcomeText: r.outcome_text,
      interestFrom: r.interest_from,
      interestTo: r.interest_to,
      creditInterestAllowed: r.credit_interest_allowed,
      debitInterest: r.debit_interest,
      creditInterest: r.credit_interest,
      netInterest: r.net_interest,
      latePaymentPenalties: r.late_payment_penalties,
      totalInterestAndPenalties: r.total_interest_and_penalties,
      totalPaid: r.total_paid,
      balanceAtEnd: r.balance_at_end,
      instalments: r.instalments.map((i) => ({
        number: i.number,
        dueDate: i.due_date,
        payableBy: i.payable_by,
        amount: i.amount,
        basis: i.basis,
        dueForInterest: i.due_for_interest,
        paidOnTime: i.paid_on_time,
        unpaidAfterDueDate: i.unpaid_after_due_date,
        onTime: i.on_time,
      })),
      endOfYearTax: { dueDate: r.end_of_year_tax.due_date, payableBy: r.end_of_year_tax.payable_by, amount: r.end_of_year_tax.amount, unpaidAfterDueDate: r.end_of_year_tax.unpaid_after_due_date },
      interestPeriods: r.interest_periods.map((p) => ({ from: p.from, to: p.to, days: p.days, kind: p.kind, amount: p.amount, rate: p.rate, interest: p.interest, instrumentRef: p.instrument_ref, sourceUrl: p.source_url })),
      penalties: r.penalties.map((p) => ({ on: p.on, dueDate: p.due_date, stage: p.stage, imposedOn: p.imposed_on, base: p.base, rate: p.rate, penalty: p.penalty })),
      ratesProjectedAfter: r.rates_projected_after,
      holidaysUnchecked: r.holidays_unchecked,
      notes: r.notes,
      ratesUrl: r.rates_url,
      ...creditFields(sources, pageUrl, warnings),
    });
  });
}

/* ---- South Africa (SARS) ---- */

const SarsRowSchema = z.object({ effectiveFrom: z.string(), effectiveTo: z.string().nullable().describe("null: until SARS publishes a change."), rate: z.number(), sourceTitle: z.string(), sourceUrl: z.string(), retrievedAt: z.string() });

const SarsRatesOutput = z.object({
  tables: z.array(
    z.object({
      id: z.string().describe("table1 (prescribed rate), table2 (credit amounts) or table3 (official rate)."),
      title: z.string(),
      appliesTo: z.string(),
      legalBasis: z.string(),
      currentRate: z.number(),
      rule: z.object({ title: z.string(), url: z.string(), quote: z.string().nullable() }),
      rows: z.array(SarsRowSchema),
    }),
  ),
  yearOfAssessment: z.object({ year: z.number(), start: z.string(), end: z.string() }).nullable(),
  yearsAvailable: z.array(z.number()),
  notes: z.string().nullable(),
  lastVerified: z.string(),
  calculatorUrl: z.string(),
  ...CREDIT,
});

const SarsSegmentSchema = z.object({ from: z.string(), to: z.string(), days: z.number(), rate: z.number(), interest: z.number() });

const SarsPenaltyOutput = z.object({
  yearOfAssessment: z.number().describe("The year of assessment ending in February of this year."),
  period: z.object({ start: z.string(), end: z.string() }),
  total: z.number().describe("ZAR: penalties plus interest."),
  penalties: z.number(),
  interest: z.number(),
  taxableIncome: z.number(),
  normalTax: z.number(),
  periods: z.array(
    z.object({
      period: z.string().describe("first, second or top_up."),
      periodEnds: z.string(),
      payBy: z.string(),
      due: z.number(),
      paidOnTime: z.number(),
      unpaid: z.number(),
      latePaymentPenalty: z.number(),
      interest: z.number(),
      latePayments: z.array(z.object({ date: z.string(), amount: z.number(), days: z.number(), interest: z.number(), periods: z.array(SarsSegmentSchema) })),
    }),
  ),
  underestimationPenalty: z.object({
    applies: z.boolean(),
    test: z.string().describe("over-1-million (80% test) or 1-million-or-less (90% and basic amount test)."),
    estimate: z.number(),
    shareOfIncome: z.number(),
    taxOnShare: z.number(),
    taxOnBasicAmount: z.number(),
    taxBase: z.number(),
    paidByYearEnd: z.number(),
    gross: z.number(),
    reduction: z.number(),
    penalty: z.number(),
  }),
  underpaymentInterest: z.object({
    applies: z.boolean(),
    normalTax: z.number(),
    creditAmount: z.number(),
    shortfall: z.number(),
    from: z.string().nullable(),
    to: z.string().nullable(),
    days: z.number(),
    interest: z.number(),
    periods: z.array(SarsSegmentSchema),
  }),
  keyDates: z.object({ firstPeriodEnds: z.string(), firstPayBy: z.string(), secondPeriodEnds: z.string(), secondPayBy: z.string(), secondEstimateDeadline: z.string(), effectiveDate: z.string() }),
  notes: z.array(z.string()),
  ratesUrl: z.string(),
  ...CREDIT,
});

export interface SarsRatesArgs {
  table?: "table1" | "table2" | "table3";
  year?: number;
  from?: string;
  to?: string;
}

export async function sarsInterestRates(client: CalcBlocClient, args: SarsRatesArgs): Promise<ToolResult> {
  return guarded(async () => {
    let r: SarsInterestRatesResponse;
    try {
      r = await client.sarsInterestRates(setArgs(args, ["table", "year", "from", "to"]));
    } catch (e) {
      needsApi115(e, "The SARS interest rate tables");
    }
    const warnings: string[] = [];
    const pageUrl = r.attribution?.url ?? r.page_url;
    if (r.tables.every((t) => !t.rows.length)) warnings.push(`No rates stored for that period${r.years_available?.length ? `; years of assessment with pages: ${r.years_available.join(", ")}` : ""}.`);
    const sources = capSources(uniqueSources([apiSource(r.source), ...r.tables.flatMap((t) => [apiSource(t.source), apiSource(t.rule), ...t.rows.map((x) => ({ url: x.source_url, title: x.source_title, retrievedAt: x.retrieved_at }))])]), pageUrl, warnings);
    const y = r.year_of_assessment;
    const lines = [`SARS interest rates (Tables of Interest Rates)${y ? ` for the ${y.year} year of assessment (${y.start} to ${y.end})` : ""}`, "Rates are as SARS publishes them; nothing is projected."];
    for (const t of r.tables) {
      lines.push("", `${t.title}: current rate ${pct(t.current_rate)}`, `Applies to: ${t.applies_to}`, ...[...t.rows].reverse().map((x) => `- ${spanText(x.effective_from, x.effective_to)}: ${pct(x.rate)}`));
    }
    if (r.notes) lines.push("", r.notes);
    lines.push("", `Last verified: ${r.last_verified}`, `Page: ${r.page_url}`, ...(r.calculator_url ? [`Provisional tax penalty calculator: ${r.calculator_url}`] : []), ...creditFooter(sources, pageUrl, warnings));
    return ok(lines.join("\n"), {
      tables: r.tables.map((t) => ({
        id: t.id,
        title: t.title,
        appliesTo: t.applies_to,
        legalBasis: t.legal_basis,
        currentRate: t.current_rate,
        rule: { title: t.rule.title, url: t.rule.url, quote: t.rule.quote ?? null },
        rows: t.rows.map((x) => ({ effectiveFrom: x.effective_from, effectiveTo: x.effective_to, rate: x.rate, sourceTitle: x.source_title, sourceUrl: x.source_url, retrievedAt: x.retrieved_at })),
      })),
      yearOfAssessment: y ? { year: y.year, start: y.start, end: y.end } : null,
      yearsAvailable: r.years_available ?? [],
      notes: r.notes ?? null,
      lastVerified: r.last_verified,
      calculatorUrl: r.calculator_url ?? pageUrl,
      ...creditFields(sources, pageUrl, warnings),
    });
  });
}

export interface SarsPenaltyArgs {
  year?: number;
  age_group?: "under65" | "65to74" | "75plus";
  taxable_income: number;
  basic_amount?: number;
  first_estimate: number;
  second_estimate: number;
  second_estimate_on_time?: boolean;
  paye_first_period?: number;
  paye_year?: number;
  medical_credit?: number;
  first_due?: number;
  second_due?: number;
  assessment_date: string;
  payments?: { period: "first" | "second" | "top_up"; date: string; amount: number }[];
}

const SARS_PERIOD: Record<string, string> = { first: "First period", second: "Second period", top_up: "Top-up (voluntary third payment)" };

export async function sarsProvisionalTaxPenalty(client: CalcBlocClient, args: SarsPenaltyArgs): Promise<ToolResult> {
  return guarded(async () => {
    const params = setArgs(args, [
      "year",
      "age_group",
      "taxable_income",
      "basic_amount",
      "first_estimate",
      "second_estimate",
      "second_estimate_on_time",
      "paye_first_period",
      "paye_year",
      "medical_credit",
      "first_due",
      "second_due",
      "assessment_date",
    ]);
    paymentParams(params, args.payments);
    let r: SarsProvisionalPenaltyResponse;
    try {
      r = await client.sarsProvisionalTaxPenalty(params);
    } catch (e) {
      needsApi115(e, "The SARS provisional tax penalty calculation");
    }
    const warnings: string[] = [];
    const pageUrl = r.attribution?.url ?? r.page_url;
    const sources = capSources(uniqueSources(r.sources.map(apiSource)), pageUrl, warnings);
    const zar = (n: number) => money(n, "ZAR");
    const u = r.underestimation_penalty;
    const q = r.underpayment_interest;
    const lines = [
      `South Africa provisional tax penalties and interest, ${r.year_of_assessment} year of assessment (${r.period.start} to ${r.period.end}): ${zar(r.total)}`,
      `Penalties ${zar(r.penalties)}, interest ${zar(r.interest)}. Taxable income ${zar(r.taxable_income)}; normal tax ${zar(r.normal_tax)}.`,
      "",
      "Payments by period:",
    ];
    for (const p of r.periods) {
      lines.push(
        `- ${SARS_PERIOD[p.period] ?? p.period} (period ends ${p.period_ends}, pay by ${p.pay_by}): due ${zar(p.due)}, paid on time ${zar(p.paid_on_time)}${p.unpaid > 0 ? `, unpaid ${zar(p.unpaid)}` : ""}; late payment penalty ${zar(p.late_payment_penalty)}, interest ${zar(p.interest)}`,
      );
      for (const l of p.late_payments) lines.push(`   - Paid ${l.date}: ${zar(l.amount)}, ${l.days} days late, interest ${zar(l.interest)}${l.periods.length ? ` (${l.periods.map((x) => `${x.from} to ${x.to} at ${pct(x.rate)}`).join("; ")})` : ""}`);
    }
    lines.push(
      "",
      u.applies
        ? `Underestimation penalty (Fourth Schedule paragraph 20, ${u.test === "over-1-million" ? "80% test" : "90% and basic amount test"}): 20% of ${zar(u.tax_base)} less what was paid by the year end (${zar(u.paid_by_year_end)}) = ${zar(u.gross)}, reduced by ${zar(u.reduction)} = ${zar(u.penalty)}`
        : "Underestimation penalty (paragraph 20): none.",
      q.applies ? `Interest on underpayment (s89quat(2)): ${zar(q.shortfall)} from ${q.from} to ${q.to} (${q.days} days) = ${zar(q.interest)}` : "Interest on underpayment (s89quat(2)): none.",
      `Key dates: first period pay by ${r.key_dates.first_pay_by}; second period pay by ${r.key_dates.second_pay_by}; second estimate by ${r.key_dates.second_estimate_deadline}; effective date ${r.key_dates.effective_date}.`,
      "",
      ...r.notes.map((n) => `Note: ${n}`),
      "",
      `Calculator: ${r.page_url}`,
      `SARS interest rates: ${r.rates_url}`,
      ...creditFooter(sources, pageUrl, warnings),
    );
    const seg = (x: { from: string; to: string; days: number; rate: number; interest: number }) => ({ from: x.from, to: x.to, days: x.days, rate: x.rate, interest: x.interest });
    return ok(lines.join("\n"), {
      yearOfAssessment: r.year_of_assessment,
      period: { start: r.period.start, end: r.period.end },
      total: r.total,
      penalties: r.penalties,
      interest: r.interest,
      taxableIncome: r.taxable_income,
      normalTax: r.normal_tax,
      periods: r.periods.map((p) => ({
        period: p.period,
        periodEnds: p.period_ends,
        payBy: p.pay_by,
        due: p.due,
        paidOnTime: p.paid_on_time,
        unpaid: p.unpaid,
        latePaymentPenalty: p.late_payment_penalty,
        interest: p.interest,
        latePayments: p.late_payments.map((l) => ({ date: l.date, amount: l.amount, days: l.days, interest: l.interest, periods: l.periods.map(seg) })),
      })),
      underestimationPenalty: {
        applies: u.applies,
        test: u.test,
        estimate: u.estimate,
        shareOfIncome: u.share_of_income,
        taxOnShare: u.tax_on_share,
        taxOnBasicAmount: u.tax_on_basic_amount,
        taxBase: u.tax_base,
        paidByYearEnd: u.paid_by_year_end,
        gross: u.gross,
        reduction: u.reduction,
        penalty: u.penalty,
      },
      underpaymentInterest: { applies: q.applies, normalTax: q.normal_tax, creditAmount: q.credit_amount, shortfall: q.shortfall, from: q.from ?? null, to: q.to ?? null, days: q.days, interest: q.interest, periods: q.periods.map(seg) },
      keyDates: {
        firstPeriodEnds: r.key_dates.first_period_ends,
        firstPayBy: r.key_dates.first_pay_by,
        secondPeriodEnds: r.key_dates.second_period_ends,
        secondPayBy: r.key_dates.second_pay_by,
        secondEstimateDeadline: r.key_dates.second_estimate_deadline,
        effectiveDate: r.key_dates.effective_date,
      },
      notes: r.notes,
      ratesUrl: r.rates_url,
      ...creditFields(sources, pageUrl, warnings),
    });
  });
}

/* ---- Canada (CRA) ---- */

const CraQuarterSchema = z.object({
  quarter: z.string(),
  effectiveFrom: z.string(),
  effectiveTo: z.string(),
  overdueTaxes: z.number().describe("Rate on overdue taxes, CPP contributions and EI premiums; also the instalment interest rate (compounded daily)."),
  overpaymentNonCorporate: z.number(),
  overpaymentCorporate: z.number(),
  taxableBenefit: z.number().describe("Rate for taxable benefits on employee and shareholder loans."),
  pertinentLoans: z.number().describe("Rate for corporate pertinent loans or indebtedness (PLOI)."),
  sourceUrl: z.string(),
  retrievedAt: z.string(),
});

const CraRatesOutput = z.object({
  quarters: z.array(CraQuarterSchema),
  latestQuarter: z.string().describe("The latest quarter the CRA has published; later quarters are not projected."),
  yearsAvailable: z.array(z.number()),
  rules: z.array(RuleSchema),
  notes: z.string().nullable(),
  lastVerified: z.string(),
  calculatorUrl: z.string(),
  ...CREDIT,
});

const CraRowSchema = z.object({ from: z.string(), to: z.string(), due: z.number(), paid: z.number(), balance: z.number(), days: z.number(), rate: z.number(), interest: z.number(), quarter: z.string().nullable() });

const CraInstalmentOutput = z.object({
  taxYear: z.number(),
  method: z.string(),
  complete: z.boolean().describe("false when the CRA has not published the rate for every day to the balance-due day (interest is then computed to computedThrough)."),
  computedThrough: z.string(),
  balanceDueDay: z.string(),
  total: z.number().describe("CAD: instalment interest, instalment penalty and interest on the balance owing."),
  instalmentInterest: z.number(),
  instalmentPenalty: z.number(),
  balanceOwingInterest: z.number(),
  outcome: z.string().describe("not-required, no-reminder, paid-on-time, under-minimum or interest."),
  outcomeText: z.string(),
  instalmentsRequired: z.boolean(),
  requirementText: z.string(),
  threshold: z.number(),
  option: z.string().describe("current-year, prior-year or no-calculation: the option with the least interest."),
  optionLabel: z.string(),
  interestA: z.number(),
  creditB: z.number(),
  netInterest: z.number(),
  penaltyThreshold: z.number(),
  instalments: z.array(z.object({ number: z.number(), dueDate: z.string(), payableBy: z.string(), required: z.number() })),
  options: z.array(z.object({ option: z.string(), amounts: z.array(z.number()), total: z.number(), interestIfNoPayments: z.number() })),
  runningBalance: z.array(CraRowSchema),
  balanceOwing: z.object({ amount: z.number(), paidOn: z.string(), interest: z.number(), periods: z.array(CraRowSchema) }).nullable(),
  ignoredPayments: z.array(z.object({ date: z.string(), amount: z.number() })),
  notes: z.array(z.string()),
  ratesUrl: z.string(),
  ...CREDIT,
});

export interface CraRatesArgs {
  year?: number;
  from?: string;
  to?: string;
}

export async function craInterestRates(client: CalcBlocClient, args: CraRatesArgs): Promise<ToolResult> {
  return guarded(async () => {
    let r: CraInterestRatesResponse;
    try {
      r = await client.craInterestRates(setArgs(args, ["year", "from", "to"]));
    } catch (e) {
      needsApi115(e, "The CRA prescribed interest rate table");
    }
    const warnings: string[] = [];
    const pageUrl = r.attribution?.url ?? r.page_url;
    const quarters = r.quarters.map((q) => ({
      quarter: q.quarter,
      effectiveFrom: q.effective_from,
      effectiveTo: q.effective_to,
      overdueTaxes: q.overdue_taxes,
      overpaymentNonCorporate: q.overpayment_non_corporate,
      overpaymentCorporate: q.overpayment_corporate,
      taxableBenefit: q.taxable_benefit,
      pertinentLoans: q.pertinent_loans,
      sourceUrl: q.source_url,
      retrievedAt: q.retrieved_at,
    }));
    if (!quarters.length) warnings.push(`No quarters stored for that period (latest published quarter: ${r.latest_quarter})${r.years_available?.length ? `; years: ${r.years_available.join(", ")}` : ""}.`);
    const sources = capSources(
      uniqueSources([apiSource(r.source), ...Object.values(r.rules ?? {}).map(apiSource), ...quarters.map((q) => ({ url: q.sourceUrl, title: `CRA prescribed interest rates, ${q.quarter}`, retrievedAt: q.retrievedAt }))]),
      pageUrl,
      warnings,
    );
    const lines = [
      `CRA prescribed interest rates${args.year !== undefined ? ` for ${args.year}` : ""} (Canada)`,
      `Latest published quarter: ${r.latest_quarter}. The overdue taxes rate is also the instalment interest rate and is compounded daily. Nothing is projected.`,
      "",
      "Quarter | Overdue taxes | Overpayment (non-corporate) | Overpayment (corporate) | Taxable benefit | Pertinent loans (PLOI)",
      ...[...quarters].reverse().map((q) => `${q.quarter} (${q.effectiveFrom} to ${q.effectiveTo}) | ${pct(q.overdueTaxes)} | ${pct(q.overpaymentNonCorporate)} | ${pct(q.overpaymentCorporate)} | ${pct(q.taxableBenefit)} | ${pct(q.pertinentLoans)}`),
    ];
    if (r.notes) lines.push("", r.notes);
    lines.push("", `Last verified: ${r.last_verified}`, `Page: ${r.page_url}`, ...(r.calculator_url ? [`Instalment interest calculator: ${r.calculator_url}`] : []), ...creditFooter(sources, pageUrl, warnings));
    return ok(lines.join("\n"), {
      quarters,
      latestQuarter: r.latest_quarter,
      yearsAvailable: r.years_available ?? [],
      rules: ruleList(r.rules),
      notes: r.notes ?? null,
      lastVerified: r.last_verified,
      calculatorUrl: r.calculator_url ?? pageUrl,
      ...creditFields(sources, pageUrl, warnings),
    });
  });
}

export interface CraInstalmentArgs {
  year?: number;
  quebec?: boolean;
  net_tax_owing: number;
  cpp_ei?: number;
  prior_net_tax_owing: number;
  prior_cpp_ei?: number;
  second_prior_net_tax_owing: number;
  second_prior_cpp_ei?: number;
  received_reminder?: boolean;
  payments?: { date: string; amount: number }[];
  balance_owing?: number;
  balance_paid_on?: string;
}

export async function craInstalmentInterest(client: CalcBlocClient, args: CraInstalmentArgs): Promise<ToolResult> {
  return guarded(async () => {
    if ((args.balance_owing ?? 0) > 0 && !args.balance_paid_on) throw new ToolInputError("balance_owing needs balance_paid_on.");
    const params = setArgs(args, [
      "year",
      "quebec",
      "net_tax_owing",
      "cpp_ei",
      "prior_net_tax_owing",
      "prior_cpp_ei",
      "second_prior_net_tax_owing",
      "second_prior_cpp_ei",
      "received_reminder",
      "balance_owing",
      "balance_paid_on",
    ]);
    paymentParams(params, args.payments);
    let r: CanadaInstalmentInterestResponse;
    try {
      r = await client.canadaInstalmentInterest(params);
    } catch (e) {
      needsApi115(e, "The Canada instalment interest calculation");
    }
    const warnings: string[] = [];
    const pageUrl = r.attribution?.url ?? r.page_url;
    const sources = capSources(uniqueSources(r.sources.map(apiSource)), pageUrl, warnings);
    if (!r.complete) warnings.push(`Interest is computed to ${r.computed_through}, the last day with a published CRA rate; the rest of the period to ${r.balance_due_day} is added when the CRA publishes the next quarter.`);
    if (r.ignored_payments.length) warnings.push(`Payments not counted (after the balance-due day or the last published rate): ${r.ignored_payments.map((p) => `${p.date} (${money(p.amount, "CAD")})`).join(", ")}.`);
    const cad = (n: number) => money(n, "CAD");
    const row = (x: { from: string; to: string; due: number; paid: number; balance: number; days: number; rate: number; interest: number; quarter: string | null }) =>
      `- ${x.from} to ${x.to}${x.due ? `, due ${cad(x.due)}` : ""}${x.paid ? `, paid ${cad(x.paid)}` : ""}: balance ${cad(x.balance)} × ${x.days} days at ${pct(x.rate)} = ${cad(x.interest)}`;
    const lines = [
      `Canada instalment interest, tax year ${r.tax_year}: ${cad(r.total)}`,
      r.outcome_text,
      r.requirement_text,
      `Instalment interest ${cad(r.instalment_interest)}, instalment penalty ${cad(r.instalment_penalty)}, interest on the balance owing ${cad(r.balance_owing_interest)}.`,
      `Option used: ${r.option_label} (the one with the least interest). A (interest on the required instalments) ${cad(r.interest_a)} − B (credit for payments) ${cad(r.credit_b)} = ${cad(r.net_interest)}; balance-due day ${r.balance_due_day}.`,
      "",
      "Required instalments:",
      ...r.instalments.map((i) => `- ${i.number}. Due ${i.due_date}${i.payable_by !== i.due_date ? ` (payable by ${i.payable_by})` : ""}: ${cad(i.required)}`),
      "",
      `Running balance (${r.method}):`,
      ...r.running_balance.map(row),
    ];
    if (r.balance_owing) lines.push("", `Balance owing ${cad(r.balance_owing.amount)} paid ${r.balance_owing.paid_on}: interest ${cad(r.balance_owing.interest)}`, ...r.balance_owing.periods.map(row));
    lines.push("", ...r.notes.map((n) => `Note: ${n}`), "", `Calculator: ${r.page_url}`, `CRA interest rates: ${r.rates_url}`, ...creditFooter(sources, pageUrl, warnings));
    const rowOut = (x: { from: string; to: string; due: number; paid: number; balance: number; days: number; rate: number; interest: number; quarter: string | null }) => ({
      from: x.from,
      to: x.to,
      due: x.due,
      paid: x.paid,
      balance: x.balance,
      days: x.days,
      rate: x.rate,
      interest: x.interest,
      quarter: x.quarter,
    });
    return ok(lines.join("\n"), {
      taxYear: r.tax_year,
      method: r.method,
      complete: r.complete,
      computedThrough: r.computed_through,
      balanceDueDay: r.balance_due_day,
      total: r.total,
      instalmentInterest: r.instalment_interest,
      instalmentPenalty: r.instalment_penalty,
      balanceOwingInterest: r.balance_owing_interest,
      outcome: r.outcome,
      outcomeText: r.outcome_text,
      instalmentsRequired: r.instalments_required,
      requirementText: r.requirement_text,
      threshold: r.threshold,
      option: r.option,
      optionLabel: r.option_label,
      interestA: r.interest_a,
      creditB: r.credit_b,
      netInterest: r.net_interest,
      penaltyThreshold: r.penalty_threshold,
      instalments: r.instalments.map((i) => ({ number: i.number, dueDate: i.due_date, payableBy: i.payable_by, required: i.required })),
      options: r.options.map((o) => ({ option: o.option, amounts: o.amounts, total: o.total, interestIfNoPayments: o.interest_if_no_payments })),
      runningBalance: r.running_balance.map(rowOut),
      balanceOwing: r.balance_owing ? { amount: r.balance_owing.amount, paidOn: r.balance_owing.paid_on, interest: r.balance_owing.interest, periods: r.balance_owing.periods.map(rowOut) } : null,
      ignoredPayments: r.ignored_payments.map((p) => ({ date: p.date, amount: p.amount })),
      notes: r.notes,
      ratesUrl: r.rates_url,
      ...creditFields(sources, pageUrl, warnings),
    });
  });
}

/* ---- Australia (ATO) ---- */

const ATO_CHARGE_LABEL: Record<string, string> = { gic: "general interest charge (GIC)", sic: "shortfall interest charge (SIC)" };

const AtoQuarterSchema = z.object({
  charge: z.string().describe("gic or sic."),
  quarter: z.string(),
  label: z.string(),
  incomeYear: z.string(),
  effectiveFrom: z.string(),
  effectiveTo: z.string(),
  annualRate: z.number(),
  dailyRate: z.number().describe("The daily rate as the ATO publishes it (not recomputed), as a decimal."),
  annualRatePublished: z.string(),
  dailyRatePublished: z.string(),
  sourceUrl: z.string(),
  retrievedAt: z.string(),
});

const AtoRatesOutput = z.object({
  quarters: z.array(AtoQuarterSchema),
  latestQuarter: z.string().describe("The latest quarter the ATO has published; later quarters are not projected."),
  incomeYearsAvailable: z.array(z.string()),
  rules: z.array(RuleSchema),
  pageLastUpdated: z.string().nullable(),
  lastVerified: z.string(),
  calculatorUrl: z.string(),
  ...CREDIT,
});

const AtoChargeOutput = z.object({
  charge: z.string().describe("gic or sic."),
  amount: z.number().describe("AUD."),
  dueDate: z.string(),
  endDate: z.string(),
  lastDayCharged: z.string().nullable(),
  days: z.number(),
  interest: z.number().describe("AUD: the charge."),
  paymentsTotal: z.number(),
  overpaid: z.number(),
  balance: z.number(),
  periods: z.array(
    z.object({
      quarter: z.string(),
      label: z.string(),
      from: z.string(),
      to: z.string(),
      days: z.number(),
      annualRate: z.number(),
      dailyRate: z.number(),
      openingBalance: z.number(),
      payments: z.number(),
      charge: z.number(),
      closingBalance: z.number(),
    }),
  ),
  method: z.string(),
  notes: z.array(z.string()),
  ratesUrl: z.string(),
  ...CREDIT,
});

export interface AtoRatesArgs {
  charge?: "gic" | "sic";
  income_year?: string;
  from?: string;
  to?: string;
}

export async function atoInterestRates(client: CalcBlocClient, args: AtoRatesArgs): Promise<ToolResult> {
  return guarded(async () => {
    let r: AtoInterestRatesResponse;
    try {
      r = await client.atoInterestRates(setArgs(args, ["charge", "income_year", "from", "to"]));
    } catch (e) {
      needsApi115(e, "The ATO interest charge rate table");
    }
    const warnings: string[] = [];
    const pageUrl = r.attribution?.url ?? r.page_url;
    const quarters = r.quarters.map((q) => ({
      charge: q.charge,
      quarter: q.quarter,
      label: q.label,
      incomeYear: q.income_year,
      effectiveFrom: q.effective_from,
      effectiveTo: q.effective_to,
      annualRate: q.annual_rate,
      dailyRate: q.daily_rate,
      annualRatePublished: q.annual_rate_published,
      dailyRatePublished: q.daily_rate_published,
      sourceUrl: q.source_url,
      retrievedAt: q.retrieved_at,
    }));
    if (!quarters.length) warnings.push(`No quarters stored for that period (latest published quarter: ${r.latest_quarter}).`);
    const sources = capSources(uniqueSources([...r.sources.map(apiSource), ...Object.values(r.rules ?? {}).map(apiSource)]), pageUrl, warnings);
    const lines = [
      `ATO general interest charge (GIC) and shortfall interest charge (SIC) rates${args.income_year ? ` for the ${args.income_year} income year` : ""} (Australia)`,
      `Latest published quarter: ${r.latest_quarter}. Both charges compound daily at the daily rate the ATO publishes; GIC is the base interest rate plus 7 percentage points, SIC plus 3. Nothing is projected.`,
    ];
    for (const c of ["gic", "sic"]) {
      const list = quarters.filter((q) => q.charge === c);
      if (!list.length) continue;
      lines.push("", `${ATO_CHARGE_LABEL[c]}:`, "Quarter | Annual rate | Daily rate", ...[...list].reverse().map((q) => `${q.quarter} (${q.label}) | ${q.annualRatePublished} | ${q.dailyRatePublished}`));
    }
    lines.push(
      "",
      `Last verified: ${r.last_verified}${r.page_last_updated ? ` (ATO pages last updated ${r.page_last_updated})` : ""}`,
      `Page: ${r.page_url}`,
      ...(r.calculator_url ? [`ATO interest calculator: ${r.calculator_url}`] : []),
      ...creditFooter(sources, pageUrl, warnings),
    );
    return ok(lines.join("\n"), {
      quarters,
      latestQuarter: r.latest_quarter,
      incomeYearsAvailable: r.income_years_available ?? [],
      rules: ruleList(r.rules),
      pageLastUpdated: r.page_last_updated ?? null,
      lastVerified: r.last_verified,
      calculatorUrl: r.calculator_url ?? pageUrl,
      ...creditFields(sources, pageUrl, warnings),
    });
  });
}

export interface AtoChargeArgs {
  charge?: "gic" | "sic";
  amount: number;
  due_date: string;
  end_date: string;
  payments?: { date: string; amount: number }[];
}

export async function atoInterestCharge(client: CalcBlocClient, args: AtoChargeArgs): Promise<ToolResult> {
  return guarded(async () => {
    if (args.charge === "sic" && args.payments?.length) throw new ToolInputError("Part-payments apply to the general interest charge (gic) only.");
    const params = setArgs(args, ["charge", "amount", "due_date", "end_date"]);
    paymentParams(params, args.payments);
    let r: AtoInterestChargeResponse;
    try {
      r = await client.atoInterestCharge(params);
    } catch (e) {
      needsApi115(e, "The ATO interest charge calculation");
    }
    const warnings: string[] = [];
    const pageUrl = r.attribution?.url ?? r.page_url;
    const sources = capSources(uniqueSources(r.sources.map(apiSource)), pageUrl, warnings);
    const aud = (n: number) => money(n, "AUD");
    const lines = [
      `ATO ${ATO_CHARGE_LABEL[r.charge] ?? r.charge} on ${aud(r.amount)} from ${r.due_date}${r.last_day_charged ? ` to ${r.last_day_charged}` : ""} (${r.days} days): ${aud(r.interest)}`,
      `Balance ${aud(r.balance)}${r.payments_total > 0 ? ` after part-payments of ${aud(r.payments_total)}` : ""}${r.overpaid > 0 ? `; overpaid ${aud(r.overpaid)}` : ""}.`,
      r.method,
      "",
      "By quarter:",
      ...r.periods.map(
        (p) =>
          `- ${p.quarter} (${p.label}), ${p.from} to ${p.to}, ${p.days} days at ${pct(p.annual_rate)} a year (${pct(p.daily_rate, 8)} a day): opening ${aud(p.opening_balance)}${p.payments ? `, paid ${aud(p.payments)}` : ""}, charge ${aud(p.charge)}, closing ${aud(p.closing_balance)}`,
      ),
      "",
      ...r.notes.map((n) => `Note: ${n}`),
      "",
      `Calculator: ${r.page_url}`,
      `ATO interest rates: ${r.rates_url}`,
      ...creditFooter(sources, pageUrl, warnings),
    ];
    return ok(lines.join("\n"), {
      charge: r.charge,
      amount: r.amount,
      dueDate: r.due_date,
      endDate: r.end_date,
      lastDayCharged: r.last_day_charged,
      days: r.days,
      interest: r.interest,
      paymentsTotal: r.payments_total,
      overpaid: r.overpaid,
      balance: r.balance,
      periods: r.periods.map((p) => ({
        quarter: p.quarter,
        label: p.label,
        from: p.from,
        to: p.to,
        days: p.days,
        annualRate: p.annual_rate,
        dailyRate: p.daily_rate,
        openingBalance: p.opening_balance,
        payments: p.payments,
        charge: p.charge,
        closingBalance: p.closing_balance,
      })),
      method: r.method,
      notes: r.notes,
      ratesUrl: r.rates_url,
      ...creditFields(sources, pageUrl, warnings),
    });
  });
}

/* ------------------------- API 1.16: tax interest (Netherlands, Germany, Ireland, Japan, Spain, Italy) ------------------------- */

/** A 404 from an API older than 1.16 becomes a plain answer. */
function needsApi116(e: unknown, what: string): never {
  if (e instanceof CalcBlocApiError && e.status === 404 && e.code === "not_found") throw new ToolInputError(`${what} is not offered by the CalcBloc API in use (it needs API 1.16 or later).`);
  throw e;
}

const RuleWithNotesSchema = RuleSchema.extend({ notes: z.string().nullable() });

/** Like ruleList(), with the notes some rules carry. */
function ruleNotesList(rules: Record<string, (ApiSourceRef & { notes?: string }) | undefined> | undefined) {
  return Object.entries(rules ?? {})
    .filter((e): e is [string, ApiSourceRef & { notes?: string }] => !!e[1])
    .map(([id, r]) => ({ id, title: r.title, url: r.url, quote: r.quote ?? null, notes: r.notes ?? null }));
}

const eur = (n: number) => money(n, "EUR");

/* ---- Netherlands (Belastingdienst) ---- */

const BR_TABLE_LABEL: Record<string, string> = {
  general: "Belastingrente, all taxes except corporate tax and allowances",
  corporate: "Belastingrente, corporate tax (vennootschapsbelasting)",
  collection: "Invorderingsrente charged on late payment",
  "collection-refund": "Invorderingsrente paid on late refunds",
};

const BelastingrentePeriodSchema = z.object({
  table: z.string().describe("general, corporate, collection or collection-refund."),
  effectiveFrom: z.string(),
  effectiveTo: z.string().nullable().describe("null: in force until changed."),
  rate: z.number().describe("Annual percentage as a decimal (0.05 = 5%)."),
  previousRate: z.number().nullable().describe("Corporate tax from 2022: the higher percentage applied before the Hoge Raad ruling of 16 January 2026."),
  publishedPeriod: z.string().describe("The period as printed on belastingdienst.nl."),
  publishedRate: z.string().describe("The percentage as printed."),
  sourceUrl: z.string(),
  retrievedAt: z.string(),
});

const BelastingrenteRatesOutput = z.object({
  periods: z.array(BelastingrentePeriodSchema),
  current: z.object({ effectiveFrom: z.string(), belastingrente: z.number(), belastingrenteCorporate: z.number(), invorderingsrente: z.number(), invorderingsrenteRefund: z.number() }).describe("The latest percentages of the four tables."),
  yearsAvailable: z.array(z.number()),
  publishedThrough: z.string().nullable(),
  hogeRaad: z
    .object({ ecli: z.string(), date: z.string(), rulingUrl: z.string(), title: z.string(), url: z.string(), quote: z.string().nullable() })
    .nullable()
    .describe("The Hoge Raad ruling on the corporate tax percentage, with the Belastingdienst's statement on it."),
  collectionThreshold: z.number().nullable().describe("EUR: invorderingsrente of this amount or less on the only or last payment is not charged."),
  rules: z.array(RuleSchema),
  pageModified: z.string().nullable(),
  lastVerified: z.string(),
  calculatorUrl: z.string(),
  ...CREDIT,
});

const BelastingrenteOutput = z.object({
  tax: z.string().describe("income (inkomstenbelasting) or corporate (vennootschapsbelasting)."),
  taxYear: z.number(),
  assessment: z.string().describe("final, provisional or additional."),
  basis: z.string().describe("return, request or inspector."),
  amount: z.number().describe("EUR: tax to pay on the assessment."),
  assessmentDate: z.string(),
  receivedDate: z.string().nullable(),
  charged: z.boolean(),
  outcome: z.string().describe("charged, none-return-on-time or none-request-on-time."),
  reason: z.string(),
  interestFrom: z.string().nullable(),
  interestTo: z.string().nullable(),
  endRule: z.string().nullable().describe("six-weeks, one-month, 19-weeks, 14-weeks or 12-weeks; null when none is charged."),
  days: z.number().describe("Days counted 30 a month, 360 a year."),
  interest: z.number().describe("EUR, whole euros (each rate period rounded down)."),
  periods: z.array(z.object({ from: z.string(), to: z.string(), days: z.number(), rate: z.number(), interest: z.number(), publishedPeriod: z.string(), publishedRate: z.string() })),
  method: z.string(),
  notes: z.array(z.string()),
  ratesUrl: z.string(),
  ...CREDIT,
});

export interface BelastingrenteRatesArgs {
  table?: "general" | "corporate" | "collection" | "collection-refund";
  year?: number;
  from?: string;
  to?: string;
}

export async function belastingrenteRates(client: CalcBlocClient, args: BelastingrenteRatesArgs): Promise<ToolResult> {
  return guarded(async () => {
    let r: BelastingrenteRatesResponse;
    try {
      r = await client.belastingrenteRates(setArgs(args, ["table", "year", "from", "to"]));
    } catch (e) {
      needsApi116(e, "The Belastingdienst interest percentage table");
    }
    const warnings: string[] = [];
    const pageUrl = r.attribution?.url ?? r.page_url;
    const periods = r.periods.map((p) => ({
      table: p.table,
      effectiveFrom: p.effective_from,
      effectiveTo: p.effective_to,
      rate: p.rate,
      previousRate: p.previous_rate ?? null,
      publishedPeriod: p.published_period,
      publishedRate: p.published_rate,
      sourceUrl: p.source_url,
      retrievedAt: p.retrieved_at,
    }));
    if (!periods.length) warnings.push(`No percentages stored for that period. Years: ${r.years_available.join(", ")}.`);
    const hr = r.hoge_raad;
    const sources = capSources(
      uniqueSources([apiSource(r.source), ...Object.values(r.rules ?? {}).map(apiSource), ...(hr ? [{ url: hr.url, title: hr.title, retrievedAt: hr.retrieved_at }] : []), ...periods.map((p) => ({ url: p.sourceUrl, retrievedAt: p.retrievedAt }))]),
      pageUrl,
      warnings,
    );
    const c = r.current;
    const scope = [args.year ? `${args.year}` : "", args.from || args.to ? `${args.from ?? "start"} to ${args.to ?? "latest"}` : ""].filter(Boolean).join(", ");
    const lines = [
      `Belastingdienst tax interest (belastingrente) and collection interest (invorderingsrente) percentages (Netherlands)${scope ? `, ${scope}` : ""}`,
      `Current from ${c.effective_from}: belastingrente ${pct(c.belastingrente)} (corporate tax ${pct(c.belastingrente_corporate)}), invorderingsrente ${pct(c.invorderingsrente)} charged and ${pct(c.invorderingsrente_refund)} paid on refunds. Simple interest; nothing is projected.`,
    ];
    for (const t of Object.keys(BR_TABLE_LABEL)) {
      const list = r.periods.filter((p) => p.table === t);
      if (!list.length) continue;
      lines.push(
        "",
        `${BR_TABLE_LABEL[t]}:`,
        "Period | Rate | As printed",
        ...[...list].reverse().map((p) => `${spanText(p.effective_from, p.effective_to)} | ${pct(p.rate)}${p.previous_rate !== null && p.previous_rate !== undefined ? ` (${pct(p.previous_rate)} before the Hoge Raad ruling)` : ""} | ${p.published_rate} (${p.published_period})`),
      );
    }
    if (hr) lines.push("", `Hoge Raad ${hr.date} (${hr.ecli}): corporate tax belastingrente at the general percentage. Ruling: ${hr.ruling_url}`);
    lines.push("", `Last verified: ${r.last_verified}`, `Page: ${r.page_url}`, ...(r.calculator_url ? [`Belastingrente calculator: ${r.calculator_url}`] : []), ...creditFooter(sources, pageUrl, warnings));
    return ok(lines.join("\n"), {
      periods,
      current: { effectiveFrom: c.effective_from, belastingrente: c.belastingrente, belastingrenteCorporate: c.belastingrente_corporate, invorderingsrente: c.invorderingsrente, invorderingsrenteRefund: c.invorderingsrente_refund },
      yearsAvailable: r.years_available,
      publishedThrough: r.published_through ?? null,
      hogeRaad: hr ? { ecli: hr.ecli, date: hr.date, rulingUrl: hr.ruling_url, title: hr.title, url: hr.url, quote: hr.quote ?? null } : null,
      collectionThreshold: r.rules?.collection_threshold?.amount ?? null,
      rules: ruleList(r.rules),
      pageModified: r.page_modified ?? null,
      lastVerified: r.last_verified,
      calculatorUrl: r.calculator_url ?? pageUrl,
      ...creditFields(sources, pageUrl, warnings),
    });
  });
}

export interface BelastingrenteArgs {
  tax?: "income" | "corporate";
  tax_year?: number;
  assessment?: "final" | "provisional" | "additional";
  basis?: "return" | "request" | "inspector";
  amount: number;
  assessment_date: string;
  received_date?: string;
}

const NL_TAX_LABEL: Record<string, string> = { income: "income tax (inkomstenbelasting)", corporate: "corporate tax (vennootschapsbelasting)" };
const NL_ASSESSMENT_LABEL: Record<string, string> = { final: "final assessment (aanslag)", provisional: "provisional assessment (voorlopige aanslag)", additional: "additional assessment (navorderingsaanslag)" };

export async function belastingrente(client: CalcBlocClient, args: BelastingrenteArgs): Promise<ToolResult> {
  return guarded(async () => {
    if ((args.basis === "return" || args.basis === "request") && args.received_date === undefined) throw new ToolInputError(`basis ${args.basis} needs received_date (the date the ${args.basis} was received).`);
    let r: BelastingrenteResponse;
    try {
      r = await client.belastingrente(setArgs(args, ["tax", "tax_year", "assessment", "basis", "amount", "assessment_date", "received_date"]));
    } catch (e) {
      needsApi116(e, "The belastingrente calculation");
    }
    const warnings: string[] = [];
    const pageUrl = r.attribution?.url ?? r.page_url;
    const sources = capSources(uniqueSources(r.sources.map(apiSource)), pageUrl, warnings);
    const lines = [
      `Belastingrente (Netherlands) on ${NL_TAX_LABEL[r.tax] ?? r.tax}, ${NL_ASSESSMENT_LABEL[r.assessment] ?? r.assessment}, tax year ${r.tax_year}: ${eur(r.interest)}`,
      `Tax to pay ${eur(r.amount)}, assessment dated ${r.assessment_date}${r.received_date ? `, ${r.basis === "request" ? "request" : "return"} received ${r.received_date}` : ""}. ${r.reason}`,
    ];
    if (r.charged) {
      lines.push(
        "",
        `Interest from ${r.interest_from} to ${r.interest_to} (${r.days} days, 30 a month and 360 a year):`,
        ...r.periods.map((p) => `- ${p.from} to ${p.to}: ${eur(r.amount)} × ${p.days} days ÷ 360 × ${pct(p.rate)} = ${eur(p.interest)} (rounded down to whole euros)`),
      );
    }
    lines.push("", r.method, "", ...r.notes.map((n) => `Note: ${n}`), "", `Calculator: ${r.page_url}`, `Belastingrente percentages: ${r.rates_url}`, ...creditFooter(sources, pageUrl, warnings));
    return ok(lines.join("\n"), {
      tax: r.tax,
      taxYear: r.tax_year,
      assessment: r.assessment,
      basis: r.basis,
      amount: r.amount,
      assessmentDate: r.assessment_date,
      receivedDate: r.received_date,
      charged: r.charged,
      outcome: r.outcome,
      reason: r.reason,
      interestFrom: r.interest_from,
      interestTo: r.interest_to,
      endRule: r.end_rule,
      days: r.days,
      interest: r.interest,
      periods: r.periods.map((p) => ({ from: p.from, to: p.to, days: p.days, rate: p.rate, interest: p.interest, publishedPeriod: p.published_period, publishedRate: p.published_rate })),
      method: r.method,
      notes: r.notes,
      ratesUrl: r.rates_url,
      ...creditFields(sources, pageUrl, warnings),
    });
  });
}

/* ---- Germany (Abgabenordnung) ---- */

const DeRangeSchema = z.object({
  effectiveFrom: z.string().nullable().describe("null: the provision gives no start date."),
  effectiveTo: z.string().nullable().describe("null: in force until changed."),
  monthlyRate: z.number().describe("Rate per full month, as a decimal (0.0015 = 0.15%)."),
  published: z.string().describe("The rate as printed in the law."),
  provision: z.string(),
  sourceUrl: z.string(),
  retrievedAt: z.string(),
});

const GermanyRatesOutput = z.object({
  ranges: z.array(DeRangeSchema).describe("Interest after an assessment (§ 233a with § 238(1a) AO)."),
  current: z.object({ date: z.string(), effectiveFrom: z.string().nullable(), effectiveTo: z.string().nullable(), monthlyRate: z.number(), published: z.string(), provision: z.string().nullable() }).describe("The § 233a rate in force on date."),
  generalInterest: z
    .object({ provision: z.string(), monthlyRate: z.number(), published: z.string(), appliesTo: z.array(z.object({ provision: z.string(), name: z.string() })) })
    .nullable()
    .describe("§ 238(1) AO: 0.5% a month for deferral, evasion, litigation and suspension interest (§§ 234–237)."),
  latePaymentSurcharge: z.object({
    provision: z.string(),
    monthlyRate: z.number(),
    published: z.string(),
    per: z.string(),
    roundDownTo: z.number().describe("EUR: the arrears are rounded down to a multiple of this."),
    graceDays: z.number(),
    graceExcludes: z.array(z.string()),
    effectiveFrom: z.string(),
  }),
  interestStart: z.array(z.object({ taxYear: z.number(), months: z.number(), start: z.string(), agricultureMonths: z.number(), agricultureStart: z.string(), sourceUrl: z.string(), retrievedAt: z.string() })),
  yearsAvailable: z.array(z.number()),
  rules: z.array(RuleWithNotesSchema),
  notes: z.string().nullable(),
  lastVerified: z.string(),
  calculatorUrl: z.string(),
  ...CREDIT,
});

const GermanyLatePaymentOutput = z.object({
  type: z.string().describe("interest (§ 233a AO) or surcharge (§ 240 AO)."),
  amount: z.number().describe("EUR."),
  amountRounded: z.number().describe("EUR, rounded down to a multiple of 50 euros."),
  total: z.number().describe("EUR: the interest set (whole euros) or the surcharge."),
  interest: z
    .object({
      taxYear: z.number(),
      direction: z.string().describe("payable (Nachzahlungszinsen) or refund (Erstattungszinsen)."),
      agriculture: z.boolean(),
      interestStart: z.string(),
      graceMonths: z.number(),
      paidOn: z.string().nullable(),
      interestFrom: z.string(),
      notifiedOn: z.string(),
      fullMonths: z.number(),
      lastInterestDay: z.string().nullable(),
      parts: z.array(z.object({ from: z.string(), to: z.string(), interestDays: z.number(), monthlyRate: z.number(), provision: z.string(), interest: z.number() })),
      interestExact: z.number(),
      belowMinimum: z.boolean().describe("true when the interest is under 10 euros and not set."),
    })
    .nullable()
    .describe("type=interest only."),
  surcharge: z
    .object({
      paymentMethod: z.string(),
      dueDate: z.string(),
      effectiveDueDate: z.string(),
      paidOn: z.string(),
      deemedPaidOn: z.string(),
      daysLate: z.number(),
      graceAvailable: z.boolean(),
      withinGrace: z.boolean(),
      months: z.number().describe("Started months of late payment."),
      monthlyRate: z.number(),
      periods: z.array(z.object({ month: z.number(), from: z.string(), to: z.string() })),
    })
    .nullable()
    .describe("type=surcharge only."),
  method: z.string(),
  notes: z.array(z.string()),
  ratesUrl: z.string(),
  ...CREDIT,
});

export interface GermanyRatesArgs {
  tax_year?: number;
  date?: string;
}

export async function germanyTaxInterestRates(client: CalcBlocClient, args: GermanyRatesArgs): Promise<ToolResult> {
  return guarded(async () => {
    let r: GermanyTaxInterestRatesResponse;
    try {
      r = await client.germanyTaxInterestRates(setArgs(args, ["tax_year", "date"]));
    } catch (e) {
      needsApi116(e, "The German tax interest rate table");
    }
    const warnings: string[] = [];
    const pageUrl = r.attribution?.url ?? r.page_url;
    const g = r.general_interest;
    const s = r.late_payment_surcharge;
    const sources = capSources(
      uniqueSources([
        apiSource(r.source),
        ...r.ranges.map((x) => ({ url: x.source_url, retrievedAt: x.retrieved_at })),
        ...(g ? [apiSource(g.source)] : []),
        apiSource(s.source),
        ...Object.values(r.rules ?? {}).map(apiSource),
        ...r.interest_start.map((x) => ({ url: x.source_url, retrievedAt: x.retrieved_at })),
      ]),
      pageUrl,
      warnings,
    );
    const c = r.current;
    const span = (from: string | null, to: string | null) => (from ? spanText(from, to) : `to ${to}`);
    const lines = [
      `German tax interest (Abgabenordnung): interest after an assessment (§ 233a with § 238(1a) AO)${args.tax_year ? `, interest start for tax year ${args.tax_year}` : ""}`,
      `On ${c.date}: ${pct(c.monthly_rate)} a month (${c.published}${c.provision ? `, ${c.provision}` : ""}), in force ${span(c.effective_from, c.effective_to)}. Per full month; rates as printed in the law, no annual rate is derived.`,
      "",
      "Period | Monthly rate | Provision",
      ...[...r.ranges].reverse().map((x) => `${span(x.effective_from, x.effective_to)} | ${pct(x.monthly_rate)} (${x.published}) | ${x.provision}`),
    ];
    if (g) lines.push("", `${g.provision}: ${pct(g.monthly_rate)} a month (${g.published}) for ${g.applies_to.map((a) => `${a.name}, ${a.provision}`).join("; ")}.`);
    lines.push(
      "",
      `Late-payment surcharge (Säumniszuschlag, ${s.provision}): ${pct(s.monthly_rate)} (${s.published}) per ${s.per} of the arrears rounded down to EUR ${s.round_down_to}; ${s.grace_days} days of grace, not for ${s.grace_excludes.join(" or ")}.`,
    );
    if (r.interest_start.length) {
      lines.push(
        "",
        "Interest after an assessment starts (§ 233a(2) AO; EGAO Art. 97 § 36):",
        "Tax year | Starts | Agriculture and forestry",
        ...r.interest_start.map((x) => `${x.tax_year} | ${x.start} (${x.months} months after the year) | ${x.agriculture_start} (${x.agriculture_months} months)`),
      );
    }
    if (r.notes) lines.push("", r.notes);
    lines.push("", `Last verified: ${r.last_verified}`, `Page: ${r.page_url}`, ...(r.calculator_url ? [`Interest and surcharge calculator: ${r.calculator_url}`] : []), ...creditFooter(sources, pageUrl, warnings));
    return ok(lines.join("\n"), {
      ranges: r.ranges.map((x) => ({ effectiveFrom: x.effective_from, effectiveTo: x.effective_to, monthlyRate: x.monthly_rate, published: x.published, provision: x.provision, sourceUrl: x.source_url, retrievedAt: x.retrieved_at })),
      current: { date: c.date, effectiveFrom: c.effective_from, effectiveTo: c.effective_to, monthlyRate: c.monthly_rate, published: c.published, provision: c.provision ?? null },
      generalInterest: g ? { provision: g.provision, monthlyRate: g.monthly_rate, published: g.published, appliesTo: g.applies_to.map((a) => ({ provision: a.provision, name: a.name })) } : null,
      latePaymentSurcharge: {
        provision: s.provision,
        monthlyRate: s.monthly_rate,
        published: s.published,
        per: s.per,
        roundDownTo: s.round_down_to,
        graceDays: s.grace_days,
        graceExcludes: s.grace_excludes,
        effectiveFrom: s.effective_from,
      },
      interestStart: r.interest_start.map((x) => ({ taxYear: x.tax_year, months: x.months, start: x.start, agricultureMonths: x.agriculture_months, agricultureStart: x.agriculture_start, sourceUrl: x.source_url, retrievedAt: x.retrieved_at })),
      yearsAvailable: r.years_available ?? [],
      rules: ruleNotesList(r.rules),
      notes: r.notes ?? null,
      lastVerified: r.last_verified,
      calculatorUrl: r.calculator_url ?? pageUrl,
      ...creditFields(sources, pageUrl, warnings),
    });
  });
}

export interface GermanyLatePaymentArgs {
  type?: "interest" | "surcharge";
  amount: number;
  tax_year?: number;
  notified_on?: string;
  direction?: "payable" | "refund";
  agriculture?: boolean;
  paid_on?: string;
  due_date?: string;
  payment_method?: "transfer" | "cash" | "cheque" | "direct_debit";
}

export async function germanyLatePayment(client: CalcBlocClient, args: GermanyLatePaymentArgs): Promise<ToolResult> {
  return guarded(async () => {
    if (args.type === "surcharge") {
      if (args.due_date === undefined) throw new ToolInputError("type surcharge needs due_date.");
      if (args.payment_method !== "direct_debit" && args.paid_on === undefined) throw new ToolInputError("type surcharge needs paid_on (unless payment_method is direct_debit).");
    } else {
      if (args.tax_year === undefined) throw new ToolInputError("type interest needs tax_year.");
      if (args.notified_on === undefined) throw new ToolInputError("type interest needs notified_on (the day the assessment was notified).");
    }
    let r: GermanyLatePaymentResponse;
    try {
      r = await client.germanyLatePayment(setArgs(args, ["type", "amount", "tax_year", "notified_on", "direction", "agriculture", "paid_on", "due_date", "payment_method"]));
    } catch (e) {
      needsApi116(e, "The German interest and late-payment surcharge calculation");
    }
    const warnings: string[] = [];
    const pageUrl = r.attribution?.url ?? r.page_url;
    const sources = capSources(uniqueSources(r.sources.map(apiSource)), pageUrl, warnings);
    const isInterest = r.type === "interest";
    const lines: string[] = [];
    if (isInterest) {
      const refund = r.direction === "refund";
      lines.push(
        `German interest after a tax assessment (${refund ? "Erstattungszinsen, on a refund" : "Nachzahlungszinsen, on extra tax"}; § 233a AO), tax year ${r.tax_year}: ${eur(r.total)}`,
        `Amount ${eur(r.amount)}, rounded down to ${eur(r.amount_rounded)}. Interest starts ${r.interest_start} (${r.grace_months} months after the tax year${r.agriculture ? ", agriculture and forestry" : ""})${r.paid_on ? `; refunded tax paid ${r.paid_on}` : ""}; the assessment was notified ${r.notified_on}: ${r.full_months} full month(s)${r.last_interest_day ? `, to ${r.last_interest_day}` : ""}.`,
        "",
        ...(r.parts ?? []).map((p) => `- ${p.from} to ${p.to}: ${eur(r.amount_rounded)} × ${pct(p.monthly_rate)} a month × ${p.interest_days} interest days ÷ 30 = ${eur(p.interest)} (${p.provision})`),
        `Interest before rounding ${eur(r.interest_exact ?? 0)}; set at ${eur(r.total)}${r.below_minimum ? " (under 10 euros: not set)" : " (whole euros, in the taxpayer's favour)"}.`,
      );
    } else {
      lines.push(
        `German late-payment surcharge (Säumniszuschlag, § 240 AO): ${eur(r.total)}`,
        `Tax ${eur(r.amount)} (rounded down to ${eur(r.amount_rounded)}) due ${r.due_date}${r.effective_due_date && r.effective_due_date !== r.due_date ? ` (moved to ${r.effective_due_date})` : ""}, paid ${r.paid_on} by ${(r.payment_method ?? "transfer").replace("_", " ")} (counts as paid ${r.deemed_paid_on}), ${r.days_late} day(s) late${r.within_grace ? ": within the three days of grace, no surcharge" : ""}.`,
        `${r.months} started month(s) × ${pct(r.monthly_rate)} of ${eur(r.amount_rounded)} = ${eur(r.total)}`,
        ...(r.periods ?? []).map((p) => `- Month ${p.month}: ${p.from} to ${p.to}`),
      );
    }
    lines.push("", r.method, "", ...r.notes.map((n) => `Note: ${n}`), "", `Calculator: ${r.page_url}`, `German tax interest rates: ${r.rates_url}`, ...creditFooter(sources, pageUrl, warnings));
    return ok(lines.join("\n"), {
      type: r.type,
      amount: r.amount,
      amountRounded: r.amount_rounded,
      total: r.total,
      interest: isInterest
        ? {
            taxYear: r.tax_year ?? 0,
            direction: r.direction ?? "payable",
            agriculture: r.agriculture ?? false,
            interestStart: r.interest_start ?? "",
            graceMonths: r.grace_months ?? 0,
            paidOn: r.paid_on ?? null,
            interestFrom: r.interest_from ?? "",
            notifiedOn: r.notified_on ?? "",
            fullMonths: r.full_months ?? 0,
            lastInterestDay: r.last_interest_day ?? null,
            parts: (r.parts ?? []).map((p) => ({ from: p.from, to: p.to, interestDays: p.interest_days, monthlyRate: p.monthly_rate, provision: p.provision, interest: p.interest })),
            interestExact: r.interest_exact ?? 0,
            belowMinimum: r.below_minimum ?? false,
          }
        : null,
      surcharge: isInterest
        ? null
        : {
            paymentMethod: r.payment_method ?? "transfer",
            dueDate: r.due_date ?? "",
            effectiveDueDate: r.effective_due_date ?? r.due_date ?? "",
            paidOn: r.paid_on ?? "",
            deemedPaidOn: r.deemed_paid_on ?? "",
            daysLate: r.days_late ?? 0,
            graceAvailable: r.grace_available ?? false,
            withinGrace: r.within_grace ?? false,
            months: r.months ?? 0,
            monthlyRate: r.monthly_rate ?? 0,
            periods: (r.periods ?? []).map((p) => ({ month: p.month, from: p.from, to: p.to })),
          },
      method: r.method,
      notes: r.notes,
      ratesUrl: r.rates_url,
      ...creditFields(sources, pageUrl, warnings),
    });
  });
}

/* ---- Ireland (Revenue) ---- */

const RevenueRowSchema = z.object({
  effectiveFrom: z.string(),
  effectiveTo: z.string().nullable().describe("null: to the date of payment (in force until the law changes)."),
  dailyRate: z.number().describe("Daily simple-interest rate as a decimal (0.000219 = 0.0219% a day)."),
  dailyRatePublished: z.string(),
  sourceTitle: z.string(),
  sourceUrl: z.string(),
  retrievedAt: z.string(),
});

const RevenueRatesOutput = z.object({
  schedules: z.array(
    z.object({
      id: z.string().describe("income-corporation-cgt, employer, vat, rct, cat or repayment."),
      title: z.string(),
      taxes: z.array(z.string()),
      legalBasis: z.string(),
      kind: z.string().describe("late-payment or repayment."),
      currentRate: z.number(),
      currentRatePublished: z.string(),
      rows: z.array(RevenueRowSchema),
    }),
  ),
  current: z.record(z.string(), z.number()).describe("Daily rate in force now for each tax head, by schedule id."),
  rules: z.array(RuleSchema),
  lastVerified: z.string(),
  calculatorUrl: z.string(),
  ...CREDIT,
});

const IrelandPreliminaryOutput = z.object({
  taxYear: z.number(),
  outcome: z.string().describe("met (preliminary tax paid on time was enough) or short (all the year's tax is treated as due on 31 October of the tax year)."),
  outcomeText: z.string(),
  interest: z.number().describe("EUR."),
  interestFrom: z.string(),
  preliminaryTax: z.object({
    dueDate: z.string(),
    onTimeBy: z.string(),
    required: z.number(),
    paidOnTime: z.number(),
    tests: z.array(z.object({ id: z.string(), label: z.string(), percent: z.number(), base: z.number(), amount: z.number(), applies: z.boolean() })),
  }),
  balance: z.object({ dueDate: z.string(), onTimeBy: z.string(), rosDateAnnounced: z.boolean() }),
  taxPayable: z.number(),
  totalPaid: z.number(),
  paidTowardsYear: z.number(),
  overpaid: z.number(),
  unpaid: z.number(),
  interestTo: z.string().nullable(),
  dailyRate: z.number(),
  dailyRatePublished: z.string(),
  lines: z.array(
    z.object({
      part: z.string().describe("preliminary, balance or all."),
      amount: z.number(),
      dueDate: z.string(),
      onTimeBy: z.string(),
      paidOn: z.string().nullable().describe("null: still unpaid (interest to interestTo)."),
      late: z.boolean(),
      days: z.number(),
      interest: z.number(),
      periods: z.array(z.object({ from: z.string(), to: z.string(), days: z.number(), dailyRate: z.number(), interest: z.number() })),
    }),
  ),
  yearsAvailable: z.array(z.number()),
  method: z.string(),
  notes: z.array(z.string()),
  ratesUrl: z.string(),
  ...CREDIT,
});

export interface RevenueRatesArgs {
  schedule?: "income-corporation-cgt" | "employer" | "vat" | "rct" | "cat" | "repayment";
  date?: string;
}

export async function revenueInterestRates(client: CalcBlocClient, args: RevenueRatesArgs): Promise<ToolResult> {
  return guarded(async () => {
    let r: RevenueInterestRatesResponse;
    try {
      r = await client.revenueInterestRates(setArgs(args, ["schedule", "date"]));
    } catch (e) {
      needsApi116(e, "The Irish Revenue interest rate table");
    }
    const warnings: string[] = [];
    const pageUrl = r.attribution?.url ?? r.page_url;
    if (r.schedules.every((s) => !s.rows.length)) warnings.push("No rates stored for that date.");
    const sources = capSources(
      uniqueSources([apiSource(r.source), ...r.schedules.flatMap((s) => [apiSource(s.source), ...s.rows.map((x) => ({ url: x.source_url, title: x.source_title, retrievedAt: x.retrieved_at }))]), ...Object.values(r.rules ?? {}).map(apiSource)]),
      pageUrl,
      warnings,
    );
    const lines = [
      `Irish Revenue interest rates on late payment and repayments${args.date ? ` in force on ${args.date}` : ""} (Ireland)`,
      "Daily simple interest: amount × days × daily rate, for each day after the due date up to the day of payment. Rates as set in law; nothing is projected.",
    ];
    for (const s of r.schedules) {
      lines.push(
        "",
        `${s.title} (${s.legal_basis}): ${s.current_rate_published} a day now`,
        ...[...s.rows].reverse().map((x) => `- ${x.effective_to ? `${x.effective_from} to ${x.effective_to}` : `${x.effective_from} to the date of payment`}: ${x.daily_rate_published} a day`),
      );
    }
    lines.push("", `Last verified: ${r.last_verified}`, `Page: ${r.page_url}`, ...(r.calculator_url ? [`Preliminary tax interest calculator: ${r.calculator_url}`] : []), ...creditFooter(sources, pageUrl, warnings));
    return ok(lines.join("\n"), {
      schedules: r.schedules.map((s) => ({
        id: s.id,
        title: s.title,
        taxes: s.taxes,
        legalBasis: s.legal_basis,
        kind: s.kind,
        currentRate: s.current_rate,
        currentRatePublished: s.current_rate_published,
        rows: s.rows.map((x) => ({ effectiveFrom: x.effective_from, effectiveTo: x.effective_to, dailyRate: x.daily_rate, dailyRatePublished: x.daily_rate_published, sourceTitle: x.source_title, sourceUrl: x.source_url, retrievedAt: x.retrieved_at })),
      })),
      current: r.current,
      rules: ruleList(r.rules),
      lastVerified: r.last_verified,
      calculatorUrl: r.calculator_url ?? pageUrl,
      ...creditFields(sources, pageUrl, warnings),
    });
  });
}

export interface IrelandPreliminaryArgs {
  year?: number;
  tax_payable: number;
  prior_year_tax_payable: number;
  pre_preceding_year_tax_payable?: number;
  direct_debit?: boolean;
  direct_debit_amount?: number;
  ros?: boolean;
  payments?: { date: string; amount: number }[];
  interest_to?: string;
}

const PT_PART_LABEL: Record<string, string> = { preliminary: "preliminary tax", balance: "the balance", all: "the year's tax (all due 31 October)" };

export async function irelandPreliminaryTaxInterest(client: CalcBlocClient, args: IrelandPreliminaryArgs): Promise<ToolResult> {
  return guarded(async () => {
    const params = setArgs(args, ["year", "tax_payable", "prior_year_tax_payable", "pre_preceding_year_tax_payable", "direct_debit", "direct_debit_amount", "ros", "interest_to"]);
    paymentParams(params, args.payments);
    let r: IrelandPreliminaryTaxResponse;
    try {
      r = await client.irelandPreliminaryTaxInterest(params);
    } catch (e) {
      needsApi116(e, "The Irish preliminary tax interest calculation");
    }
    const warnings: string[] = [];
    const pageUrl = r.attribution?.url ?? r.page_url;
    const sources = capSources(uniqueSources(r.sources.map(apiSource)), pageUrl, warnings);
    const p = r.preliminary_tax;
    const lines = [
      `Ireland preliminary tax and interest on late income tax (Form 11), tax year ${r.tax_year}: interest ${eur(r.interest)}`,
      r.outcome_text,
      "",
      `Preliminary tax due ${p.due_date} (on time by ${p.on_time_by}): at least ${eur(p.required)}, the least of:`,
      ...p.tests.map((t) => `- ${t.label}: ${eur(t.amount)}${t.applies ? "" : " (does not apply)"}`),
      `Balance due ${r.balance.due_date} (on time by ${r.balance.on_time_by}${r.balance.ros_date_announced ? "" : "; Revenue's ROS date is not announced yet"}).`,
      "",
      `Tax payable ${eur(r.tax_payable)}; paid ${eur(r.total_paid)}${r.overpaid > 0 ? `, overpaid ${eur(r.overpaid)}` : ""}${r.unpaid > 0 ? `, unpaid ${eur(r.unpaid)}${r.interest_to ? ` (interest to ${r.interest_to})` : ""}` : ""}. Interest at ${r.daily_rate_published} a day.`,
      "Payments matched to the tax:",
      ...r.lines.map(
        (l) =>
          `- ${eur(l.amount)} of ${PT_PART_LABEL[l.part] ?? l.part}, due ${l.due_date}, ${l.paid_on ? `paid ${l.paid_on}` : "unpaid"}${l.late ? `: ${l.days} days late × ${r.daily_rate_published} a day = ${eur(l.interest)}` : " (on time)"}`,
      ),
      "",
      r.method,
      "",
      ...r.notes.map((n) => `Note: ${n}`),
      "",
      `Calculator: ${r.page_url}`,
      `Revenue interest rates: ${r.rates_url}`,
      ...creditFooter(sources, pageUrl, warnings),
    ];
    return ok(lines.join("\n"), {
      taxYear: r.tax_year,
      outcome: r.outcome,
      outcomeText: r.outcome_text,
      interest: r.interest,
      interestFrom: r.interest_from,
      preliminaryTax: {
        dueDate: p.due_date,
        onTimeBy: p.on_time_by,
        required: p.required,
        paidOnTime: p.paid_on_time,
        tests: p.tests.map((t) => ({ id: t.id, label: t.label, percent: t.percent, base: t.base, amount: t.amount, applies: t.applies })),
      },
      balance: { dueDate: r.balance.due_date, onTimeBy: r.balance.on_time_by, rosDateAnnounced: r.balance.ros_date_announced },
      taxPayable: r.tax_payable,
      totalPaid: r.total_paid,
      paidTowardsYear: r.paid_towards_year,
      overpaid: r.overpaid,
      unpaid: r.unpaid,
      interestTo: r.interest_to,
      dailyRate: r.daily_rate,
      dailyRatePublished: r.daily_rate_published,
      lines: r.lines.map((l) => ({
        part: l.part,
        amount: l.amount,
        dueDate: l.due_date,
        onTimeBy: l.on_time_by,
        paidOn: l.paid_on,
        late: l.late,
        days: l.days,
        interest: l.interest,
        periods: l.periods.map((x) => ({ from: x.from, to: x.to, days: x.days, dailyRate: x.daily_rate, interest: x.interest })),
      })),
      yearsAvailable: r.years_available ?? [],
      method: r.method,
      notes: r.notes,
      ratesUrl: r.rates_url,
      ...creditFields(sources, pageUrl, warnings),
    });
  });
}

/* ---- Japan (National Tax Agency) ---- */

const jpy = (n: number) => `JPY ${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

const JapanYearSchema = z.object({
  year: z.number(),
  effectiveFrom: z.string(),
  effectiveTo: z.string(),
  rateUpToTwoMonths: z.number().describe("Delinquency tax rate up to the payment deadline and for two months after it, as a decimal."),
  rateAfterTwoMonths: z.number().describe("Delinquency tax rate after that."),
  rateUpToTwoMonthsPublished: z.string(),
  rateAfterTwoMonthsPublished: z.string(),
  interestTaxRate: z.number().describe("Interest tax (利子税) rate."),
  refundAdditionRate: z.number().describe("Refund addition (還付加算金) rate."),
  averageLendingRate: z.number().nullable().describe("Average lending rate notified by the Minister of Finance (from 2023)."),
  periodLabel: z.string().describe("The period as the NTA prints it."),
  sourceUrl: z.string(),
  retrievedAt: z.string(),
});

const JapanRatesOutput = z.object({
  years: z.array(JapanYearSchema),
  current: z.object({ year: z.number(), rateUpToTwoMonths: z.number(), rateAfterTwoMonths: z.number(), effectiveFrom: z.string(), effectiveTo: z.string() }).nullable().describe("The rates in force today in Japan."),
  latestYear: z.number().nullable().describe("The latest year the NTA has published; later years are not projected."),
  yearsAvailable: z.array(z.number()),
  rules: z.array(RuleSchema),
  lastVerified: z.string(),
  calculatorUrl: z.string(),
  ...CREDIT,
});

const JapanDelinquencyOutput = z.object({
  filing: z.string().describe("on_time, late_return, amended_return, correction or determination."),
  taxAmount: z.number().describe("JPY: the national tax paid late."),
  taxBase: z.number().describe("JPY: the tax rounded down to ¥10,000."),
  statutoryDeadline: z.string(),
  paymentDeadline: z.string(),
  lowerRateUntil: z.string(),
  paymentDate: z.string(),
  firstDayCharged: z.string().nullable(),
  days: z.number(),
  daysLowerRate: z.number(),
  daysHigherRate: z.number(),
  exclusion: z.object({ from: z.string(), to: z.string(), days: z.number() }).nullable().describe("The one-year exclusion period (art. 61(1)) for an amended return or correction."),
  noExclusionReason: z.string().nullable(),
  rates: z.array(z.object({ band: z.string().describe("up_to_two_months or after_two_months."), rate: z.number(), ratePublished: z.string(), years: z.array(z.number()), days: z.number(), amount: z.number() })),
  periods: z.array(z.object({ from: z.string(), to: z.string(), days: z.number(), band: z.string(), rateYear: z.number(), rate: z.number() })),
  unrounded: z.number(),
  delinquencyTax: z.number().describe("JPY: rounded down to ¥100; 0 under ¥1,000."),
  belowMinimum: z.boolean(),
  total: z.number().describe("JPY: the tax plus the delinquency tax."),
  method: z.string(),
  notes: z.array(z.string()),
  ratesUrl: z.string(),
  ...CREDIT,
});

export interface JapanRatesArgs {
  year?: number;
}

export async function japanDelinquencyTaxRates(client: CalcBlocClient, args: JapanRatesArgs): Promise<ToolResult> {
  return guarded(async () => {
    let r: JapanDelinquencyRatesResponse;
    try {
      r = await client.japanDelinquencyTaxRates(setArgs(args, ["year"]));
    } catch (e) {
      needsApi116(e, "The Japan delinquency tax rate table");
    }
    const warnings: string[] = [];
    const pageUrl = r.attribution?.url ?? r.page_url;
    const sources = capSources(uniqueSources([apiSource(r.source), ...Object.values(r.rules ?? {}).map(apiSource), ...r.years.map((y) => ({ url: y.source_url, retrievedAt: y.retrieved_at }))]), pageUrl, warnings);
    const c = r.current;
    const lines = [
      `Japan delinquency tax (延滞税) rates by calendar year${args.year ? ` for ${args.year}` : ""}, as the National Tax Agency publishes them`,
      `${c ? `In force now (${c.year}): ${pct(c.rate_up_to_two_months)} up to two months after the payment deadline, ${pct(c.rate_after_two_months)} after. ` : ""}Delinquency tax = tax (rounded down to ¥10,000) × rate × days ÷ 365. Only published years; nothing is projected${r.latest_year ? ` (latest: ${r.latest_year})` : ""}.`,
      "",
      "Year | Up to two months | After two months | Interest tax | Refund addition | Average lending rate",
      ...[...r.years].reverse().map((y) => `${y.year} | ${y.rate_up_to_two_months_published} | ${y.rate_after_two_months_published} | ${pct(y.interest_tax_rate)} | ${pct(y.refund_addition_rate)} | ${y.average_lending_rate === null ? "n/a" : pct(y.average_lending_rate)}`),
      "",
      `Last verified: ${r.last_verified}`,
      `Page: ${r.page_url}`,
      ...(r.calculator_url ? [`Delinquency tax calculator: ${r.calculator_url}`] : []),
      ...creditFooter(sources, pageUrl, warnings),
    ];
    return ok(lines.join("\n"), {
      years: r.years.map((y) => ({
        year: y.year,
        effectiveFrom: y.effective_from,
        effectiveTo: y.effective_to,
        rateUpToTwoMonths: y.rate_up_to_two_months,
        rateAfterTwoMonths: y.rate_after_two_months,
        rateUpToTwoMonthsPublished: y.rate_up_to_two_months_published,
        rateAfterTwoMonthsPublished: y.rate_after_two_months_published,
        interestTaxRate: y.interest_tax_rate,
        refundAdditionRate: y.refund_addition_rate,
        averageLendingRate: y.average_lending_rate,
        periodLabel: y.period_label,
        sourceUrl: y.source_url,
        retrievedAt: y.retrieved_at,
      })),
      current: c ? { year: c.year, rateUpToTwoMonths: c.rate_up_to_two_months, rateAfterTwoMonths: c.rate_after_two_months, effectiveFrom: c.effective_from, effectiveTo: c.effective_to } : null,
      latestYear: r.latest_year ?? null,
      yearsAvailable: r.years_available ?? r.years.map((y) => y.year),
      rules: ruleList(r.rules),
      lastVerified: r.last_verified,
      calculatorUrl: r.calculator_url ?? pageUrl,
      ...creditFields(sources, pageUrl, warnings),
    });
  });
}

export interface JapanDelinquencyArgs {
  tax_amount: number;
  statutory_deadline: string;
  payment_date: string;
  filing?: "on_time" | "late_return" | "amended_return" | "correction" | "determination";
  filing_date?: string;
  notice_date?: string;
  original_return?: "on_time" | "late";
  original_filing_date?: string;
  fraud?: boolean;
}

const JP_FILING_LABEL: Record<string, string> = {
  on_time: "return filed on time, tax paid late",
  late_return: "late return",
  amended_return: "amended return",
  correction: "correction (更正)",
  determination: "determination (決定)",
};
const JP_BAND_LABEL: Record<string, string> = { up_to_two_months: "up to two months after the payment deadline", after_two_months: "after two months" };

export async function japanDelinquencyTax(client: CalcBlocClient, args: JapanDelinquencyArgs): Promise<ToolResult> {
  return guarded(async () => {
    const filing = args.filing ?? "on_time";
    if ((filing === "late_return" || filing === "amended_return") && args.filing_date === undefined) throw new ToolInputError(`filing ${filing} needs filing_date.`);
    if ((filing === "correction" || filing === "determination") && args.notice_date === undefined) throw new ToolInputError(`filing ${filing} needs notice_date.`);
    if ((filing === "amended_return" || filing === "correction") && args.original_return === "late" && args.original_filing_date === undefined) throw new ToolInputError("original_return late needs original_filing_date.");
    let r: JapanDelinquencyTaxResponse;
    try {
      r = await client.japanDelinquencyTax(setArgs(args, ["tax_amount", "statutory_deadline", "payment_date", "filing", "filing_date", "notice_date", "original_return", "original_filing_date", "fraud"]));
    } catch (e) {
      needsApi116(e, "The Japan delinquency tax calculation");
    }
    const warnings: string[] = [];
    const pageUrl = r.attribution?.url ?? r.page_url;
    const sources = capSources(uniqueSources(r.sources.map(apiSource)), pageUrl, warnings);
    const lines = [
      `Japan delinquency tax (延滞税) on ${jpy(r.tax_amount)} paid ${r.payment_date} (${JP_FILING_LABEL[r.filing] ?? r.filing}): ${jpy(r.delinquency_tax)}`,
      `Statutory deadline ${r.statutory_deadline}, payment deadline ${r.payment_deadline}; the lower rate applies to ${r.lower_rate_until}. ${r.days} day(s) charged${r.first_day_charged ? ` from ${r.first_day_charged}` : ""}: ${r.days_lower_rate} at the lower rate, ${r.days_higher_rate} at the higher rate. Tax base ${jpy(r.tax_base)} (rounded down to ¥10,000).`,
      ...(r.exclusion ? [`Excluded (art. 61(1)): ${r.exclusion.from} to ${r.exclusion.to}, ${r.exclusion.days} days.`] : []),
      ...(r.no_exclusion_reason ? [`No exclusion period: ${r.no_exclusion_reason}`] : []),
      "",
      ...r.rates.map((x) => `- ${JP_BAND_LABEL[x.band] ?? x.band} (${x.years.join(", ")}): ${jpy(r.tax_base)} × ${x.rate_published} × ${x.days} days ÷ 365 = ${jpy(x.amount)}`),
      `Total ${jpy(r.unrounded)}, rounded down to ¥100: ${jpy(r.delinquency_tax)}${r.below_minimum ? " (under ¥1,000: not charged)" : ""}. With the tax: ${jpy(r.total)}.`,
      "",
      r.method,
      "",
      ...r.notes.map((n) => `Note: ${n}`),
      "",
      `Calculator: ${r.page_url}`,
      `Delinquency tax rates: ${r.rates_url}`,
      ...creditFooter(sources, pageUrl, warnings),
    ];
    return ok(lines.join("\n"), {
      filing: r.filing,
      taxAmount: r.tax_amount,
      taxBase: r.tax_base,
      statutoryDeadline: r.statutory_deadline,
      paymentDeadline: r.payment_deadline,
      lowerRateUntil: r.lower_rate_until,
      paymentDate: r.payment_date,
      firstDayCharged: r.first_day_charged,
      days: r.days,
      daysLowerRate: r.days_lower_rate,
      daysHigherRate: r.days_higher_rate,
      exclusion: r.exclusion ? { from: r.exclusion.from, to: r.exclusion.to, days: r.exclusion.days } : null,
      noExclusionReason: r.no_exclusion_reason,
      rates: r.rates.map((x) => ({ band: x.band, rate: x.rate, ratePublished: x.rate_published, years: x.years, days: x.days, amount: x.amount })),
      periods: r.periods.map((x) => ({ from: x.from, to: x.to, days: x.days, band: x.band, rateYear: x.rate_year, rate: x.rate })),
      unrounded: r.unrounded,
      delinquencyTax: r.delinquency_tax,
      belowMinimum: r.below_minimum,
      total: r.total,
      method: r.method,
      notes: r.notes,
      ratesUrl: r.rates_url,
      ...creditFields(sources, pageUrl, warnings),
    });
  });
}

/* ---- Spain (Agencia Tributaria) ---- */

const SpainYearSchema = z.object({
  year: z.number(),
  effectiveFrom: z.string(),
  effectiveTo: z.string(),
  latePaymentInterest: z.number().describe("Interés de demora (Ley 58/2003 art. 26.6), as a decimal."),
  legalInterest: z.number().describe("Interés legal del dinero, as a decimal."),
  latePaymentInterestPublished: z.string(),
  legalInterestPublished: z.string(),
  budget: z.string().describe("enacted, enacted-mid-year or extended (no new budget law: the previous one stays in force)."),
  instrument: z.string(),
  provision: z.string(),
  boeRef: z.string(),
  sourceUrl: z.string(),
  retrievedAt: z.string(),
  instruments: z.array(z.object({ from: z.string(), to: z.string(), kind: z.string(), law: z.string(), provision: z.string(), boeRef: z.string(), url: z.string() })),
});

const SpainRatesOutput = z.object({
  years: z.array(SpainYearSchema),
  current: z.object({ year: z.number(), latePaymentInterest: z.number(), legalInterest: z.number(), budget: z.string(), instrument: z.string().nullable() }),
  yearsAvailable: z.array(z.number()),
  rules: z.array(RuleSchema),
  lastVerified: z.string(),
  calculatorUrl: z.string(),
  ...CREDIT,
});

const SpainSurchargeOutput = z.object({
  amount: z.number().describe("EUR: tax payable on the late return."),
  deadline: z.string(),
  filingDate: z.string(),
  daysLate: z.number(),
  fullMonthsLate: z.number(),
  after12Months: z.boolean(),
  twelveMonthsEnd: z.string(),
  band: z.string(),
  surchargeRate: z.number(),
  surcharge: z.number(),
  reductionApplied: z.boolean(),
  reduction: z.number(),
  surchargePayable: z.number(),
  interest: z.number().describe("EUR: late-payment interest (after 12 months only)."),
  interestPeriod: z.object({ from: z.string(), to: z.string(), days: z.number() }).nullable(),
  interestByYear: z.array(z.object({ year: z.number(), from: z.string(), to: z.string(), days: z.number(), daysInYear: z.number(), rate: z.number(), interest: z.number() })),
  total: z.number().describe("EUR: surcharge payable plus interest (without the tax)."),
  totalWithTax: z.number(),
  method: z.string(),
  notes: z.array(z.string()),
  ratesUrl: z.string(),
  ...CREDIT,
});

export interface SpainRatesArgs {
  year?: number;
}

export async function spainInterestRates(client: CalcBlocClient, args: SpainRatesArgs): Promise<ToolResult> {
  return guarded(async () => {
    let r: SpainInterestRatesResponse;
    try {
      r = await client.spainInterestRates(setArgs(args, ["year"]));
    } catch (e) {
      needsApi116(e, "The Spain interest rate table");
    }
    const warnings: string[] = [];
    const pageUrl = r.attribution?.url ?? r.page_url;
    const sources = capSources(
      uniqueSources([
        apiSource(r.source),
        ...Object.values(r.rules ?? {}).map(apiSource),
        ...r.years.flatMap((y) => [{ url: y.source_url, retrievedAt: y.retrieved_at }, ...(y.aeat ? [apiSource(y.aeat)] : []), ...y.instruments.map((x) => ({ url: x.url, title: x.law }))]),
      ]),
      pageUrl,
      warnings,
    );
    const c = r.current;
    const lines = [
      `Spain late-payment interest (interés de demora) and legal interest (interés legal del dinero) by year${args.year ? ` for ${args.year}` : ""}, as the State budget law sets them`,
      `Latest stored year ${c.year}: interés de demora ${pct(c.late_payment_interest, 4)}, interés legal ${pct(c.legal_interest, 4)}${c.budget === "extended" ? " (budget law extended from the previous year)" : ""}. Not the commercial late-payment rate. Nothing is projected.`,
      "",
      "Year | Interés de demora | Interés legal | Budget law in force",
      ...[...r.years].reverse().map((y) => `${y.year} | ${pct(y.late_payment_interest, 4)} | ${pct(y.legal_interest, 4)} | ${y.instrument}, ${y.provision} (${y.boe_ref}; ${y.budget})`),
      "",
      `Last verified: ${r.last_verified}`,
      `Page: ${r.page_url}`,
      ...(r.calculator_url ? [`Late filing surcharge calculator: ${r.calculator_url}`] : []),
      ...creditFooter(sources, pageUrl, warnings),
    ];
    return ok(lines.join("\n"), {
      years: r.years.map((y) => ({
        year: y.year,
        effectiveFrom: y.effective_from,
        effectiveTo: y.effective_to,
        latePaymentInterest: y.late_payment_interest,
        legalInterest: y.legal_interest,
        latePaymentInterestPublished: y.late_payment_interest_published,
        legalInterestPublished: y.legal_interest_published,
        budget: y.budget,
        instrument: y.instrument,
        provision: y.provision,
        boeRef: y.boe_ref,
        sourceUrl: y.source_url,
        retrievedAt: y.retrieved_at,
        instruments: y.instruments.map((x) => ({ from: x.from, to: x.to, kind: x.kind, law: x.law, provision: x.provision, boeRef: x.boe_ref, url: x.url })),
      })),
      current: { year: c.year, latePaymentInterest: c.late_payment_interest, legalInterest: c.legal_interest, budget: c.budget, instrument: c.instrument ?? null },
      yearsAvailable: r.years_available,
      rules: ruleList(r.rules),
      lastVerified: r.last_verified,
      calculatorUrl: r.calculator_url ?? pageUrl,
      ...creditFields(sources, pageUrl, warnings),
    });
  });
}

export interface SpainSurchargeArgs {
  amount: number;
  deadline: string;
  filing_date: string;
  reduction?: boolean;
}

export async function spainLateFilingSurcharge(client: CalcBlocClient, args: SpainSurchargeArgs): Promise<ToolResult> {
  return guarded(async () => {
    let r: SpainLateFilingResponse;
    try {
      r = await client.spainLateFilingSurcharge(setArgs(args, ["amount", "deadline", "filing_date", "reduction"]));
    } catch (e) {
      needsApi116(e, "The Spain late filing surcharge calculation");
    }
    const warnings: string[] = [];
    const pageUrl = r.attribution?.url ?? r.page_url;
    const sources = capSources(uniqueSources(r.sources.map(apiSource)), pageUrl, warnings);
    const lines = [
      `Spain late filing surcharge (recargo por declaración extemporánea, Ley 58/2003 art. 27): ${eur(r.total)}`,
      `Return due ${r.deadline}, filed ${r.filing_date}: ${r.days_late} days late (${r.full_months_late} full month(s); ${r.band}).`,
      `Surcharge ${pct(r.surcharge_rate)} of ${eur(r.amount)} = ${eur(r.surcharge)}${r.reduction_applied ? `, less the 25% reduction ${eur(r.reduction)}` : " (no reduction)"} = ${eur(r.surcharge_payable)}`,
      r.interest_period
        ? `Late-payment interest (interés de demora) from ${r.interest_period.from} to ${r.interest_period.to} (${r.interest_period.days} days): ${eur(r.interest)}`
        : "Late-payment interest: none (filed within 12 months).",
      ...r.interest_by_year.map((y) => `- ${y.year}: ${eur(r.amount)} × ${pct(y.rate, 4)} × ${y.days} ÷ ${y.days_in_year} = ${eur(y.interest)}`),
      `Total ${eur(r.total)}; with the tax ${eur(r.total_with_tax)}.`,
      "",
      r.method,
      "",
      ...r.notes.map((n) => `Note: ${n}`),
      "",
      `Calculator: ${r.page_url}`,
      `Spain interest rates: ${r.rates_url}`,
      ...creditFooter(sources, pageUrl, warnings),
    ];
    return ok(lines.join("\n"), {
      amount: r.amount,
      deadline: r.deadline,
      filingDate: r.filing_date,
      daysLate: r.days_late,
      fullMonthsLate: r.full_months_late,
      after12Months: r.after_12_months,
      twelveMonthsEnd: r.twelve_months_end,
      band: r.band,
      surchargeRate: r.surcharge_rate,
      surcharge: r.surcharge,
      reductionApplied: r.reduction_applied,
      reduction: r.reduction,
      surchargePayable: r.surcharge_payable,
      interest: r.interest,
      interestPeriod: r.interest_period ? { from: r.interest_period.from, to: r.interest_period.to, days: r.interest_period.days } : null,
      interestByYear: r.interest_by_year.map((y) => ({ year: y.year, from: y.from, to: y.to, days: y.days, daysInYear: y.days_in_year, rate: y.rate, interest: y.interest })),
      total: r.total,
      totalWithTax: r.total_with_tax,
      method: r.method,
      notes: r.notes,
      ratesUrl: r.rates_url,
      ...creditFields(sources, pageUrl, warnings),
    });
  });
}

/* ---- Italy (Agenzia delle Entrate) ---- */

const ItalyRateSchema = z.object({
  year: z.number(),
  effectiveFrom: z.string(),
  effectiveTo: z.string().nullable(),
  rate: z.number().describe("Legal interest rate (art. 1284 codice civile), as a decimal."),
  ratePublished: z.string(),
  decree: z.string(),
  gazette: z.string(),
  gazetteCode: z.string(),
  sourceUrl: z.string(),
  retrievedAt: z.string(),
});

const ItalyRatesOutput = z.object({
  rates: z.array(ItalyRateSchema),
  current: z.object({ year: z.number(), rate: z.number(), effectiveFrom: z.string(), published: z.string() }).describe("The latest published rate."),
  yearsAvailable: z.array(z.number()),
  rules: z.array(RuleSchema),
  lastVerified: z.string(),
  calculatorUrl: z.string(),
  ...CREDIT,
});

const RavvedimentoOutput = z.object({
  amount: z.number().describe("EUR: tax not paid on the due date."),
  dueDate: z.string(),
  paymentDate: z.string(),
  daysLate: z.number(),
  regime: z.string().describe("before-2024-09 or from-2024-09 (violations from 1 September 2024)."),
  regimeLabel: z.string(),
  stage: z.string().describe("spontaneous, after_pvc, after_schema or after_pvc_schema."),
  deadlineBasis: z.string(),
  basePenalty: z.object({ rate: z.number(), amount: z.number(), rule: z.string().describe("full, half or per-day."), fullRate: z.number(), provision: z.string() }),
  reduction: z.object({ letter: z.string(), fraction: z.string(), reason: z.string(), provision: z.string(), quote: z.string().nullable() }),
  penaltyRate: z.number(),
  penalty: z.number(),
  interestPeriods: z.array(z.object({ year: z.number(), from: z.string(), to: z.string(), days: z.number(), rate: z.number(), interest: z.number() })),
  interest: z.number(),
  extra: z.number().describe("EUR: penalty plus interest."),
  total: z.number().describe("EUR: tax plus penalty plus interest."),
  method: z.string(),
  notes: z.array(z.string()),
  ratesUrl: z.string(),
  ...CREDIT,
});

export interface ItalyRatesArgs {
  year?: number;
}

export async function italyLegalInterestRates(client: CalcBlocClient, args: ItalyRatesArgs): Promise<ToolResult> {
  return guarded(async () => {
    let r: ItalyLegalInterestRatesResponse;
    try {
      r = await client.italyLegalInterestRates(setArgs(args, ["year"]));
    } catch (e) {
      needsApi116(e, "The Italy legal interest rate table");
    }
    const warnings: string[] = [];
    const pageUrl = r.attribution?.url ?? r.page_url;
    const sources = capSources(uniqueSources([apiSource(r.source), ...Object.values(r.rules ?? {}).map(apiSource), ...r.rates.map((x) => ({ url: x.source_url, title: x.decree, retrievedAt: x.retrieved_at }))]), pageUrl, warnings);
    const c = r.current;
    const lines = [
      `Italy legal interest rate (tasso legale, art. 1284 codice civile)${args.year ? ` for ${args.year}` : " by year"}`,
      `Latest: ${pct(c.rate)} from ${c.effective_from} (${c.published}). The rate of the interest added under ravvedimento operoso. Only years with a published MEF decree; nothing is projected.`,
      "",
      "Year | Rate | Decree | Gazzetta Ufficiale",
      ...[...r.rates].reverse().map((x) => `${x.year} | ${pct(x.rate)} (${x.rate_published}) | ${x.decree} | ${x.gazette}`),
      "",
      `Last verified: ${r.last_verified}`,
      `Page: ${r.page_url}`,
      ...(r.calculator_url ? [`Ravvedimento operoso calculator: ${r.calculator_url}`] : []),
      ...creditFooter(sources, pageUrl, warnings),
    ];
    return ok(lines.join("\n"), {
      rates: r.rates.map((x) => ({
        year: x.year,
        effectiveFrom: x.effective_from,
        effectiveTo: x.effective_to,
        rate: x.rate,
        ratePublished: x.rate_published,
        decree: x.decree,
        gazette: x.gazette,
        gazetteCode: x.gazette_code,
        sourceUrl: x.source_url,
        retrievedAt: x.retrieved_at,
      })),
      current: { year: c.year, rate: c.rate, effectiveFrom: c.effective_from, published: c.published },
      yearsAvailable: r.years_available,
      rules: ruleList(r.rules),
      lastVerified: r.last_verified,
      calculatorUrl: r.calculator_url ?? pageUrl,
      ...creditFields(sources, pageUrl, warnings),
    });
  });
}

export interface RavvedimentoArgs {
  amount: number;
  due_date: string;
  payment_date: string;
  stage?: "spontaneous" | "after_pvc" | "after_schema" | "after_pvc_schema";
  deadline_basis?: "years" | "returns";
  return_deadline?: string;
  next_return_deadline?: string;
}

const BASE_RULE_LABEL: Record<string, string> = { full: "full", half: "halved: up to 90 days late", "per-day": "one fifteenth of the halved penalty per day: up to 15 days late" };

export async function ravvedimentoOperoso(client: CalcBlocClient, args: RavvedimentoArgs): Promise<ToolResult> {
  return guarded(async () => {
    if (args.deadline_basis === "returns" && args.return_deadline === undefined) throw new ToolInputError("deadline_basis returns needs return_deadline.");
    let r: RavvedimentoResponse;
    try {
      r = await client.ravvedimentoOperoso(setArgs(args, ["amount", "due_date", "payment_date", "stage", "deadline_basis", "return_deadline", "next_return_deadline"]));
    } catch (e) {
      needsApi116(e, "The ravvedimento operoso calculation");
    }
    const warnings: string[] = [];
    const pageUrl = r.attribution?.url ?? r.page_url;
    const sources = capSources(uniqueSources(r.sources.map(apiSource)), pageUrl, warnings);
    const b = r.base_penalty;
    const lines = [
      `Italy ravvedimento operoso on ${eur(r.amount)} due ${r.due_date}, paid ${r.payment_date} (${r.days_late} days late): ${eur(r.extra)} penalty and interest (${eur(r.total)} with the tax)`,
      `${r.regime_label}; stage ${r.stage.replace(/_/g, " ")}.`,
      "",
      `Penalty: base ${pct(b.rate, 4)} (${BASE_RULE_LABEL[b.rule] ?? b.rule}; full rate ${pct(b.full_rate)}) = ${eur(b.amount)}, reduced to ${r.reduction.fraction} (lettera ${r.reduction.letter}: ${r.reduction.reason}) = ${pct(r.penalty_rate, 4)} of the tax = ${eur(r.penalty)}`,
      `Interest at the legal rate: ${eur(r.interest)}`,
      ...r.interest_periods.map((p) => `- ${p.year}: ${p.from} to ${p.to}: ${eur(r.amount)} × ${pct(p.rate)} × ${p.days} days ÷ 365 = ${eur(p.interest)}`),
      "",
      r.method,
      "",
      ...r.notes.map((n) => `Note: ${n}`),
      "",
      `Calculator: ${r.page_url}`,
      `Legal interest rates: ${r.rates_url}`,
      ...creditFooter(sources, pageUrl, warnings),
    ];
    return ok(lines.join("\n"), {
      amount: r.amount,
      dueDate: r.due_date,
      paymentDate: r.payment_date,
      daysLate: r.days_late,
      regime: r.regime,
      regimeLabel: r.regime_label,
      stage: r.stage,
      deadlineBasis: r.deadline_basis,
      basePenalty: { rate: b.rate, amount: b.amount, rule: b.rule, fullRate: b.full_rate, provision: b.provision },
      reduction: { letter: r.reduction.letter, fraction: r.reduction.fraction, reason: r.reduction.reason, provision: r.reduction.provision, quote: r.reduction.quote ?? null },
      penaltyRate: r.penalty_rate,
      penalty: r.penalty,
      interestPeriods: r.interest_periods.map((p) => ({ year: p.year, from: p.from, to: p.to, days: p.days, rate: p.rate, interest: p.interest })),
      interest: r.interest,
      extra: r.extra,
      total: r.total,
      method: r.method,
      notes: r.notes,
      ratesUrl: r.rates_url,
      ...creditFields(sources, pageUrl, warnings),
    });
  });
}

/* ------------------------------------------------------------------ registration ------------------------------------------------------------- */

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true } as const;

const countryArg = z
  .string()
  .min(2)
  .max(60)
  .describe('Country short code (ISO 3166-1 alpha-2 in lower case; the UK is "uk", "gb" also works), e.g. "us", "uk", "ca", "de", "in", "au", "nz", or the English name. Older keys such as "new-zealand" also work. See list_countries.');
const salaryArg = z
  .number()
  .positive()
  .max(10_000_000)
  .describe("Gross salary before tax in the country's currency. Annual for every country except Singapore (monthly); India: annual CTC/gross as described by list_countries.");
const dateArg = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD.");

/** Countries whose supplemental payment types are a subset of all types, e.g. "au: bonus, commission, lump_sum". */
function typeLimits(): string {
  const all = COVERAGE.supplementalTypeValues as readonly string[];
  const limited = Object.entries(COVERAGE.supplementalTypes as Record<string, readonly string[]>).filter(([, t]) => t.length < all.length);
  return limited.length ? `Types are limited for ${limited.map(([c, t]) => `${c} (${t.join(", ")})`).join(", ")}; other countries take every type. ` : "";
}

/** "us (rsu, nso, iso), uk (rsu, emi, csop, unapproved_option), …" from the generated coverage. */
function instrumentList(): string {
  return Object.entries(COVERAGE.equityInstruments as Record<string, readonly string[]>)
    .map(([c, list]) => `${c} (${list.join(", ")})`)
    .join(", ");
}

const yearArg = z.string().max(10).optional().describe('Tax year, e.g. "2026" or "2026-27". Default: the latest year the calculator has started using. Some countries can be calculated for more than one year (e.g. 2026 and 2027): list_countries shows calculation years.');

export function registerTools(server: McpServer, client: CalcBlocClient): void {
  server.registerTool(
    "calculate_take_home_pay",
    {
      title: "Calculate take-home pay",
      description:
        `Net (take-home) pay after income tax and employee social security for a gross salary, with a line-by-line breakdown, using official rates for the chosen tax year (default: the current one). Countries: ${COVERAGE.netSalaryCountries.join(", ")} (${COVERAGE.summary}) region is REQUIRED for: ${COVERAGE.regionRequired["net-salary"].join(", ")}; optional for: ${COVERAGE.regionOptional["net-salary"].join(", ")}; a missing or unknown region returns the valid codes. Returns the tax year, official source URLs and the calcbloc.com page. ${NOT_SUPPORTED}`,
      inputSchema: z.object({
        country: countryArg,
        gross_salary: salaryArg,
        region: z
          .string()
          .max(60)
          .optional()
          .describe(`Region code or name. Required for: ${COVERAGE.regionRequired["net-salary"].join(", ")}. Examples: US "ca" or "California", UK "scotland", Canada "on", Spain "md", Germany "by". list_countries with the country lists every code.`),
        year: yearArg,
        options: OptionsInput,
      }),
      outputSchema: TakeHomeOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => takeHomePay(client, args),
  );

  server.registerTool(
    "calculate_employer_cost",
    {
      title: "Calculate employer cost",
      description:
        `Total cost of employing someone on a gross salary: the salary plus employer social security, payroll taxes, pension and other on-costs, with a breakdown, for the chosen tax year (default: the current one). Countries: ${COVERAGE.employerCostCountries.join(", ")}. region is REQUIRED for: ${COVERAGE.regionRequired["employer-cost"].join(", ")}; optional for: ${COVERAGE.regionOptional["employer-cost"].join(", ")}; a missing or unknown region returns the valid codes. Returns the tax year, official source URLs and the calcbloc.com page. ${NOT_SUPPORTED}`,
      inputSchema: z.object({
        country: countryArg,
        gross_salary: salaryArg,
        region: z
          .string()
          .max(60)
          .optional()
          .describe(`Region code or name. Required for: ${COVERAGE.regionRequired["employer-cost"].join(", ")}. Examples: US "ca", Australia "nsw", Canada "on". list_countries with the country lists every code.`),
        year: yearArg,
        options: OptionsInput,
      }),
      outputSchema: EmployerCostOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => employerCost(client, args),
  );

  server.registerTool(
    "compare_countries",
    {
      title: "Compare take-home pay in two countries",
      description:
        `The same gross salary in two countries: take-home pay, income tax and contributions on each side, converted at the European Central Bank reference rate, with a plain-English summary. Countries: ${COVERAGE.compareCountries.join(", ")}. Use region_a / region_b for a US state, UK nation, Canadian province or Indian state (defaults apply otherwise and are stated in the answer). Returns each side's tax year and official sources. ${NOT_SUPPORTED}`,
      inputSchema: z.object({
        country_a: countryArg,
        country_b: countryArg,
        gross_salary: z.number().positive().max(10_000_000).describe("Annual gross salary, in `currency`."),
        currency: z.string().length(3).optional().describe("Currency of gross_salary: country A's or country B's (ISO code). Default: country A's."),
        region_a: z.string().max(60).optional().describe('Region in country A: a US state ("ca"), UK nation ("scotland"), Canadian province ("on") or Indian state ("mh"). Defaults: New York, England, Ontario, Maharashtra.'),
        region_b: z.string().max(60).optional().describe('Region in country B: a US state ("ca"), UK nation ("scotland"), Canadian province ("on") or Indian state ("mh"). Defaults: New York, England, Ontario, Maharashtra.'),
      }),
      outputSchema: CompareOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => compareCountries(client, args),
  );

  server.registerTool(
    "calculate_supplemental_withholding",
    {
      title: "Calculate withholding on a bonus or other supplemental pay",
      description:
        `Tax withheld on a supplemental payment (bonus, commission, RSU vest, stock option exercise or lump sum) paid on top of a regular salary, using the country's official withholding method (for example the IRS supplemental flat rate, HMRC cumulative PAYE, the CRA bonus method), line by line, next to the final tax the payment adds at the person's real rates, so over- or under-withholding shows. Countries: ${COVERAGE.supplementalCountries.join(", ")}. ${typeLimits()}region is REQUIRED for: ${COVERAGE.regionRequiredExtra["supplemental-withholding"].join(", ")}; optional for: ${COVERAGE.regionOptionalExtra["supplemental-withholding"].join(", ")}; a missing or unknown region returns the valid codes. Other countries return the list of supported ones. Returns the tax year, the method, official source URLs and the calcbloc.com page. ${NOT_YET_SUPPORTED}`,
      inputSchema: z.object({
        country: countryArg,
        gross_salary: z
          .number()
          .positive()
          .max(1_000_000_000)
          .describe("Regular gross salary for the year, before the supplemental payment, in the country's currency (annual in every country)."),
        amount: z.number().positive().max(1_000_000_000).describe("The supplemental payment (gross), in the country's currency."),
        type: z
          .enum(COVERAGE.supplementalTypeValues)
          .optional()
          .describe(`Kind of payment. Default: bonus. ${typeLimits()}`.trim()),
        region: z
          .string()
          .max(60)
          .optional()
          .describe(`Region code or name. Required for: ${COVERAGE.regionRequiredExtra["supplemental-withholding"].join(", ")}; optional for: ${COVERAGE.regionOptionalExtra["supplemental-withholding"].join(", ")}. Examples: US "ca" or "California", Canada "on", UK "scotland". list_countries with the country lists every code.`),
        options: z
          .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
          .optional()
          .describe(
            `Country-specific options. Examples: US {"filing_status":"mfj","method":"aggregate","ytd_supplemental":900000} (filing_status: ${COVERAGE.examples.usSupplementalFilingStatus.join(" | ")}; method: ${COVERAGE.examples.usSupplementalMethod.join(" | ")}), UK {"tax_code_number":1257,"month_paid":12}, Germany {"tax_class":3,"church":true}. Call list_countries with the country to see every option, its allowed values and its default.`,
          ),
      }),
      outputSchema: SupplementalOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => supplementalWithholding(client, args),
  );

  server.registerTool(
    "calculate_equity_tax",
    {
      title: "Calculate tax on RSUs and stock options",
      description:
        `Tax on equity compensation: income tax, social security and employer withholding when RSUs vest or stock options are exercised, and capital gains tax on a later sale (give sale_price and sale_date), with flags (such as AMT exposure) and the alternative outcomes the law allows (such as qualifying vs disqualifying disposition). Countries and instruments: ${instrumentList()}. Required: country, instrument, units, grant_date, event_date, fmv_event, gross_salary; options also need exercise_price. region is REQUIRED for: ${COVERAGE.regionRequiredExtra["equity-tax"].join(", ")}; optional for: ${COVERAGE.regionOptionalExtra["equity-tax"].join(", ")}. Other countries return the list of supported ones. Returns the tax year, official source URLs and the calcbloc.com page. ${NOT_YET_SUPPORTED}`,
      inputSchema: z.object({
        country: countryArg,
        instrument: z.enum(COVERAGE.equityInstrumentValues).describe(`Equity instrument; each country has its own: ${instrumentList()}.`),
        units: z.number().positive().max(1_000_000_000).describe("Number of shares vesting or options exercised."),
        grant_date: dateArg.describe("Grant date (YYYY-MM-DD)."),
        event_date: dateArg.describe("Vest date (RSUs), exercise date (options), or the acquisition or deferred taxing point (Australia ESS) (YYYY-MM-DD)."),
        fmv_event: z.number().min(0).max(1_000_000_000).describe("Market value per share at vest or exercise, in the country's currency (India: FMV under rule 15(6))."),
        gross_salary: z.number().min(0).max(1_000_000_000).describe("Regular annual gross salary in the country's currency (for the marginal rates and contribution ceilings)."),
        exercise_price: z.number().min(0).max(1_000_000_000).optional().describe("Exercise price per share (required for options; RSUs: any amount paid, default 0)."),
        fmv_grant: z.number().min(0).max(1_000_000_000).optional().describe("Market value per share at grant (UK EMI discount and CSOP limit, Canada 110(1)(d) and the vesting limit)."),
        sale_price: z.number().min(0).max(1_000_000_000).optional().describe("Sale price per share; with sale_date it adds the tax on the sale."),
        sale_date: dateArg.optional().describe("Sale date (YYYY-MM-DD), with sale_price."),
        region: z
          .string()
          .max(60)
          .optional()
          .describe(`Region code or name. Required for: ${COVERAGE.regionRequiredExtra["equity-tax"].join(", ")}; optional for: ${COVERAGE.regionOptionalExtra["equity-tax"].join(", ")}. Examples: Canada "on" or "Ontario", US "ca" (state withholding; omit for federal only), UK "scotland".`),
        options: z
          .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
          .optional()
          .describe(
            `Country-specific options. Examples: US {"filing_status":"mfj"}, UK {"readily_convertible":false,"emi_exercise_period_years":"10"}, Canada {"employer_type":"ccpc"}, India {"regime":"old","listed":true}. Call list_countries with the country to see every option, its allowed values and its default.`,
          ),
      }),
      outputSchema: EquityOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => equityTax(client, args),
  );

  server.registerTool(
    "calculate_cross_border_equity",
    {
      title: "Split equity income between countries (mobile employees)",
      description:
        `For an employee who worked in several countries between grant and vest: splits an RSU vest or stock option exercise between those countries by workdays (OECD Commentary on Article 15) or the country's own official rule (US Treas. Reg. § 1.861-4, HMRC relevant period, Ireland, Singapore, Canada), then estimates each country's tax and withholding on its share. Tax estimates for: ${COVERAGE.crossBorderCountries.join(", ")}; the split works for every country. Flags where two countries tax the same income (relief by credit or exemption under the treaty); treaty rates and the relief amount are not computed. Canada needs options {"ca":{"region":"on"}}. Every result is an estimate. Returns the rule used per country, official source URLs and the calcbloc.com page. ${NOT_YET_SUPPORTED}`,
      inputSchema: z.object({
        instrument: z.enum(["rsu", "stock_option"]).describe("rsu (RSUs and share awards, taxed at vest) or stock_option (taxed at exercise). Each country maps it to its own instrument; override with options {\"us\":{\"instrument\":\"iso\"}}."),
        units: z.number().positive().max(1_000_000_000).describe("Shares vesting or options exercised."),
        grant_date: dateArg.describe("Grant date (YYYY-MM-DD): start of the sourcing period."),
        event_date: dateArg.describe("Vest date (RSUs) or exercise date (options) (YYYY-MM-DD): the taxing event."),
        vest_date: dateArg.optional().describe("Vest date (YYYY-MM-DD), the end of the sourcing period, for options exercised after vesting. Default: event_date."),
        fmv_event: z.number().min(0).max(1_000_000_000).describe("Market value per share at the event, in `currency`."),
        exercise_price: z.number().min(0).max(1_000_000_000).optional().describe("Exercise price per share, in `currency` (required for stock_option; RSUs: any amount paid, default 0)."),
        currency: z.string().length(3).optional().describe("Currency of fmv_event and exercise_price (USD, EUR, GBP, AUD, NZD, CAD, INR or SGD). Default USD. Each country's share is converted at the ECB reference rate."),
        periods: z
          .array(
            z.object({
              country: z.string().min(2).max(60).describe("Country short code or name."),
              start: dateArg.describe("First day of the period (YYYY-MM-DD)."),
              end: dateArg.describe("Last day of the period (YYYY-MM-DD), included."),
              workdays: z.number().min(0).max(10_000).optional().describe("Days worked in that country in the period. Omitted: Monday to Friday days are counted, and the result says so."),
            }),
          )
          .min(1)
          .max(20)
          .describe("Where the employee worked between grant and vest, e.g. [{country:\"us\",start:\"2024-01-01\",end:\"2024-12-31\",workdays:220},{country:\"uk\",start:\"2025-01-01\",end:\"2025-06-30\",workdays:120}]."),
        salaries: z.record(z.string(), z.number().min(0).max(1_000_000_000)).optional().describe('Regular annual salary per country in that country\'s currency, e.g. {"us":150000,"uk":80000} (marginal rates and contribution ceilings; a missing country is estimated as if there were no other income there).'),
        options: z
          .record(z.string(), z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])))
          .optional()
          .describe('Per-country options of that country\'s equity or supplemental module, e.g. {"us":{"filing_status":"mfj","region":"ny"},"ca":{"region":"on"},"de":{"tax_class":3}}; also region and instrument. list_countries with the country shows its options.'),
        residence: z.string().max(60).optional().describe("Tax residence at the event. Default: the country of the period that contains event_date."),
        grant_country: z.string().max(60).optional().describe("Country where the employee worked at grant (Singapore's rule). Default: from the periods."),
        us_citizen: z.boolean().optional().describe("US citizen: the US taxes worldwide income whatever the residence. Default false."),
      }),
      outputSchema: CrossBorderOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => crossBorderEquity(client, args),
  );

  const destinationArg = z
    .string()
    .min(2)
    .max(40)
    .optional()
    .describe(`Importing country (required, or give importer): ${DESTINATIONS_HINT}. Names work too ("United Kingdom", "Germany").`);
  const importerArg = z.string().min(2).max(40).optional().describe("Alias of destination (the importing country).");

  server.registerTool(
    "calculate_import_duty",
    {
      title: "Calculate import duty and landed cost",
      description:
        `Duties and taxes on one import, as of the tariff's version date: the third-country (MFN) duty or, with proof_of_origin, the lowest preferential duty under a trade agreement; extra duties in force for the origin (anti-dumping, countervailing, safeguard, US Section 301); excise (UK); import VAT (UK, or the EU member state's standard rate); US entry fees; and the landed cost. Destinations: ${DESTINATIONS_HINT}. Each line has its measure, legal instrument and source. A duty that cannot be computed (a specific duty without quantity, an exporter-specific anti-dumping duty without additional_code) is shown as not computed and totals.complete is false with the reasons. Use get_tariff to find the 10-digit code. The figures are an estimate, not a customs ruling: TARIC is not legally binding, and the customs authority makes the final determination.`,
      inputSchema: z.object({
        destination: destinationArg,
        importer: importerArg,
        origin: z.string().min(2).max(40).describe('Country of origin of the goods (ISO code or name), e.g. "cn", "India".'),
        hs_code: z.string().min(4).max(14).describe('The 10-digit commodity code of the importing tariff (a shorter prefix works when it matches one line only), e.g. "0901210000"; dots and spaces are ignored.'),
        customs_value: z.number().positive().max(1_000_000_000).describe("Customs value in the tariff's currency: CIF (price plus transport and insurance to the border) in GBP for the UK and EUR for the EU; the transaction value in USD for the US; INR for India."),
        quantity: z.number().min(0).max(1_000_000_000).optional().describe("Quantity in unit, for specific duties and excise (give unit too)."),
        unit: z.string().max(30).optional().describe('Unit of quantity: kg, g, tonne, 100 kg, l, hl, items, 1000 items, pairs, m, m2, m3, or the tariff\'s own unit (e.g. "% vol/hl").'),
        proof_of_origin: z.boolean().optional().describe("true when the goods have a valid proof of origin for a preference: the lowest preferential duty is used instead of MFN. Default false."),
        additional_code: z.union([z.string().max(20), z.array(z.string().max(4)).max(4)]).optional().describe("Additional codes declared with the commodity code (up to 4): the exporter's code for exporter-specific anti-dumping or countervailing duties (e.g. 8A95)."),
        documents: z.union([z.string().max(60), z.array(z.string().max(4)).max(10)]).optional().describe("Document (certificate) codes declared with the goods (up to 10), e.g. D008 for the invoice that gives an EU exporter its own anti-dumping rate."),
        excise_code: z.string().max(4).optional().describe("UK excise additional code where several apply (e.g. X311)."),
        vat_code: z.string().max(4).optional().describe("UK VAT additional code for another VAT rate (e.g. VATZ zero rate, VATR reduced rate)."),
        transport: z.enum(["vessel", "air", "truck", "rail", "mail", "other"]).optional().describe("US only: how the goods arrive; vessel adds the harbor maintenance fee."),
      }),
      outputSchema: ImportDutyOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => importDuty(client, args),
  );

  server.registerTool(
    "get_tariff",
    {
      title: "Look up tariff lines by commodity code",
      description:
        `The importing country's tariff lines for a commodity code or HS prefix: description, MFN duty, tariff preferences with their agreements and quotas, suspensions, extra duties (anti-dumping and others, grouped by exporter additional code), import VAT, excise and other charges, each in the tariff's own wording, as of the tariff's version date. Tariffs: ${DESTINATIONS_HINT}. With origin, only the measures for that origin and the best preferential rate. Paginated: pass nextCursor as cursor for more lines. Not a customs ruling.`,
      inputSchema: z.object({
        destination: destinationArg,
        importer: importerArg,
        hs_code: z.string().min(2).max(14).describe('Commodity code: an HS prefix (2, 4, 6 or 8 digits) or the full 10-digit code, e.g. "0901" or "8471.30"; dots and spaces are ignored.'),
        origin: z.string().min(2).max(40).optional().describe("Country of origin (ISO code or name): keeps only the measures that apply to it and adds the best preferential rate."),
        limit: z.number().int().min(1).max(25).optional().describe("Lines per page (1 to 25, default 10)."),
        cursor: z.string().max(40).optional().describe("nextCursor from the previous call, with the same destination, hs_code and origin."),
      }),
      outputSchema: TariffOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => tariff(client, args),
  );

  server.registerTool(
    "list_trade_agreements",
    {
      title: "List trade agreements and preference schemes",
      description:
        `Every trade agreement and preference scheme in an importing country's tariff (free trade agreements, customs unions, GSP and DCTS tiers, US special programs): id, official title, type, parties, signing date and the origin countries it covers. With partner (an origin country) or agreement (an id from get_tariff), also the rules of origin and the official links. Tariffs: ${DESTINATIONS_HINT}. Agreements are directional: these are the preferences for imports into the destination.`,
      inputSchema: z.object({
        destination: destinationArg,
        importer: importerArg,
        partner: z.string().min(2).max(40).optional().describe("Only agreements covering this origin country (ISO code or name)."),
        agreement: z.string().max(80).optional().describe('One agreement: its id (e.g. "eu-gb-tca", "gb-in-ceta") or words of its title.'),
      }),
      outputSchema: AgreementsOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => tradeAgreements(client, args),
  );

  server.registerTool(
    "get_tax_tables",
    {
      title: "Get official tax tables",
      description:
        `Official tax tables for a country and year: income tax bands, allowances, employee and employer social security rates and thresholds, and for many countries corporate, property, transfer and other taxes, each with its official source and the date it was checked. Available for all ${COVERAGE.taxTables} countries, including those without calculations. Filter with group or sections for long tables.`,
      inputSchema: z.object({
        country: countryArg,
        year: z.string().max(10).optional().describe('Tax year, e.g. "2026" or "2025-26". Default: latest.'),
        region: z.string().max(60).optional().describe("Regional table, e.g. a US state (ca), Canadian province (qc), UK nation (scotland), Swiss canton, Spanish community."),
        group: z.enum(["income-tax", "employee", "employer", "other"]).optional().describe("Only sections of this group."),
        sections: z.array(z.string().max(80)).max(30).optional().describe("Only these section ids (from sectionIndex)."),
      }),
      outputSchema: TaxTablesOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => taxTables(client, args),
  );

  server.registerTool(
    "search_tax_facts",
    {
      title: "Search tax facts",
      description: `Every tax-table figure as a fact tagged with its tax type, jurisdiction and level of government, each with its value (rate, amount or bands), validity dates, status and official source. Filter by country, tax_type (a code or dotted prefix: income.pit, payroll.ss, consumption.), jurisdiction (gb-sct, us-ca, ca-on), level and year, across all ${COVERAGE.taxTables} countries; for example every US state sales tax rate, or one country's income tax bands. Paginated: pass nextCursor as cursor.`,
      inputSchema: z.object({
        country: z.string().max(60).optional().describe("Country short code or name. Default: every country."),
        tax_type: z
          .string()
          .max(80)
          .optional()
          .describe("Tax type code or dotted prefix, e.g. income.pit, payroll.ss (every social security branch), consumption. (every consumption tax), consumption.sales.state. An unknown type returns the list of top-level types."),
        jurisdiction: z.string().max(40).optional().describe("Jurisdiction id, exact: gb, gb-sct, us-ca, ca-on (ISO 3166-1/3166-2 based)."),
        level: z.enum(["national", "state", "county", "municipal", "special_district"]).optional().describe("Tier of government that levies the tax."),
        year: z.string().max(10).optional().describe('Tax year (e.g. "2026" or "2026-27"), or "latest" for each country\'s current year. Default: every year served.'),
        limit: z.number().int().min(1).max(100).optional().describe("Facts per page (1 to 100, default 25)."),
        cursor: z.string().max(40).optional().describe("nextCursor from the previous call, with the same filters."),
      }),
      outputSchema: FactsOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => searchFacts(client, args),
  );

  server.registerTool(
    "get_tax_calendar",
    {
      title: "Get the tax calendar",
      description: `A country's tax calendar: the tax year in force (dates, calendar or fiscal, days remaining), when the next tax year starts, other tax periods, every change already enacted or officially announced for the next 24 months (effective date, what changes, status and the official source) and the last and next budget dates (next budget "not announced" unless the government has announced it). Nothing is estimated. Without country: one line per country (${COVERAGE.taxCalendar} countries). With region (US state, Canadian province, UK nation…), that region's changes too.`,
      inputSchema: z.object({
        country: z.string().max(60).optional().describe("Country short code or name. Omit for every country."),
        region: z.string().max(60).optional().describe("Region code or name for a country with regional tax tables (us: state code; ca: province; uk: scotland or wales). Needs country."),
      }),
      outputSchema: TaxCalendarOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => taxCalendar(client, args),
  );

  server.registerTool(
    "get_tax_treaties",
    {
      title: "Get double taxation treaty rates",
      description:
        "A country's double taxation treaties (DTAs, DTAAs) as CalcBloc stores them, each read from an official copy (the partner country's tax authority or treasury): the maximum withholding tax the source country may charge on dividends (and the lower rate for a qualifying shareholding), interest, royalties and fees for technical services, each with its condition, article and the article's wording; each country's method of relief from double taxation (credit or exemption); signature and entry-into-force dates; whether the MLI modifies the treaty; and the source. Stored for India (its treaties with the United States, Singapore, the United Kingdom, Japan, Australia and Austria); another country returns the list of countries with treaties. With partner, one treaty. Nothing is computed: a lower domestic rate, beneficial ownership, the MLI principal purpose test and anti-abuse rules still apply. Returns the official source URLs and the calcbloc.com page; not tax advice.",
      inputSchema: z.object({
        country: z.string().min(2).max(60).describe('Country whose treaties to list: short code or English name, e.g. "in" or "India".'),
        partner: z.string().min(2).max(60).optional().describe('Only the treaty with this country: ISO code or English name, e.g. "us", "uk" (or "gb"), "Singapore".'),
      }),
      outputSchema: TaxTreatiesOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => taxTreaties(client, args),
  );

  server.registerTool(
    "get_irs_interest_rates",
    {
      title: "Get IRS quarterly interest rates",
      description:
        "The IRS interest rates under IRC 6621 for each calendar quarter from 2020: the underpayment rate (one figure for individuals and corporations, also the rate of the estimated tax penalty), the large corporate underpayment rate, the non-corporate and corporate overpayment rates and the rate on the part of a corporate overpayment over $10,000. Each quarter cites its Revenue Ruling and Internal Revenue Bulletin on irs.gov. With date, the quarter in force on that day; with year, that year's quarters. Only quarters the IRS has published are returned: nothing is projected. Needs CalcBloc API 1.14.",
      inputSchema: z.object({
        year: z.number().int().min(2000).max(2100).optional().describe("Calendar year, e.g. 2026. Omit for every stored quarter."),
        date: dateArg.optional().describe("A day (YYYY-MM-DD): returns the quarter in force on that day. Not with year."),
      }),
      outputSchema: IrsRatesOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => irsInterestRates(client, args),
  );

  server.registerTool(
    "calculate_estimated_tax_penalty",
    {
      title: "Calculate the US estimated tax penalty (Form 2210)",
      description:
        "The IRS penalty for underpaying estimated tax (IRC 6654) for an individual, by the regular method of Form 2210, for tax years 2024, 2025 and 2026 (default: the latest). Works out the required annual payment (the smaller of 90% of this year's tax and 100% of last year's, or 110% when last year's AGI was over $150,000, $75,000 married filing separately), the exceptions (tax under $1,000, no tax last year, withholding covers it), the four installments, payments applied to the earliest unpaid installment, and the penalty on each installment day by day at the IRS quarterly underpayment rate (simple interest; 366-day years in leap years; due dates on weekends or legal holidays move to the next business day). Withholding counts as paid evenly unless withholding_dates is actual. Not covered: Schedule AI (annualized income), waivers, farmers and fishers (Form 2210-F), estates and trusts, Form 1040-NR filers without wages, disaster postponements. Returns each installment's periods and rates with their Revenue Rulings, the official sources and the calcbloc.com page. An estimate, not tax advice. Needs CalcBloc API 1.14.",
      inputSchema: z.object({
        tax_year: z.number().int().min(2000).max(2100).optional().describe("Tax year: 2024, 2025 or 2026 (default: the latest the API covers)."),
        filing_status: z.string().max(40).optional().describe('single (default), mfj, mfs, hoh or qss; names such as "Married filing jointly" also work. mfs uses the $75,000 AGI threshold.'),
        tax: z.number().min(0).max(1_000_000_000).describe("Tax for the year, Form 2210 line 4: tax after credits plus other taxes such as self-employment tax, minus refundable credits (USD)."),
        withholding: z.number().min(0).max(1_000_000_000).optional().describe("Federal income tax withheld for the year (line 6), counted as paid in four equal parts on the due dates. Leave out with withholding_dates=actual."),
        prior_year_tax: z.number().min(0).max(1_000_000_000).describe("Last year's tax as Form 2210 line 8 figures it (before the 110% rule)."),
        prior_year_agi: z.number().min(0).max(10_000_000_000).describe("Adjusted gross income on last year's return."),
        payments: z
          .array(
            z.object({
              date: dateArg.describe("Date paid (YYYY-MM-DD), in the tax year or the next."),
              amount: z.number().min(0).max(1_000_000_000),
              type: z.enum(["estimated", "withholding"]).optional().describe("estimated (default) or withholding (only with withholding_dates=actual)."),
            }),
          )
          .max(PENALTY_MAX_PAYMENTS)
          .optional()
          .describe(`Estimated tax payments with their dates, at most ${PENALTY_MAX_PAYMENTS}, in any order. Include a prior-year overpayment applied to this year as a payment on April 15, and tax paid with the return on the day it was paid.`),
        withholding_dates: z.enum(["even", "actual"]).optional().describe("even (default): withholding spread over the four due dates. actual (Form 2210 box D): give each withholding amount as a payment of type withholding."),
        filed_by_jan31: z.boolean().optional().describe("The return was filed and all tax paid by January 31 of the next year (February 1, 2027 for 2026): no penalty on the January installment."),
        prior_year_full_year: z.boolean().optional().describe("Last year's return covered 12 months (default true); otherwise only 90% of this year's tax counts."),
        prior_year_resident: z.boolean().optional().describe("US citizen or resident for all of last year (default true); needed for the no-tax-last-year exception."),
      }),
      outputSchema: PenaltyOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => estimatedTaxPenalty(client, args),
  );

  /* API 1.15: tax authority interest rates and late payment interest. */

  const taxYearLabel = z.string().regex(/^\d{4}-\d{2}$/, "Use the form 2025-26.");
  const amountArg = z.number().min(0).max(1_000_000_000);
  const datedPayments = (what: string) =>
    z
      .array(z.object({ date: dateArg.describe("Date paid (YYYY-MM-DD)."), amount: amountArg }))
      .max(INTEREST_MAX_PAYMENTS)
      .optional()
      .describe(`${what}, at most ${INTEREST_MAX_PAYMENTS}, in any order; add up payments made on the same day.`);

  server.registerTool(
    "get_hmrc_interest_rates",
    {
      title: "Get HMRC late payment and repayment interest rates (UK)",
      description:
        "HMRC's late payment and repayment interest rates for the main UK taxes (Income Tax, National Insurance contributions, Capital Gains Tax, Stamp Duty Land Tax, VAT for periods from 2023 and other main taxes) as dated ranges from 21 August 2018, copied from HMRC's published table on GOV.UK; with table ct-instalments, the Corporation Tax quarterly instalment payment rates. Late payment interest is Bank Rate plus 4% from 6 April 2025 (plus 2.5% before); repayment interest Bank Rate minus 1% with a 0.5% floor. With tax_year (UK tax years 6 April to 5 April, e.g. 2026-27), only the ranges in force during it; from and to filter by date. Each range cites its GOV.UK source, and the rules quote HMRC's guidance. Only published rates are returned: nothing is projected. The rates are official figures; any interest worked out from them is an estimate, not tax advice. Needs CalcBloc API 1.15.",
      inputSchema: z.object({
        tax_year: taxYearLabel.optional().describe("UK tax year, e.g. 2026-27 (6 April 2026 to 5 April 2027). Omit for every stored range."),
        from: dateArg.optional().describe("Only ranges in force on or after this date (YYYY-MM-DD)."),
        to: dateArg.optional().describe("Only ranges in force on or before this date (YYYY-MM-DD)."),
        table: z.enum(["main", "ct-instalments"]).optional().describe("main (default): late payment and repayment interest. ct-instalments: Corporation Tax quarterly instalment payment rates."),
      }),
      outputSchema: HmrcRatesOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => hmrcInterestRates(client, args),
  );

  server.registerTool(
    "calculate_hmrc_late_payment_interest",
    {
      title: "Calculate UK Self Assessment late payment interest and penalties (HMRC)",
      description:
        "Late payment interest and late payment penalties on UK Self Assessment (Income Tax) payments for tax years 2023-24 to 2026-27 (default: the year whose balancing payment is due next): the first payment on account (31 January in the tax year), the second (31 July after it) and the balancing payment (31 January after it), each with the date it was or will be paid. Interest is simple, day by day at HMRC's published late payment rate (amount × rate × days ÷ 365, or 366 in a leap year), one line per rate change and calendar year. Penalties: the standard 5% of tax unpaid at 30 days, 6 months and 12 months, or with penalty_regime mtd the Making Tax Digital for Income Tax penalties (2024-25 volunteers; 2025-26 and 2026-27). Days after the rates were last checked use the rate then in force, and the answer says so. Not covered: amendments and assessments with later due dates, reduced payments on account, Time to Pay, reasonable excuse, interest on penalties, late filing penalties. Rates and rules from HMRC (GOV.UK and HMRC manuals), cited in the answer with the calcbloc.com page. An estimate, not tax advice. Needs CalcBloc API 1.15.",
      inputSchema: z.object({
        tax_year: taxYearLabel.optional().describe("Self Assessment tax year: 2023-24, 2024-25, 2025-26 or 2026-27 (default: the one whose balancing payment is due next)."),
        penalty_regime: z.enum(["standard", "mtd"]).optional().describe("standard (default): 5% at 30 days, 6 and 12 months. mtd: the Making Tax Digital for Income Tax penalties (from 2024-25)."),
        mtd_first_year: z.boolean().optional().describe("With penalty_regime mtd: the first tax year under the new penalties (30 days instead of 15 before a penalty)."),
        poa1_amount: amountArg.optional().describe("First payment on account (GBP). Give with poa1_paid_on."),
        poa1_paid_on: dateArg.optional().describe("Date the first payment on account was or will be paid in full (YYYY-MM-DD)."),
        poa2_amount: amountArg.optional().describe("Second payment on account (GBP). Give with poa2_paid_on."),
        poa2_paid_on: dateArg.optional().describe("Date the second payment on account was or will be paid in full."),
        balancing_amount: amountArg.optional().describe("Balancing payment (GBP). Give with balancing_paid_on."),
        balancing_paid_on: dateArg.optional().describe("Date the balancing payment was or will be paid in full."),
      }),
      outputSchema: HmrcLatePaymentOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => hmrcLatePaymentInterest(client, args),
  );

  server.registerTool(
    "get_india_advance_tax_rules",
    {
      title: "Get India advance tax due dates and interest rules (234A/B/C, 423/424/425)",
      description:
        "India's advance tax instalments (15%, 45%, 75% and 100% of the tax by 15 June, 15 September, 15 December and 15 March; presumptive income all by 15 March) and the rules of the interest for paying late or short: sections 234A, 234B and 234C of the Income-tax Act, 1961 for financial years 2024-25 and 2025-26, and sections 423, 424 and 425 of the Income-tax Act, 2025 from tax year 2026-27. Each rule gives its section in both Acts and its official source (the Acts, the Finance Act and the Income-tax Rules in the Gazette of India) with a quote. Also the ₹10,000 threshold, the senior citizen exemption, the relief for capital gains and dividends, the return due dates and rounding (rule 119A / rule 269). Late return interest (234A/423) is not computed by CalcBloc for every year; the answer says when and why. Rules only, nothing is computed; interest worked out from them is an estimate, not tax advice. Needs CalcBloc API 1.15.",
      inputSchema: z.object({
        year: taxYearLabel.optional().describe("2024-25, 2025-26 (financial years, 1961 Act) or 2026-27 (tax year, 2025 Act). Omit for every year, newest first."),
      }),
      outputSchema: IndiaRulesOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => indiaAdvanceTax(client, args),
  );

  server.registerTool(
    "calculate_india_advance_tax_interest",
    {
      title: "Calculate India interest on advance tax (234B/234C, 424/425) and late returns",
      description:
        "The interest an Indian taxpayer owes for short or late advance tax in one year: section 234C/425 (deferment of each instalment: 3% of the June, September and December shortfall, 1% of the March shortfall, none when 12% and 36% were paid by June and September), section 234B/424 (1% a month from 1 April when less than 90% of the tax was paid in advance) and, where CalcBloc computes it, section 234A (1% a month for a late return), month by month. Financial years 2024-25 and 2025-26 under the Income-tax Act, 1961; tax year 2026-27 under the Income-tax Act, 2025 (default: the latest). Amounts are rounded down to a multiple of ₹100 and part of a month counts as a full month. Handles presumptive income (one instalment), the senior citizen exemption and the relief for capital gains, dividends and other income that could not be estimated earlier. Not covered: assessments and reassessments, updated returns, waivers, advance tax ordered by the Assessing Officer, due dates moved by CBDT orders. Rules from the Acts, Finance Act and Income-tax Rules in the Gazette of India, cited in the answer with the calcbloc.com page. An estimate, not tax advice. Needs CalcBloc API 1.15.",
      inputSchema: z.object({
        year: taxYearLabel.optional().describe("2024-25, 2025-26 or 2026-27 (default: the latest)."),
        net_tax: z.number().min(0).max(100_000_000_000).describe("Tax on the total income for the year (with surcharge and cess) less TDS/TCS and foreign tax relief, in INR."),
        payments: z
          .array(z.object({ date: dateArg.describe("Date paid (YYYY-MM-DD), within the year."), amount: z.number().min(0).max(100_000_000_000) }))
          .max(INTEREST_MAX_PAYMENTS)
          .optional()
          .describe(`Advance tax payments with their dates, at most ${INTEREST_MAX_PAYMENTS}, in any order; tax paid by 31 March counts as advance tax.`),
        presumptive: z.boolean().optional().describe("Presumptive business or professional income (s.44AD/44ADA, or s.58 of the 2025 Act): one instalment by 15 March."),
        senior_no_business: z.boolean().optional().describe("Resident individual aged 60 or more in the year with no business or professional income: no advance tax is payable."),
        balance_paid_on: dateArg.optional().describe("Date the rest of the tax (self-assessment tax) is paid in full; default 31 July after the year."),
        return_filed_on: dateArg.optional().describe("Date the return is filed (late return interest, only for years where CalcBloc computes it)."),
        due_date_kind: z
          .enum(["other", "businessNoAudit", "audit", "transferPricing"])
          .optional()
          .describe("Which return due date applies: other (default, 31 July), businessNoAudit (31 August), audit (31 October), transferPricing (30 November)."),
        special_income_tax: z.number().min(0).max(100_000_000_000).optional().describe("Tax on capital gains, dividends or other income that could not be estimated earlier (relief from 234C/425 interest), in INR."),
        special_income_arose: dateArg.optional().describe("Date that income arose; needed with special_income_tax."),
      }),
      outputSchema: IndiaInterestOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => indiaAdvanceTaxInterest(client, args),
  );

  server.registerTool(
    "get_ird_uomi_rates",
    {
      title: "Get Inland Revenue use of money interest rates (New Zealand)",
      description:
        "Inland Revenue's use of money interest (UOMI) rates for New Zealand by effective date, from the rates in force on 1 January 2020: the underpayment rate charged on unpaid tax and the overpayment rate paid on overpaid tax. Each period cites the regulations that set it (with the date made) and its official source; the rules quote Inland Revenue on daily simple interest (tax × rate × days ÷ 365) and the $100 threshold. With year (calendar year), only the rates in force during it; from and to filter by date. Only published rates are returned: nothing is projected. The rates are official figures; any interest worked out from them is an estimate, not tax advice. Needs CalcBloc API 1.15.",
      inputSchema: z.object({
        year: z.number().int().min(2000).max(2100).optional().describe("Calendar year, e.g. 2026. Omit for every stored period."),
        from: dateArg.optional().describe("Only rates in force on or after this date (YYYY-MM-DD)."),
        to: dateArg.optional().describe("Only rates in force on or before this date (YYYY-MM-DD)."),
      }),
      outputSchema: UomiRatesOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => irdUomiRates(client, args),
  );

  server.registerTool(
    "calculate_nz_provisional_tax_interest",
    {
      title: "Calculate New Zealand provisional tax interest and late payment penalties",
      description:
        "Use of money interest and late payment penalties on New Zealand provisional tax for an individual with a 31 March balance date on the standard option, for tax years 2025, 2026 and 2027 (each named after the 31 March it ends on; default: the latest whose third instalment has passed). Works out the standard instalments (last year's RIT + 5%, or RIT of two years ago + 10% when a tax agent's extension meant last year's return was filed late), the $60,000 RIT rule (under $60,000 interest runs only from the end-of-year due date; $60,000 or more from each instalment date), daily simple interest at Inland Revenue's rates (amount × rate × days ÷ 365, none on $100 or less) and the 1% + 4% late payment penalties. Not covered: estimation, ratio and AIM options, other balance dates, new provisional taxpayers, tax pooling, remission. Rates and rules from Inland Revenue (IR289 and the UOMI regulations), cited in the answer with the calcbloc.com page. An estimate, not tax advice. Needs CalcBloc API 1.15.",
      inputSchema: z.object({
        year: z.number().int().min(2000).max(2100).optional().describe("Tax year ending 31 March: 2025, 2026 or 2027 (default: the latest the API calculates)."),
        rit: amountArg.describe("Residual income tax for the year (NZD): tax on taxable income less PAYE and other credits."),
        prior_rit: amountArg.describe("Last year's RIT (NZD). Standard provisional tax = prior_rit + 5%; none when it is $5,000 or less."),
        agent_extension: z.boolean().optional().describe("A tax agent with an extension of time: end-of-year tax due 7 April instead of 7 February."),
        prior_return_filed: z
          .enum(["by-p1", "by-p2", "by-p3", "after-p3"])
          .optional()
          .describe("With agent_extension: when last year's return was filed relative to this year's instalments (by-p1 default: by 28 August; by-p2: by 15 January; by-p3: by 7 May; after-p3). Instalments due before it was filed use rit_two_years_ago + 10%."),
        rit_two_years_ago: amountArg.optional().describe("RIT of two years ago (NZD); needed with prior_return_filed other than by-p1."),
        interest_to: dateArg.optional().describe("Last day of the interest calculation (default: the later of the last payment and the end-of-year tax payable-by date)."),
        payments: datedPayments("Provisional and end-of-year tax payments with their dates (NZD)"),
      }),
      outputSchema: NzProvisionalOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => nzProvisionalTaxInterest(client, args),
  );

  server.registerTool(
    "get_sars_interest_rates",
    {
      title: "Get SARS interest rates (South Africa: prescribed rate, credit amounts, official rate)",
      description:
        "The South African Revenue Service Tables of Interest Rates as dated ranges from 2019: Table 1, the prescribed rate on outstanding taxes (also the rate on late and underpaid provisional tax); Table 2, the rate SARS pays on credit amounts; Table 3, the official rate of interest for low-interest loans to employees (repo rate plus 1%). Every range cites the SARS table it was read from, and each table quotes the SARS rule that links it. With year (year of assessment, 1 March to the end of February; 2027 = 1 March 2026 to 28 February 2027), only the ranges in force during it; from and to filter by date. Only published rates are returned: nothing is projected. The rates are official figures; any interest worked out from them is an estimate, not tax advice. Needs CalcBloc API 1.15.",
      inputSchema: z.object({
        table: z.enum(["table1", "table2", "table3"]).optional().describe("table1 (prescribed rate), table2 (credit amounts) or table3 (official rate). Default: all three."),
        year: z.number().int().min(2000).max(2100).optional().describe("Year of assessment, e.g. 2027 (1 March 2026 to 28 February 2027)."),
        from: dateArg.optional().describe("Only ranges in force on or after this date (YYYY-MM-DD)."),
        to: dateArg.optional().describe("Only ranges in force on or before this date (YYYY-MM-DD)."),
      }),
      outputSchema: SarsRatesOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => sarsInterestRates(client, args),
  );

  server.registerTool(
    "calculate_sars_provisional_tax_penalty",
    {
      title: "Calculate South Africa provisional tax penalties and interest (SARS)",
      description:
        "Provisional tax penalties and interest for a South African individual with a February year end, for the 2025, 2026 and 2027 years of assessment (default 2026): the 10% late payment penalty (Fourth Schedule paragraph 27), interest on late payments (s89bis(2)), the 20% underestimation penalty (paragraph 20: the 80% test over R1 million, the 90% and basic amount test up to R1 million, reduced by the second-period late payment penalty) and interest on underpayment from the day after the effective date to the day before the assessment (s89quat(2)). Interest is simple, at the SARS Table 1 rate for each day, ÷ 365. Payments are given with their period (first, second or top_up) and date. Not covered: companies and trusts, other year ends, increases of an estimate by SARS, remission. Rates and rules from SARS (the provisional tax guide, the Fourth Schedule and the interest tables), cited in the answer with the calcbloc.com page. An estimate, not tax advice. Needs CalcBloc API 1.15.",
      inputSchema: z.object({
        year: z.number().int().min(2000).max(2100).optional().describe("Year of assessment: 2025, 2026 or 2027 (2027 = 1 March 2026 to 28 February 2027; default 2026)."),
        age_group: z.enum(["under65", "65to74", "75plus"]).optional().describe("Age on the last day of the year of assessment (sets the rebates); default under65."),
        taxable_income: amountArg.describe("Taxable income as finally determined (ZAR), without retirement fund lump sums and severance benefits."),
        basic_amount: amountArg.optional().describe("The basic amount for the second estimate (paragraph 19(1)(d)); 0 (default) when there is none."),
        first_estimate: amountArg.describe("Taxable income estimated on the first-period IRP6 (ZAR)."),
        second_estimate: amountArg.describe("Taxable income estimated on the second-period IRP6 (ZAR)."),
        second_estimate_on_time: z.boolean().optional().describe("The second IRP6 was submitted within four months after the year end (default true); if not, it counts as a nil estimate."),
        paye_first_period: amountArg.optional().describe("Employees' tax (PAYE) deducted in the first six months."),
        paye_year: amountArg.optional().describe("Employees' tax (PAYE) deducted in the whole year."),
        medical_credit: amountArg.optional().describe("Medical scheme fees tax credit for the year."),
        first_due: amountArg.optional().describe("Override: provisional tax payable for the first period (the IRP6 figure)."),
        second_due: amountArg.optional().describe("Override: provisional tax payable for the second period."),
        assessment_date: dateArg.describe("Date of the assessment (ITA34): interest on underpayment runs to the day before."),
        payments: z
          .array(
            z.object({
              period: z.enum(["first", "second", "top_up"]).describe("first, second or top_up (the voluntary third payment)."),
              date: dateArg.describe("Date the payment reached SARS (YYYY-MM-DD)."),
              amount: amountArg,
            }),
          )
          .max(INTEREST_MAX_PAYMENTS)
          .optional()
          .describe(`Provisional tax payments with their period and date, at most ${INTEREST_MAX_PAYMENTS}.`),
      }),
      outputSchema: SarsPenaltyOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => sarsProvisionalTaxPenalty(client, args),
  );

  server.registerTool(
    "get_cra_interest_rates",
    {
      title: "Get CRA prescribed interest rates (Canada)",
      description:
        "The Canada Revenue Agency's prescribed interest rates for each calendar quarter from 2021 Q4: the rate on overdue taxes, CPP contributions and EI premiums (also the instalment interest rate, compounded daily), the rates paid on non-corporate and corporate overpayments, the rate for taxable benefits on employee and shareholder loans, and the rate for corporate pertinent loans or indebtedness (PLOI). Each quarter cites the CRA announcement it was read from, and the rules quote the CRA on daily compounding and the offset method. With year, that year's quarters; from and to filter by date. Only published quarters are returned: nothing is projected. The rates are official figures; any interest worked out from them is an estimate, not tax advice. Needs CalcBloc API 1.15.",
      inputSchema: z.object({
        year: z.number().int().min(2000).max(2100).optional().describe("Calendar year, e.g. 2026. Omit for every stored quarter."),
        from: dateArg.optional().describe("Only quarters in force on or after this date (YYYY-MM-DD)."),
        to: dateArg.optional().describe("Only quarters in force on or before this date (YYYY-MM-DD)."),
      }),
      outputSchema: CraRatesOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => craInterestRates(client, args),
  );

  server.registerTool(
    "calculate_cra_instalment_interest",
    {
      title: "Calculate Canadian instalment interest and penalty (CRA)",
      description:
        "Instalment interest on late or short Canadian personal income tax instalments for tax years 2024, 2025 and 2026 (default: the latest whose balance-due day has a published rate): the $3,000 ($1,800 in Quebec) requirement test, the required instalments under the current-year, prior-year and no-calculation options, the CRA's offset method (A − B to the April 30 balance-due day, compounded daily at the prescribed rate for overdue taxes, charged when over $25) on the option with the least interest, the instalment penalty (ITA 163.1: half of the interest above the greater of $1,000 and 25% of the no-payment interest), and interest on a balance owing after April 30. Weekend due dates move to the next business day. Interest stops at the last day with a published CRA rate, and the answer says so. Not covered: farmers and fishers, a death in the year, Quebec provincial instalments, interest relief. Rates and rules from the CRA (canada.ca), cited in the answer with the calcbloc.com page. An estimate, not tax advice. Needs CalcBloc API 1.15.",
      inputSchema: z.object({
        year: z.number().int().min(2000).max(2100).optional().describe("Tax year: 2024, 2025 or 2026 (default: the latest whose balance-due day has a published rate)."),
        quebec: z.boolean().optional().describe("Resident in Quebec on December 31 (instalment threshold $1,800 instead of $3,000)."),
        net_tax_owing: amountArg.describe("Net tax owing for the tax year (CAD; line 21 of the CRA instalment chart)."),
        cpp_ei: amountArg.optional().describe("CPP contributions and EI premiums payable on self-employment and other earnings for the tax year."),
        prior_net_tax_owing: amountArg.describe("Net tax owing for the previous year (CAD)."),
        prior_cpp_ei: amountArg.optional().describe("CPP and EI payable on self-employment for the previous year."),
        second_prior_net_tax_owing: amountArg.describe("Net tax owing two years before the tax year (CAD)."),
        second_prior_cpp_ei: amountArg.optional().describe("CPP and EI payable on self-employment two years before the tax year."),
        received_reminder: z.boolean().optional().describe("Received a CRA instalment reminder showing an amount to pay (default true; the CRA charges instalment interest only then)."),
        payments: datedPayments("Instalment payments with the date the CRA received them, up to April 30 of the next year (CAD)"),
        balance_owing: amountArg.optional().describe("Tax still unpaid after the April 30 balance-due day (CAD); give with balance_paid_on."),
        balance_paid_on: dateArg.optional().describe("Day the balance owing was or will be paid; not after the last day with a published CRA rate."),
      }),
      outputSchema: CraInstalmentOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => craInstalmentInterest(client, args),
  );

  server.registerTool(
    "get_ato_interest_rates",
    {
      title: "Get ATO general and shortfall interest charge rates (Australia)",
      description:
        "The Australian Taxation Office's general interest charge (GIC) rates from July–September 1999 and shortfall interest charge (SIC) rates from April–June 2005 to the latest published quarter. Each quarter has the annual rate and the daily rate exactly as the ATO publishes them, the income year and the ATO source page; the rules quote the Taxation Administration Act 1953 and the Income Tax Assessment Act 1997. GIC is the base interest rate plus 7 percentage points, SIC plus 3; both compound daily. With income_year (1 July to 30 June, e.g. 2026-27), only its quarters; charge picks one; from and to filter by date. Only published quarters are returned: nothing is projected. The rates are official figures; any interest worked out from them is an estimate, not tax advice. Needs CalcBloc API 1.15.",
      inputSchema: z.object({
        charge: z.enum(["gic", "sic"]).optional().describe("gic or sic; both when omitted."),
        income_year: taxYearLabel.optional().describe("Australian income year, e.g. 2026-27 (1 July 2026 to 30 June 2027)."),
        from: dateArg.optional().describe("Only quarters in force on or after this date (YYYY-MM-DD)."),
        to: dateArg.optional().describe("Only quarters in force on or before this date (YYYY-MM-DD)."),
      }),
      outputSchema: AtoRatesOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => atoInterestRates(client, args),
  );

  server.registerTool(
    "calculate_ato_interest_charge",
    {
      title: "Calculate the ATO general or shortfall interest charge (Australia)",
      description:
        "The Australian Taxation Office's general interest charge (GIC) on an amount paid late, with up to 8 part-payments, or the shortfall interest charge (SIC) on extra income tax from an amended assessment. The charge compounds daily at the ATO's published daily rate for each quarter: GIC from the due date to the day before the balance is paid in full, SIC from the original due date to the day before the notice of amended assessment. Works for any period from July 1999 (GIC) or April 2005 (SIC) to the latest quarter the ATO has published; later end dates are refused. Returns the charge, the balance and a breakdown by quarter. Remission is not modelled, and GIC and SIC are not deductible for income years from 1 July 2025. Rates and rules from the ATO and the Acts on legislation.gov.au, cited in the answer with the calcbloc.com page. An estimate, not tax advice. Needs CalcBloc API 1.15.",
      inputSchema: z.object({
        charge: z.enum(["gic", "sic"]).optional().describe("gic (default): general interest charge on an amount paid late. sic: shortfall interest charge on extra tax from an amended assessment."),
        amount: z.number().min(0).max(10_000_000_000).describe("AUD. GIC: the amount unpaid on its due date. SIC: the shortfall (additional tax on the amended assessment)."),
        due_date: dateArg.describe("GIC: the date the amount was due. SIC: the date tax under the first assessment was due."),
        end_date: dateArg.describe("GIC: the date the balance is paid in full (GIC runs to the day before). SIC: the date of the notice of amended assessment (SIC runs to the day before)."),
        payments: datedPayments("GIC only: part-payments on or after due_date and before end_date (AUD)"),
      }),
      outputSchema: AtoChargeOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => atoInterestCharge(client, args),
  );

  /* API 1.16: tax interest for the Netherlands, Germany, Ireland, Japan, Spain and Italy. */

  const calendarYear = (what: string) => z.number().int().min(2000).max(2100).optional().describe(what);

  server.registerTool(
    "get_belastingrente_rates",
    {
      title: "Get Dutch tax interest (belastingrente) and collection interest (invorderingsrente) percentages",
      description:
        "The Belastingdienst's belastingrente percentages from 1 January 2012 (for all taxes except corporate tax and allowances, and for corporate tax) and its invorderingsrente percentages charged on late payment (from 2013) and paid on late refunds (from June 2020), by effective date, with the table cells as printed on belastingdienst.nl. Corporate tax rows from 2022 also give the higher percentage applied before the Hoge Raad ruling of 16 January 2026 (ECLI:NL:HR:2026:59), after which the general percentage applies. With year (calendar year, 2012 to 2026), only the percentages in force during it; table picks one table; from and to filter by date. The rules quote the Belastingdienst and the AWR and Invorderingswet 1990 (30/360 day count, the € 49 invorderingsrente threshold). Only published percentages are returned: nothing is projected. The rates are official figures; any interest worked out from them is an estimate, not tax advice. Needs CalcBloc API 1.16.",
      inputSchema: z.object({
        table: z
          .enum(["general", "corporate", "collection", "collection-refund"])
          .optional()
          .describe("general (belastingrente, all taxes except corporate tax and allowances), corporate (belastingrente, corporate tax), collection (invorderingsrente charged) or collection-refund (invorderingsrente paid). All four when omitted."),
        year: calendarYear("Calendar year, 2012 to 2026: only the percentages in force on at least one day of it."),
        from: dateArg.optional().describe("Only percentages in force on or after this date (YYYY-MM-DD)."),
        to: dateArg.optional().describe("Only percentages in force on or before this date (YYYY-MM-DD)."),
      }),
      outputSchema: BelastingrenteRatesOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => belastingrenteRates(client, args),
  );

  server.registerTool(
    "calculate_belastingrente",
    {
      title: "Calculate Dutch tax interest (belastingrente) on an income tax or corporate tax assessment",
      description:
        "Belastingrente on a Dutch income tax (inkomstenbelasting) or corporate tax (vennootschapsbelasting) assessment for tax years 2022, 2023, 2024 and 2025 (default 2023): whether it applies (none when the assessment follows a return received before 1 May for income tax or 1 June for corporate tax, or a provisional assessment follows a request received before 1 May), the interest period from 1 July after the tax year to 6 weeks after the assessment date (1 month for an additional assessment; capped at 19 weeks after the return or 14/12 weeks after a request), and the interest at the Belastingdienst's percentages, counted 30 days a month and 360 a year, each rate period rounded down to whole euros. Reproduces the Belastingdienst's worked examples. Assessments dated before 1 July after the tax year, and periods past the last published percentage, are refused with the reason. Not covered: financial years other than the calendar year, earlier provisional assessments, payments before the assessment, interest paid to the taxpayer. Rates and rules from the Belastingdienst and the AWR, cited in the answer with the calcbloc.com page. An estimate, not tax advice. Needs CalcBloc API 1.16.",
      inputSchema: z.object({
        tax: z.enum(["income", "corporate"]).optional().describe("income (inkomstenbelasting, default) or corporate (vennootschapsbelasting, financial year = calendar year)."),
        tax_year: z.number().int().min(2000).max(2100).optional().describe("Tax year: 2022, 2023, 2024 or 2025 (default 2023). Belastingrente starts on 1 July of the next year."),
        assessment: z.enum(["final", "provisional", "additional"]).optional().describe("final (aanslag, default), provisional (voorlopige aanslag) or additional (navorderingsaanslag)."),
        basis: z
          .enum(["return", "request", "inspector"])
          .optional()
          .describe("What the assessment follows: return (the return as filed), request (your request: provisional or additional only) or inspector (the inspector's own figures, default)."),
        amount: z.number().min(0).max(10_000_000_000).describe("Tax to pay on the assessment (EUR)."),
        assessment_date: dateArg.describe("Date on the assessment (dagtekening), on or after 1 July of the year after the tax year."),
        received_date: dateArg.optional().describe("Date the return or request was received; needed with basis return or request."),
      }),
      outputSchema: BelastingrenteOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => belastingrente(client, args),
  );

  server.registerTool(
    "get_germany_tax_interest_rates",
    {
      title: "Get German tax interest rates (§ 233a and § 238 AO) and the late-payment surcharge (§ 240 AO)",
      description:
        "Interest on German tax arrears and refunds after an assessment (Nachzahlungs- und Erstattungszinsen, § 233a with § 238(1a) Abgabenordnung) as dated ranges per full month: 0.5% to 31 December 2018, 0.15% from 1 January 2019 to 31 December 2026 and 0.3% from 1 January 2027 (Jahressteuergesetz 2026). Also the 0.5% a month of § 238(1) for deferral, evasion, litigation and suspension interest, the late-payment surcharge (Säumniszuschlag, § 240: 1% per started month on the arrears rounded down to 50 euros, three days of grace for transfers) and the day interest starts for tax years 2019 to 2025 (15 months after the year; extended for 2019 to 2024 by EGAO Art. 97 § 36). With date, the rate in force on that day (default today); with tax_year, only that year's interest start. Rates are monthly decimals as printed in the law; no annual rate is derived. The rules quote the AO and the BMF's AO-Handbuch. The rates are official figures; any interest worked out from them is an estimate, not tax advice. Needs CalcBloc API 1.16.",
      inputSchema: z.object({
        tax_year: z.number().int().min(2000).max(2100).optional().describe("Tax year 2019 to 2025: only its interest start."),
        date: dateArg.optional().describe("The date for the current rate (YYYY-MM-DD); default today."),
      }),
      outputSchema: GermanyRatesOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => germanyTaxInterestRates(client, args),
  );

  server.registerTool(
    "calculate_germany_late_payment",
    {
      title: "Calculate German interest after a tax assessment (§ 233a AO) or the late-payment surcharge (§ 240 AO)",
      description:
        "type interest (default): interest on extra tax (Nachzahlungszinsen) or on a refund (Erstattungszinsen) after a German tax assessment for tax years 2019 to 2025: the amount rounded down to 50 euros, full months from the tax year's interest start to the day the assessment is notified, 0.15% a month to 31 December 2026 and 0.3% from 1 January 2027 (split by interest days, 30 a month), rounded to whole euros in the taxpayer's favour, nothing under 10 euros. Needs tax_year and notified_on. type surcharge: the late-payment surcharge (Säumniszuschlag), 1% of the arrears rounded down to 50 euros for each started month after the due date, with three days of grace for transfers; needs due_date and paid_on (not for direct debit). Saturday and Sunday due dates move to the Monday; public holidays are not detected. Not covered: voluntary payments before the assessment, retroactive events and loss carry-backs, several refund payment dates, waivers. Rules from the Abgabenordnung and the BMF's AO-Handbuch, cited in the answer with the calcbloc.com page. An estimate, not tax advice. Needs CalcBloc API 1.16.",
      inputSchema: z.object({
        type: z.enum(["interest", "surcharge"]).optional().describe("interest (default): interest after an assessment (§ 233a AO). surcharge: late-payment surcharge (§ 240 AO)."),
        amount: z.number().min(0).max(1_000_000_000).describe("EUR. interest: the extra tax in the assessment, or the amount refunded. surcharge: the tax unpaid on the due date. Rounded down to a multiple of 50 euros."),
        tax_year: z.number().int().min(2000).max(2100).optional().describe("interest: the tax year, 2019 to 2025 (required)."),
        notified_on: dateArg.optional().describe("interest: the day the assessment was notified (Bekanntgabe), which ends the interest period (required)."),
        direction: z.enum(["payable", "refund"]).optional().describe("interest: payable (default, Nachzahlungszinsen) or refund (Erstattungszinsen)."),
        agriculture: z.boolean().optional().describe("interest: income or corporation tax with predominant agricultural and forestry income (later interest start)."),
        paid_on: dateArg
          .optional()
          .describe("interest with direction refund: the day the refunded tax was paid (interest starts no earlier). surcharge: the day the payment counts as received (credit date for a transfer, day received for cash or a cheque); required unless payment_method is direct_debit."),
        due_date: dateArg.optional().describe("surcharge: the due date (required)."),
        payment_method: z
          .enum(["transfer", "cash", "cheque", "direct_debit"])
          .optional()
          .describe("surcharge: transfer (default; three days of grace), cash or cheque (no grace; a cheque counts as paid three days after receipt) or direct_debit (paid on the due date)."),
      }),
      outputSchema: GermanyLatePaymentOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => germanyLatePayment(client, args),
  );

  server.registerTool(
    "get_revenue_interest_rates",
    {
      title: "Get Irish Revenue interest rates on late payment and repayments (Ireland)",
      description:
        "The daily simple-interest rates Ireland's Revenue Commissioners charge on late payment, as dated ranges by tax head: income tax, corporation tax and capital gains tax (TCA 1997 s.1080, from 1963; 0.0219% a day since 1 July 2009), employer PAYE, PRSI, USC and LPT (s.991), VAT (VATCA 2010 s.114), RCT (s.530Q) and capital acquisitions tax (CATCA 2003 s.51), and the rate Revenue pays on repayments (s.865A, 0.011% a day). Each row gives the percentage as printed and its statute or Revenue manual; the rules quote the T × D × P formula and Revenue's guidelines. schedule picks one tax head; with date, only the rate in force on that day. Rates as set in law: nothing is projected. The rates are official figures; any interest worked out from them is an estimate, not tax advice. Needs CalcBloc API 1.16.",
      inputSchema: z.object({
        schedule: z
          .enum(["income-corporation-cgt", "employer", "vat", "rct", "cat", "repayment"])
          .optional()
          .describe("income-corporation-cgt (s.1080), employer (PAYE, PRSI, USC and LPT deducted from pay, s.991), vat, rct, cat, or repayment (interest Revenue pays, s.865A). All when omitted."),
        date: dateArg.optional().describe("Only the rate in force on this date (YYYY-MM-DD) for each tax head."),
      }),
      outputSchema: RevenueRatesOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => revenueInterestRates(client, args),
  );

  server.registerTool(
    "calculate_ireland_preliminary_tax_interest",
    {
      title: "Calculate Irish preliminary tax and interest on late income tax (Revenue, Form 11)",
      description:
        "The Form 11 preliminary tax test for a self-assessed individual in Ireland for tax years 2023, 2024, 2025 and 2026 (default 2025): preliminary tax paid by 31 October (or Revenue's ROS date when paying and filing through ROS) must reach the least of 90% of the year's tax, 100% of the previous year's and, by direct debit, 105% of the year before's. When the test fails, all the year's tax counts as due on 31 October of the tax year (TCA 1997 s.959AO(3)). Interest is s.1080 simple interest at 0.0219% a day for each day after the due date up to the day of payment, rounded down to the cent. Give up to 8 payments with dates; they are matched in date order, preliminary tax first. Not covered: late filing surcharges, amended assessments, capital gains tax. Rates and rules from the Taxes Consolidation Act 1997 and Revenue, cited in the answer with the calcbloc.com page. An estimate, not tax advice. Needs CalcBloc API 1.16.",
      inputSchema: z.object({
        year: z.number().int().min(2000).max(2100).optional().describe("Tax year: 2023, 2024, 2025 or 2026 (default 2025)."),
        tax_payable: amountArg.describe("Income tax payable for the year with USC and PRSI (the Form 11 self-assessment), after credits and tax deducted (EUR)."),
        prior_year_tax_payable: amountArg.describe("The same for the previous tax year (0 if not a chargeable person then)."),
        pre_preceding_year_tax_payable: amountArg.optional().describe("The same for the year before that; used only with direct_debit (the 105% test, not if nil)."),
        direct_debit: z.boolean().optional().describe("Pays preliminary tax by direct debit (allows the 105% test)."),
        direct_debit_amount: amountArg.optional().describe("Preliminary tax paid by direct debit with every debit made as scheduled: treated as paid on 31 October."),
        ros: z.boolean().optional().describe("Pays and files through ROS (default true): payments by Revenue's extended date count as on time."),
        payments: datedPayments("Payments with their dates (EUR), on or after 1 January of the tax year; preliminary tax and balance alike"),
        interest_to: dateArg.optional().describe("Date to work out interest to on tax the payments do not cover (YYYY-MM-DD); needed only then."),
      }),
      outputSchema: IrelandPreliminaryOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => irelandPreliminaryTaxInterest(client, args),
  );

  server.registerTool(
    "get_japan_delinquency_tax_rates",
    {
      title: "Get Japan delinquency tax (entaizei) rates by year (National Tax Agency)",
      description:
        "Japan's delinquency tax (延滞税) rates for each calendar year from 2014 to the latest year the National Tax Agency has published, as the NTA publishes them: the rate up to the payment deadline and for two months after it, and the rate after that. Each year also has the NTA's interest tax (利子税) and refund addition (還付加算金) rates and, from 2023, the average lending rate notified by the Minister of Finance. With year, only that year. The rules quote the Act on General Rules for National Taxes and the Act on Special Measures Concerning Taxation (rates, ÷ 365 also in leap years, rounding). Only published years are returned: nothing is projected. The rates are official figures; any delinquency tax worked out from them is an estimate, not tax advice. Needs CalcBloc API 1.16.",
      inputSchema: z.object({
        year: calendarYear("Calendar year, 2014 to the latest published (2027 in API 1.16)."),
      }),
      outputSchema: JapanRatesOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => japanDelinquencyTaxRates(client, args),
  );

  server.registerTool(
    "calculate_japan_delinquency_tax",
    {
      title: "Calculate Japan delinquency tax (entaizei) on national tax paid late",
      description:
        "Japan's delinquency tax (延滞税) on national tax paid after its statutory deadline, as the National Tax Agency calculates it: the lower rate up to two months after the payment deadline (納期限), the higher rate after, each day at the NTA's rate for its calendar year, ÷ 365, with the NTA's rounding (tax to ¥10,000, each rate's amount to the yen, the total to ¥100, nothing under ¥1,000). Handles on-time, late and amended returns, corrections and determinations, and the one-year exclusion period for amended returns and corrections (art. 61(1)). One payment only; payment dates up to the last day with a published NTA rate. Not covered: part-payments, exemptions (art. 63), the art. 61(2) exclusion. Rates and rules from the NTA and the Acts on e-Gov, cited in the answer with the calcbloc.com page. An estimate, not tax advice. Needs CalcBloc API 1.16.",
      inputSchema: z.object({
        tax_amount: z.number().min(0).max(100_000_000_000).describe("The national tax paid late (本税), in yen. Rounded down to ¥10,000 for the calculation."),
        statutory_deadline: dateArg.describe("Statutory payment deadline (法定納期限), as it applies (moved to the next working day when it falls on a weekend or holiday). Delinquency tax runs from the day after it."),
        payment_date: dateArg.describe("The day the tax is paid in full (counted); at most the last day with a published NTA rate."),
        filing: z
          .enum(["on_time", "late_return", "amended_return", "correction", "determination"])
          .optional()
          .describe("How the tax was set: on_time (default; return filed on time, paid late), late_return, amended_return, correction (更正) or determination (決定). Sets the payment deadline."),
        filing_date: dateArg.optional().describe("late_return or amended_return: the day it was filed (the payment deadline)."),
        notice_date: dateArg.optional().describe("correction or determination: the day the notice was sent (the payment deadline is one month after the following day)."),
        original_return: z.enum(["on_time", "late"]).optional().describe("amended_return or correction: whether the original return was filed on time (default) or late."),
        original_filing_date: dateArg.optional().describe("original_return late: the day the late return was filed."),
        fraud: z.boolean().optional().describe("amended_return or correction: tax evaded by deception or fraud, so no days are excluded."),
      }),
      outputSchema: JapanDelinquencyOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => japanDelinquencyTax(client, args),
  );

  server.registerTool(
    "get_spain_interest_rates",
    {
      title: "Get Spain late-payment interest (interés de demora) and legal interest rates by year",
      description:
        "Spain's tax late-payment interest rate (interés de demora, Ley 58/2003 General Tributaria art. 26.6) and legal interest rate (interés legal del dinero) for each calendar year from 2015, as the State budget law (Ley de Presupuestos Generales del Estado) prints them. In years without a new budget law the previous one stays in force (Constitución art. 134.4); each year lists the law(s) and additional provision in force, with dates and BOE references, and the Agencia Tributaria's statement of the rate. With year, only that year. Not the commercial late-payment rate. Only stored years are returned: nothing is projected. The rates are official figures; any interest worked out from them is an estimate, not tax advice. Needs CalcBloc API 1.16.",
      inputSchema: z.object({
        year: calendarYear("Calendar year, 2015 to 2026."),
      }),
      outputSchema: SpainRatesOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => spainInterestRates(client, args),
  );

  server.registerTool(
    "calculate_spain_late_filing_surcharge",
    {
      title: "Calculate the Spanish late filing surcharge (recargo por declaración extemporánea)",
      description:
        "The surcharge on a Spanish tax return filed late without a prior request from the tax authorities (Ley 58/2003 General Tributaria art. 27), for filing deadlines in 2023, 2024, 2025 and 2026: 1% plus 1% for each full month of delay (months counted date to date), or 15% after 12 months with late-payment interest (interés de demora) from the end of those 12 months to the filing date, at each calendar year's rate. The 25% reduction (art. 27.5) applies unless reduction is false. Not covered: enforcement-period surcharges when the tax is not paid, the exemption for regularising identical facts in other periods, the Basque and Navarre tax administrations. Rates and rules from the BOE and the Agencia Tributaria, cited in the answer with the calcbloc.com page. An estimate, not tax advice. Needs CalcBloc API 1.16.",
      inputSchema: z.object({
        amount: z.number().min(0).max(10_000_000_000).describe("Tax payable on the late return (importe a ingresar), without interest or penalties (EUR)."),
        deadline: dateArg.describe("Last day of the filing period (YYYY-MM-DD), in 2023 to 2026."),
        filing_date: dateArg.describe("Day the return is filed (after the deadline, up to 2027-12-31). Interest after 12 months needs a published rate for every day."),
        reduction: z.boolean().optional().describe("true (default): the tax is paid in full when filing and the surcharge on time, so the surcharge is reduced by 25%. false: no reduction."),
      }),
      outputSchema: SpainSurchargeOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => spainLateFilingSurcharge(client, args),
  );

  server.registerTool(
    "get_italy_legal_interest_rates",
    {
      title: "Get Italy's legal interest rate (tasso legale) by year",
      description:
        "Italy's legal interest rate (saggio degli interessi legali, art. 1284 of the Civil Code) for each calendar year from 2015 to the latest year with a published decree (2027 in API 1.16: 3.4%), as fixed by the decree of the Minister of Economy and Finance published in the Gazzetta Ufficiale, with the decree, the Gazzetta issue and its ELI link. The rate applies from 1 January of the year; it is the rate of the interest added under ravvedimento operoso, and the rules quote the Agenzia delle Entrate's formula. With year, only that year. Only years with a published decree are returned: nothing is projected. The rates are official figures; any interest worked out from them is an estimate, not tax advice. Needs CalcBloc API 1.16.",
      inputSchema: z.object({
        year: calendarYear("Calendar year, 2015 to the latest with a published decree (2027 in API 1.16)."),
      }),
      outputSchema: ItalyRatesOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => italyLegalInterestRates(client, args),
  );

  server.registerTool(
    "calculate_ravvedimento_operoso",
    {
      title: "Calculate Italian ravvedimento operoso (reduced penalty and interest on a late tax payment)",
      description:
        "Ravvedimento operoso on an Italian tax paid late or not paid (omesso o tardivo versamento), due dates from 1 January 2023: the reduced penalty (art. 13 D.Lgs. 471/1997 and art. 13 D.Lgs. 472/1997, as amended by D.Lgs. 87/2024 for violations from 1 September 2024: 25% base penalty instead of 30%, halved up to 90 days late, one fifteenth per day up to 15 days late; reductions 1/10, 1/9, 1/8, 1/7 and, after an audit report or draft assessment, 1/5, 1/6 or 1/4) and the interest at the legal rate day by day, split by calendar year (tax × rate × days ÷ 36500, as in the Agenzia delle Entrate formula). Payments up to the end of the last year with a published legal rate. Not covered: partial payments (ravvedimento parziale); ravvedimento is barred once a liquidation or assessment notice has been served. Rates and rules from Normattiva, the Gazzetta Ufficiale and the Agenzia delle Entrate, cited in the answer with the calcbloc.com page. An estimate, not tax advice. Needs CalcBloc API 1.16.",
      inputSchema: z.object({
        amount: z.number().min(0).max(10_000_000_000).describe("Tax not paid on the due date (imposta non versata), in EUR."),
        due_date: dateArg.describe("Date the tax was due (YYYY-MM-DD), from 2023-01-01. Due dates from 1 September 2024 follow the new penalties."),
        payment_date: dateArg.describe("Date the tax, penalty and interest are paid, after due_date and at most the end of the last year with a published legal rate."),
        stage: z
          .enum(["spontaneous", "after_pvc", "after_schema", "after_pvc_schema"])
          .optional()
          .describe("spontaneous (default): before any audit or notice. after_pvc: after a tax audit report (1/5). after_schema: after a draft assessment not preceded by an audit report (1/6, violations from 1 September 2024). after_pvc_schema: after a draft assessment following an audit report (1/4, violations from 1 September 2024)."),
        deadline_basis: z
          .enum(["years", "returns"])
          .optional()
          .describe("years (default): the 1/8 reduction runs to one year after the due date (before September 2024, the 1/7 to two years). returns: to the deadline of the tax return for the year of the violation (and of the following year), given in return_deadline and next_return_deadline."),
        return_deadline: dateArg.optional().describe("deadline_basis returns: deadline of the tax return for the year in which the violation was committed."),
        next_return_deadline: dateArg.optional().describe("deadline_basis returns, violations before 1 September 2024 only: deadline of the return for the following year."),
      }),
      outputSchema: RavvedimentoOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => ravvedimentoOperoso(client, args),
  );

  server.registerTool(
    "list_countries",
    {
      title: "List supported countries",
      description:
        `Countries CalcBloc covers (${COVERAGE.summary}), their current tax year, and which tools work for each. With a country, also its regions (and whether they are required) and the country-specific options accepted by calculate_take_home_pay and calculate_employer_cost.`,
      inputSchema: z.object({ country: z.string().max(60).optional().describe("Country code or name for details.") }),
      outputSchema: ListCountriesOutput,
      annotations: { ...READ_ONLY },
    },
    async (args) => listCountries(client, args),
  );
}

