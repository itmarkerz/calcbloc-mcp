import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as z from "zod/v4";
import { CalcBlocClient } from "../src/api.js";
import { SERVER_INSTRUCTIONS } from "../src/constants.js";
import {
  atoInterestCharge,
  atoInterestRates,
  craInstalmentInterest,
  craInterestRates,
  hmrcInterestRates,
  hmrcLatePaymentInterest,
  indiaAdvanceTax,
  indiaAdvanceTaxInterest,
  irdUomiRates,
  nzProvisionalTaxInterest,
  registerTools,
  sarsInterestRates,
  sarsProvisionalTaxPenalty,
} from "../src/tools.js";
import { mockFetch, type MockReply } from "./mock-api.js";

/**
 * 0.8.0: API 1.15. Twelve tools on the interest rates and late payment interest of HMRC (UK), India's advance tax,
 * Inland Revenue (New Zealand), SARS (South Africa), the CRA (Canada) and the ATO (Australia). The fixtures are answers
 * of the site's API code on branch feat/interest-all (handleApiRequest with an in-memory store and key), since 1.15.0
 * is not live yet. No test reaches the network.
 */
const client = (override?: (url: URL) => MockReply | undefined) => {
  const m = mockFetch(override);
  return { api: new CalcBlocClient({ apiUrl: "https://calcbloc.test/api/v1", fetch: m.fetch }), calls: m.calls };
};
const text = (r: { content: { text: string }[] }) => r.content.map((c) => c.text).join("\n");
const sc = (r: { structuredContent?: Record<string, unknown> }) => r.structuredContent as Record<string, any>;

type Tool = { name: string; description: string; inputSchema: z.ZodType; outputSchema: z.ZodType; annotations?: Record<string, unknown> };
function tools(): Tool[] {
  const out: Tool[] = [];
  const fake = { registerTool: (name: string, def: Omit<Tool, "name">) => out.push({ name, ...def }) };
  registerTools(fake as never, client().api);
  return out;
}
const tool = (name: string) => tools().find((t) => t.name === name)!;
type JsonSchema = { properties: Record<string, { enum?: string[]; description?: string; type?: string }>; required?: string[] };
const schema = (name: string) => z.toJSONSchema(tool(name).inputSchema) as JsonSchema;

/** Keys of the structured content that the output schema does not declare (MCP clients reject them). */
type Js = { anyOf?: Js[]; properties?: Record<string, Js>; additionalProperties?: boolean | Js; items?: Js };
function undeclared(schema: Js, value: unknown, path = ""): string[] {
  if (schema.anyOf) {
    const each = schema.anyOf.map((s) => undeclared(s, value, path));
    return each.some((e) => !e.length) ? [] : each[0]!;
  }
  if (Array.isArray(value)) return schema.items ? value.flatMap((v, i) => undeclared(schema.items!, v, `${path}/${i}`)) : [];
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([k, v]) => {
      const sub = schema.properties?.[k];
      if (sub) return undeclared(sub, v, `${path}/${k}`);
      if (schema.additionalProperties === false) return [`${path}/${k}`];
      return typeof schema.additionalProperties === "object" ? undeclared(schema.additionalProperties, v, `${path}/${k}`) : [];
    });
  }
  return [];
}
const conforms = (name: string, value: unknown) => {
  const t = tool(name);
  const parsed = t.outputSchema.safeParse(value);
  expect(parsed.success, parsed.success ? "" : JSON.stringify(parsed.error.issues.slice(0, 3))).toBe(true);
  expect(undeclared(z.toJSONSchema(t.outputSchema) as Js, value)).toEqual([]);
};

/** Every answer: the credit, official sources on the authority's domain, and the calcbloc.com page with the referral tag. */
function credited(r: { content: { text: string }[]; structuredContent?: Record<string, unknown> }, domain: RegExp, page: string) {
  const s = sc(r);
  const t = text(r);
  expect(t).toContain("Data by CalcBloc");
  expect(t).toContain("not tax, legal or financial advice");
  expect(s.attribution).toBe("Data by CalcBloc");
  expect(s.calcblocUrl).toContain(`https://calcbloc.com${page}`);
  expect(s.calcblocUrl).toContain("utm_source=calcbloc-mcp");
  expect(s.sources.length).toBeGreaterThan(0);
  for (const src of s.sources) expect(src.url, src.url).toMatch(domain);
}

const NEW_TOOLS = [
  "get_hmrc_interest_rates",
  "calculate_hmrc_late_payment_interest",
  "get_india_advance_tax_rules",
  "calculate_india_advance_tax_interest",
  "get_ird_uomi_rates",
  "calculate_nz_provisional_tax_interest",
  "get_sars_interest_rates",
  "calculate_sars_provisional_tax_penalty",
  "get_cra_interest_rates",
  "calculate_cra_instalment_interest",
  "get_ato_interest_rates",
  "calculate_ato_interest_charge",
];

const GOV_UK = /^https:\/\/www\.gov\.uk\//;
const INDIA = /^https:\/\/(egazette\.gov\.in|www\.incometax\.gov\.in)\//;
const IRD = /^https:\/\/www\.(ird|taxpolicy\.ird)\.govt\.nz\//;
const SARS = /^https:\/\/www\.sars\.gov\.za\//;
const CRA = /^https:\/\/(www\.canada\.ca|laws-lois\.justice\.gc\.ca)\//;
const ATO = /^https:\/\/www\.(ato|legislation)\.gov\.au\//;

describe("schema: the 0.8.0 tools (API 1.15)", () => {
  it("twelve read-only tools after the IRS tools, each describing its country, years, official source and that it is not tax advice", () => {
    const names = tools().map((t) => t.name);
    const at = names.indexOf("calculate_estimated_tax_penalty");
    expect(names.slice(at + 1, at + 13)).toEqual(NEW_TOOLS);
    for (const n of NEW_TOOLS) {
      const t = tool(n);
      expect(t.annotations).toEqual({ readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true });
      expect(t.description, n).toContain("not tax advice");
      expect(t.description, n).toContain("Needs CalcBloc API 1.15.");
    }
    const words: Record<string, string[]> = {
      get_hmrc_interest_rates: ["HMRC", "GOV.UK", "Bank Rate", "ct-instalments", "nothing is projected"],
      calculate_hmrc_late_payment_interest: ["Self Assessment", "2023-24 to 2026-27", "Making Tax Digital", "An estimate"],
      get_india_advance_tax_rules: ["234A, 234B and 234C", "423, 424 and 425", "Gazette of India", "2024-25", "2026-27"],
      calculate_india_advance_tax_interest: ["234C/425", "234B/424", "2024-25 and 2025-26", "2026-27", "An estimate"],
      get_ird_uomi_rates: ["Inland Revenue", "New Zealand", "underpayment", "nothing is projected"],
      calculate_nz_provisional_tax_interest: ["New Zealand", "2025, 2026 and 2027", "$60,000", "An estimate"],
      get_sars_interest_rates: ["South African Revenue Service", "Table 1", "Table 3", "year of assessment"],
      calculate_sars_provisional_tax_penalty: ["South African", "2025, 2026 and 2027", "paragraph 20", "An estimate"],
      get_cra_interest_rates: ["Canada Revenue Agency", "2021 Q4", "compounded daily"],
      calculate_cra_instalment_interest: ["Canadian", "2024, 2025 and 2026", "offset method", "An estimate"],
      get_ato_interest_rates: ["Australian Taxation Office", "general interest charge", "shortfall interest charge"],
      calculate_ato_interest_charge: ["Australian Taxation Office", "compounds daily", "An estimate"],
    };
    for (const [n, list] of Object.entries(words)) for (const w of list) expect(tool(n).description, `${n}: ${w}`).toContain(w);
    for (const n of NEW_TOOLS) expect(SERVER_INSTRUCTIONS).toContain(n);
  });

  it("inputs: required fields, enums and at most eight payments", () => {
    const required: Record<string, string[]> = {
      get_hmrc_interest_rates: [],
      calculate_hmrc_late_payment_interest: [],
      get_india_advance_tax_rules: [],
      calculate_india_advance_tax_interest: ["net_tax"],
      get_ird_uomi_rates: [],
      calculate_nz_provisional_tax_interest: ["rit", "prior_rit"],
      get_sars_interest_rates: [],
      calculate_sars_provisional_tax_penalty: ["taxable_income", "first_estimate", "second_estimate", "assessment_date"],
      get_cra_interest_rates: [],
      calculate_cra_instalment_interest: ["net_tax_owing", "prior_net_tax_owing", "second_prior_net_tax_owing"],
      get_ato_interest_rates: [],
      calculate_ato_interest_charge: ["amount", "due_date", "end_date"],
    };
    for (const [n, req] of Object.entries(required)) expect(schema(n).required ?? [], n).toEqual(req);
    expect(schema("get_hmrc_interest_rates").properties.table!.enum).toEqual(["main", "ct-instalments"]);
    expect(schema("calculate_hmrc_late_payment_interest").properties.penalty_regime!.enum).toEqual(["standard", "mtd"]);
    expect(schema("calculate_india_advance_tax_interest").properties.due_date_kind!.enum).toEqual(["other", "businessNoAudit", "audit", "transferPricing"]);
    expect(schema("calculate_nz_provisional_tax_interest").properties.prior_return_filed!.enum).toEqual(["by-p1", "by-p2", "by-p3", "after-p3"]);
    expect(schema("get_sars_interest_rates").properties.table!.enum).toEqual(["table1", "table2", "table3"]);
    expect(schema("calculate_sars_provisional_tax_penalty").properties.age_group!.enum).toEqual(["under65", "65to74", "75plus"]);
    expect(schema("get_ato_interest_rates").properties.charge!.enum).toEqual(["gic", "sic"]);
    const nine = Array.from({ length: 9 }, () => ({ date: "2026-06-15", amount: 1 }));
    for (const n of ["calculate_india_advance_tax_interest", "calculate_nz_provisional_tax_interest", "calculate_cra_instalment_interest", "calculate_ato_interest_charge"]) {
      expect((tool(n).inputSchema as z.ZodObject).shape.payments.safeParse(nine).success, n).toBe(false);
    }
    expect(tool("get_hmrc_interest_rates").inputSchema.safeParse({ tax_year: "2026" }).success).toBe(false);
    expect(tool("calculate_ato_interest_charge").inputSchema.safeParse({ amount: 1, due_date: "1 May 2026", end_date: "2026-06-01" }).success).toBe(false);
  });

  it("the README lists the twelve tools", () => {
    const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
    for (const n of NEW_TOOLS) {
      expect(readme).toContain(`| \`${n}\` |`);
      expect(readme).toContain(`### \`${n}\``);
    }
    expect(readme).toContain("twenty-eight read-only tools");
  });
});

describe("behaviour and golden: United Kingdom (HMRC)", () => {
  it("get_hmrc_interest_rates: tax year 2026-27, newest first, 8% late payment and 3% repayment from 24 November 2026", async () => {
    const { api, calls } = client();
    const r = await hmrcInterestRates(api, { tax_year: "2026-27" });
    expect(r.isError, text(r)).toBeFalsy();
    expect(calls.at(-1)).toMatchObject({ path: "/hmrc-interest-rates", query: { tax_year: "2026-27" } });
    const s = sc(r);
    conforms("get_hmrc_interest_rates", s);
    expect(s.ranges.map((x: { effectiveFrom: string; latePayment: number }) => [x.effectiveFrom, x.latePayment])).toEqual([
      ["2026-01-09", 0.0775],
      ["2026-11-24", 0.08],
    ]);
    expect(s.current).toEqual({ effectiveFrom: "2026-11-24", latePayment: 0.08, repayment: 0.03 });
    expect(s.rules.map((x: { id: string }) => x.id)).toContain("simple_interest");
    const t = text(r);
    expect(t.indexOf("2026-11-24 onwards | 8% | 3%")).toBeLessThan(t.indexOf("2026-01-09 to 2026-11-23 | 7.75% | 2.75%"));
    credited(r, GOV_UK, "/uk/hmrc-interest-rates/2026-27");
  });

  it("get_hmrc_interest_rates: the Corporation Tax instalment table states its own current rates (API 1.15)", async () => {
    const { api } = client();
    const r = await hmrcInterestRates(api, { tax_year: "2026-27", table: "ct-instalments" });
    expect(r.isError, text(r)).toBeFalsy();
    const s = sc(r);
    conforms("get_hmrc_interest_rates", s);
    expect(s.current).toEqual({ effectiveFrom: "2026-11-16", underpaidInstalments: 0.065, overpaidInstalments: 0.0375 });
    const t = text(r);
    expect(t).toContain("Current rate on underpaid instalments 6.5% and on overpaid instalments 3.75%, from 2026-11-16.");
    expect(t).not.toMatch(/undefined|NaN/);
  });

  it("get_hmrc_interest_rates passes the filters and reports a bad tax year", async () => {
    const { api, calls } = client();
    await hmrcInterestRates(api, { from: "2026-01-01", to: "2026-12-31", table: "ct-instalments" });
    expect(calls.at(-1)!.query).toEqual({ from: "2026-01-01", to: "2026-12-31", table: "ct-instalments" });
    const bad = await hmrcInterestRates(api, { tax_year: "2025" });
    expect(bad.isError).toBe(true);
    expect(text(bad)).toContain("[invalid_parameter]");
  });

  it("calculate_hmrc_late_payment_interest: 2025-26 balancing payment 74 days late → £48.66 interest + £150 penalty", async () => {
    const { api, calls } = client();
    const r = await hmrcLatePaymentInterest(api, {
      tax_year: "2025-26",
      poa1_amount: 2000,
      poa1_paid_on: "2026-01-31",
      poa2_amount: 2000,
      poa2_paid_on: "2026-07-31",
      balancing_amount: 3000,
      balancing_paid_on: "2027-04-15",
    });
    expect(r.isError, text(r)).toBeFalsy();
    expect(calls.at(-1)).toMatchObject({ path: "/hmrc-late-payment-interest", query: { tax_year: "2025-26", poa1_amount: "2000", balancing_paid_on: "2027-04-15" } });
    const s = sc(r);
    conforms("calculate_hmrc_late_payment_interest", s);
    expect(s).toMatchObject({ taxYear: "2025-26", penaltyRegime: "standard", total: 198.66, totalInterest: 48.66, totalPenalties: 150, projected: true });
    expect(s.charges.at(-1)).toMatchObject({ charge: "balancing", daysLate: 74, interest: 48.66 });
    expect(s.penalties[0]).toMatchObject({ id: "standard-30-days", base: 3000, rate: 0.05, amount: 150 });
    const t = text(r);
    expect(t).toContain("tax year 2025-26 (standard penalties): GBP 198.66");
    expect(t).toContain("2027-02-01 to 2027-04-15: GBP 3,000.00 × 74 days ÷ 365 × 8% = GBP 48.66");
    credited(r, GOV_UK, "/uk/hmrc-late-payment-interest-calculator");
  });

  it("calculate_hmrc_late_payment_interest checks the payment pairs and reports API errors", async () => {
    const { api, calls } = client();
    const n = calls.length;
    expect((await hmrcLatePaymentInterest(api, {})).isError).toBe(true);
    const half = await hmrcLatePaymentInterest(api, { poa1_amount: 2000 });
    expect(text(half)).toContain("Give both poa1_amount and poa1_paid_on.");
    expect(calls.length).toBe(n);
    const mtd = await hmrcLatePaymentInterest(api, { tax_year: "2023-24", penalty_regime: "mtd", balancing_amount: 100, balancing_paid_on: "2025-03-01" });
    expect(calls.at(-1)!.query).toMatchObject({ penalty_regime: "mtd" });
    expect(mtd.isError).toBe(true);
    expect(text(mtd)).toContain("the Making Tax Digital penalties start with 2024-25");
  });
});

describe("behaviour and golden: India (advance tax)", () => {
  it("get_india_advance_tax_rules: 2026-27 under the Income-tax Act, 2025 (sections 423/424/425)", async () => {
    const { api, calls } = client();
    const r = await indiaAdvanceTax(api, { year: "2026-27" });
    expect(r.isError, text(r)).toBeFalsy();
    expect(calls.at(-1)).toMatchObject({ path: "/india-advance-tax", query: { year: "2026-27" } });
    const s = sc(r);
    conforms("get_india_advance_tax_rules", s);
    const y = s.years[0];
    expect(y).toMatchObject({ year: "2026-27", act: "Income-tax Act, 2025", sections: { lateReturn: "423", shortfall: "424", deferral: "425" }, threshold: 10000, seniorAge: 60 });
    expect(y.instalments.map((i: { requiredShare: number; rate: number }) => [i.requiredShare, i.rate])).toEqual([
      [0.15, 0.03],
      [0.45, 0.03],
      [0.75, 0.03],
      [1, 0.01],
    ]);
    expect(y.lateReturnInterest).toMatchObject({ computed: false, dueDates: { other: "2027-07-31", audit: "2027-10-31" } });
    expect(y.ruleSections.find((x: { rule: string }) => x.rule === "deferral_interest").correspondingSection).toBe("Income-tax Act, 1961, section 234C");
    expect(s.yearsAvailable).toEqual(["2024-25", "2025-26", "2026-27"]);
    const t = text(r);
    expect(t).toContain("- By 2026-06-15: 15% of the tax (no interest when 12% is paid); interest 3% of the shortfall");
    expect(t).toContain("not computed by CalcBloc for this year");
    credited(r, INDIA, "/india/advance-tax-due-dates/2026-27");
  });

  it("calculate_india_advance_tax_interest: 2026-27, ₹2,00,000 tax, ₹1,20,000 paid → ₹4,900 (425: ₹1,700; 424: ₹3,200; 423 not computed)", async () => {
    const { api, calls } = client();
    const r = await indiaAdvanceTaxInterest(api, {
      year: "2026-27",
      net_tax: 200000,
      payments: [
        { date: "2026-06-15", amount: 30000 },
        { date: "2026-09-15", amount: 50000 },
        { date: "2026-12-15", amount: 40000 },
      ],
      balance_paid_on: "2027-07-25",
    });
    expect(r.isError, text(r)).toBeFalsy();
    expect(calls.at(-1)).toMatchObject({
      path: "/india-advance-tax-interest",
      query: { year: "2026-27", net_tax: "200000", payment_1_date: "2026-06-15", payment_1_amount: "30000", payment_3_amount: "40000", balance_paid_on: "2027-07-25" },
    });
    const s = sc(r);
    conforms("calculate_india_advance_tax_interest", s);
    expect(s).toMatchObject({ year: "2026-27", totalInterest: 4900, advanceTaxPaid: 120000, liableToAdvanceTax: true, notLiableReason: null });
    expect(s.deferralInterest.instalments.map((i: { interest: number }) => i.interest)).toEqual([0, 0, 900, 800]);
    expect(s.shortfallInterest).toMatchObject({ section: "424", applies: true, amountForInterest: 80000, months: 4, interest: 3200, from: "2027-04-01", to: "2027-07-25" });
    expect(s.lateReturnInterest).toMatchObject({ section: "423", computed: false, interest: null });
    expect(s.lateReturnInterest.notComputedReason).toContain("NOT COMPUTED");
    const t = text(r);
    expect(t).toContain("India interest on advance tax, 2026-27 (Income-tax Act, 2025): INR 4,900.00");
    expect(t).toContain("4 month(s) at 1% on INR 80,000.00 from 2027-04-01 to 2027-07-25 = INR 3,200.00");
    expect(t).toContain("Late return (section 423): not computed.");
    credited(r, INDIA, "/india/advance-tax-interest-calculator");
  });

  it("calculate_india_advance_tax_interest passes the options and reports API errors", async () => {
    const { api, calls } = client();
    await indiaAdvanceTaxInterest(api, { net_tax: 1, presumptive: true, senior_no_business: false, return_filed_on: "2027-08-05", due_date_kind: "audit", special_income_tax: 100, special_income_arose: "2026-10-01" });
    expect(calls.at(-1)!.query).toEqual({ net_tax: "1", presumptive: "true", senior_no_business: "false", return_filed_on: "2027-08-05", due_date_kind: "audit", special_income_tax: "100", special_income_arose: "2026-10-01" });
    const bad = await indiaAdvanceTaxInterest(api, { year: "2026-27", net_tax: 200000, payments: [{ date: "2027-04-15", amount: 10 }] });
    expect(bad.isError).toBe(true);
    expect(text(bad)).toContain("payment_1_date must be from 2026-04-01 to 2027-03-31");
    const many = await indiaAdvanceTaxInterest(api, { net_tax: 1, payments: Array.from({ length: 9 }, () => ({ date: "2026-06-15", amount: 1 })) });
    expect(text(many)).toContain("At most 8 payments");
  });
});

describe("behaviour and golden: New Zealand (Inland Revenue)", () => {
  it("get_ird_uomi_rates: 2026, 8.97% underpayment and 2.25% overpayment from 16 January 2026 (SL 2025/310)", async () => {
    const { api, calls } = client();
    const r = await irdUomiRates(api, { year: 2026 });
    expect(r.isError, text(r)).toBeFalsy();
    expect(calls.at(-1)).toMatchObject({ path: "/ird-uomi-rates", query: { year: "2026" } });
    const s = sc(r);
    conforms("get_ird_uomi_rates", s);
    expect(s.periods.map((p: { instrumentRef: string; underpayment: number }) => [p.instrumentRef, p.underpayment])).toEqual([
      ["SL 2025/65", 0.0989],
      ["SL 2025/310", 0.0897],
    ]);
    expect(s.current).toEqual({ effectiveFrom: "2026-01-16", underpayment: 0.0897, overpayment: 0.0225 });
    expect(s).toMatchObject({ dayCountDivisor: 365, thresholdAmount: 100 });
    expect(text(r)).toContain("2026-01-16 onwards | 8.97% | 2.25% | Taxation (Use of Money Interest Rates) Amendment Regulations (No 2) 2025 (SL 2025/310, made 2025-12-08)");
    credited(r, IRD, "/new-zealand/ird-use-of-money-interest-rates/2026");
  });

  it("calculate_nz_provisional_tax_interest: 2026, RIT $72,000, $9,000 paid 9 February 2027 → $614.87", async () => {
    const { api, calls } = client();
    const r = await nzProvisionalTaxInterest(api, {
      year: 2026,
      rit: 72000,
      prior_rit: 60000,
      payments: [
        { date: "2025-08-28", amount: 21000 },
        { date: "2026-01-15", amount: 21000 },
        { date: "2026-05-07", amount: 21000 },
        { date: "2027-02-09", amount: 9000 },
      ],
    });
    expect(r.isError, text(r)).toBeFalsy();
    expect(calls.at(-1)).toMatchObject({ path: "/nz-provisional-tax-interest", query: { year: "2026", rit: "72000", prior_rit: "60000", payment_4_date: "2027-02-09", payment_4_amount: "9000" } });
    const s = sc(r);
    conforms("calculate_nz_provisional_tax_interest", s);
    expect(s).toMatchObject({ taxYear: 2026, interestRule: "60000-or-more", provisionalTax: 63000, debitInterest: 614.87, latePaymentPenalties: 0, totalInterestAndPenalties: 614.87 });
    expect(s.endOfYearTax).toMatchObject({ dueDate: "2027-02-07", payableBy: "2027-02-09", amount: 9000 });
    expect(s.interestPeriods).toEqual([expect.objectContaining({ from: "2026-05-08", to: "2027-02-09", days: 278, rate: 0.0897, interest: 614.87, instrumentRef: "SL 2025/310" })]);
    const t = text(r);
    expect(t).toContain("tax year 2026 (2025-04-01 to 2026-03-31; Standard option, 31 March balance date): NZD 614.87");
    expect(t).toContain("2026-05-08 to 2027-02-09: debit NZD 9,000.00 × 278 days ÷ 365 × 8.97% = NZD 614.87 (SL 2025/310)");
    credited(r, IRD, "/new-zealand/nz-provisional-tax-interest-calculator");
  });

  it("calculate_nz_provisional_tax_interest passes the agent options and reports an unsupported year", async () => {
    const { api, calls } = client();
    await nzProvisionalTaxInterest(api, { rit: 25000, prior_rit: 23740, agent_extension: true, prior_return_filed: "by-p3", rit_two_years_ago: 24000, interest_to: "2027-04-30" });
    expect(calls.at(-1)!.query).toEqual({ rit: "25000", prior_rit: "23740", agent_extension: "true", prior_return_filed: "by-p3", rit_two_years_ago: "24000", interest_to: "2027-04-30" });
    const old = await nzProvisionalTaxInterest(api, { year: 2024, rit: 72000, prior_rit: 60000 });
    expect(old.isError).toBe(true);
    expect(text(old)).toContain("[unsupported_year]");
  });
});

describe("behaviour and golden: South Africa (SARS)", () => {
  it("get_sars_interest_rates: the 2027 year of assessment, all three tables", async () => {
    const { api, calls } = client();
    const r = await sarsInterestRates(api, { year: 2027 });
    expect(r.isError, text(r)).toBeFalsy();
    expect(calls.at(-1)).toMatchObject({ path: "/sars-interest-rates", query: { year: "2027" } });
    const s = sc(r);
    conforms("get_sars_interest_rates", s);
    expect(s.tables.map((t: { id: string; currentRate: number }) => [t.id, t.currentRate])).toEqual([
      ["table1", 0.105],
      ["table2", 0.065],
      ["table3", 0.0825],
    ]);
    expect(s.tables[0].rows.map((x: { rate: number }) => x.rate)).toEqual([0.1025, 0.105]);
    expect(s.yearOfAssessment).toEqual({ year: 2027, start: "2026-03-01", end: "2027-02-28" });
    expect(text(r)).toContain("- 2026-09-01 onwards: 10.5%");
    credited(r, SARS, "/south-africa/sars-interest-rates/2027");
  });

  it("calculate_sars_provisional_tax_penalty: 2026 → R10,742.20 (penalties R10,027.20, interest R715)", async () => {
    const { api, calls } = client();
    const r = await sarsProvisionalTaxPenalty(api, {
      year: 2026,
      taxable_income: 520000,
      basic_amount: 450000,
      first_estimate: 400000,
      second_estimate: 400000,
      assessment_date: "2026-12-15",
      payments: [
        { period: "first", date: "2025-08-31", amount: 34636 },
        { period: "second", date: "2026-03-20", amount: 34636 },
        { period: "top_up", date: "2026-09-30", amount: 20000 },
      ],
    });
    expect(r.isError, text(r)).toBeFalsy();
    expect(calls.at(-1)).toMatchObject({
      path: "/sars-provisional-tax-penalty",
      query: { year: "2026", taxable_income: "520000", assessment_date: "2026-12-15", payment_2_period: "second", payment_2_date: "2026-03-20", payment_3_period: "top_up" },
    });
    const s = sc(r);
    conforms("calculate_sars_provisional_tax_penalty", s);
    expect(s).toMatchObject({ yearOfAssessment: 2026, total: 10742.2, penalties: 10027.2, interest: 715, normalTax: 106832 });
    expect(s.periods[1]).toMatchObject({ period: "second", due: 34636, latePaymentPenalty: 3463.6, interest: 194.53, payBy: "2026-02-27" });
    expect(s.underestimationPenalty).toMatchObject({ applies: true, test: "1-million-or-less", gross: 10027.2, reduction: 3463.6, penalty: 6563.6 });
    expect(s.underpaymentInterest).toMatchObject({ applies: true, shortfall: 24123.6, from: "2026-10-01", to: "2026-12-14", days: 75, interest: 520.47 });
    const t = text(r);
    expect(t).toContain("2026 year of assessment (2025-03-01 to 2026-02-28): ZAR 10,742.20");
    expect(t).toContain("Interest on underpayment (s89quat(2)): ZAR 24,123.60 from 2026-10-01 to 2026-12-14 (75 days) = ZAR 520.47");
    credited(r, SARS, "/south-africa/sars-provisional-tax-penalty-calculator");
  });

  it("calculate_sars_provisional_tax_penalty reports an unsupported year", async () => {
    const { api } = client();
    const old = await sarsProvisionalTaxPenalty(api, { year: 2024, taxable_income: 520000, first_estimate: 400000, second_estimate: 400000, assessment_date: "2026-12-15" });
    expect(old.isError).toBe(true);
    expect(text(old)).toContain("[unsupported_year]");
  });
});

describe("behaviour and golden: Canada (CRA)", () => {
  it("get_cra_interest_rates: 2026, 7% on overdue taxes every quarter", async () => {
    const { api, calls } = client();
    const r = await craInterestRates(api, { year: 2026 });
    expect(r.isError, text(r)).toBeFalsy();
    expect(calls.at(-1)).toMatchObject({ path: "/cra-interest-rates", query: { year: "2026" } });
    const s = sc(r);
    conforms("get_cra_interest_rates", s);
    expect(s.quarters.map((q: { quarter: string; overdueTaxes: number }) => [q.quarter, q.overdueTaxes])).toEqual([
      ["2026-Q1", 0.07],
      ["2026-Q2", 0.07],
      ["2026-Q3", 0.07],
      ["2026-Q4", 0.07],
    ]);
    expect(s.latestQuarter).toBe("2027-Q1");
    expect(s.rules.map((x: { id: string }) => x.id)).toEqual(["compounding", "offset_method", "daily_rate"]);
    const t = text(r);
    expect(t.indexOf("2026-Q4")).toBeLessThan(t.indexOf("2026-Q1"));
    credited(r, CRA, "/canada/cra-prescribed-interest-rates/2026");
  });

  it("calculate_cra_instalment_interest: 2025, two late payments → $233.36 on the no-calculation option", async () => {
    const { api, calls } = client();
    const r = await craInstalmentInterest(api, {
      year: 2025,
      net_tax_owing: 20000,
      prior_net_tax_owing: 16000,
      second_prior_net_tax_owing: 12000,
      payments: [
        { date: "2025-09-15", amount: 8000 },
        { date: "2025-12-15", amount: 8000 },
      ],
    });
    expect(r.isError, text(r)).toBeFalsy();
    expect(calls.at(-1)).toMatchObject({ path: "/canada-instalment-interest", query: { year: "2025", net_tax_owing: "20000", second_prior_net_tax_owing: "12000", payment_2_date: "2025-12-15" } });
    const s = sc(r);
    conforms("calculate_cra_instalment_interest", s);
    expect(s).toMatchObject({ taxYear: 2025, total: 233.36, instalmentInterest: 233.36, instalmentPenalty: 0, outcome: "interest", option: "no-calculation", interestA: 800.67, creditB: 567.31, complete: true, balanceOwing: null });
    expect(s.instalments.map((i: { required: number }) => i.required)).toEqual([3000, 3000, 5000, 5000]);
    expect(s.runningBalance[0]).toMatchObject({ from: "2025-03-15", to: "2025-03-31", days: 16, rate: 0.08, interest: 10.54, quarter: "2025-Q1" });
    const t = text(r);
    expect(t).toContain("Canada instalment interest, tax year 2025: CAD 233.36");
    expect(t).toContain("A (interest on the required instalments) CAD 800.67 − B (credit for payments) CAD 567.31 = CAD 233.36");
    credited(r, CRA, "/canada/canada-instalment-interest-calculator");
  });

  it("calculate_cra_instalment_interest needs balance_paid_on with balance_owing and reports an unsupported year", async () => {
    const { api, calls } = client();
    const n = calls.length;
    expect(text(await craInstalmentInterest(api, { net_tax_owing: 1, prior_net_tax_owing: 1, second_prior_net_tax_owing: 1, balance_owing: 500 }))).toContain("balance_owing needs balance_paid_on.");
    expect(calls.length).toBe(n);
    await craInstalmentInterest(api, { net_tax_owing: 1, prior_net_tax_owing: 1, second_prior_net_tax_owing: 1, quebec: true, received_reminder: false, cpp_ei: 2, prior_cpp_ei: 3, second_prior_cpp_ei: 4, balance_owing: 500, balance_paid_on: "2026-08-15" });
    expect(calls.at(-1)!.query).toMatchObject({ quebec: "true", received_reminder: "false", cpp_ei: "2", prior_cpp_ei: "3", second_prior_cpp_ei: "4", balance_owing: "500", balance_paid_on: "2026-08-15" });
    const old = await craInstalmentInterest(api, { year: 2023, net_tax_owing: 20000, prior_net_tax_owing: 16000, second_prior_net_tax_owing: 12000 });
    expect(old.isError).toBe(true);
    expect(text(old)).toContain("[unsupported_year]");
  });
});

describe("behaviour and golden: Australia (ATO)", () => {
  it("get_ato_interest_rates: the 2026-27 income year, GIC and SIC as published", async () => {
    const { api, calls } = client();
    const r = await atoInterestRates(api, { income_year: "2026-27" });
    expect(r.isError, text(r)).toBeFalsy();
    expect(calls.at(-1)).toMatchObject({ path: "/ato-interest-rates", query: { income_year: "2026-27" } });
    const s = sc(r);
    conforms("get_ato_interest_rates", s);
    expect(s.quarters.map((q: { charge: string; quarter: string; annualRate: number }) => [q.charge, q.quarter, q.annualRate])).toEqual([
      ["gic", "2026-Q3", 0.1143],
      ["gic", "2026-Q4", 0.1151],
      ["gic", "2027-Q1", 0.1193],
      ["sic", "2026-Q3", 0.0743],
      ["sic", "2026-Q4", 0.0751],
      ["sic", "2027-Q1", 0.0793],
    ]);
    expect(s).toMatchObject({ latestQuarter: "2027-Q1", pageLastUpdated: "2026-12-07" });
    expect(text(r)).toContain("2027-Q1 (January – March 2027) | 11.93% | 0.03268493%");
    credited(r, ATO, "/australia/ato-interest-rates/2026-27");
  });

  it("calculate_ato_interest_charge: GIC on $10,000 from 1 December 2025 to 1 December 2026 → $1,169.76", async () => {
    const { api, calls } = client();
    const r = await atoInterestCharge(api, { amount: 10000, due_date: "2025-12-01", end_date: "2026-12-01" });
    expect(r.isError, text(r)).toBeFalsy();
    expect(calls.at(-1)).toMatchObject({ path: "/ato-interest-charge", query: { amount: "10000", due_date: "2025-12-01", end_date: "2026-12-01" } });
    const s = sc(r);
    conforms("calculate_ato_interest_charge", s);
    expect(s).toMatchObject({ charge: "gic", amount: 10000, days: 365, interest: 1169.76, balance: 11169.76, lastDayCharged: "2026-11-30" });
    expect(s.periods.map((p: { quarter: string; days: number; charge: number }) => [p.quarter, p.days, p.charge])).toEqual([
      ["2025-Q4", 31, 90.51],
      ["2026-Q1", 90, 268.45],
      ["2026-Q2", 91, 286.92],
      ["2026-Q3", 92, 311.12],
      ["2026-Q4", 61, 212.77],
    ]);
    const t = text(r);
    expect(t).toContain("ATO general interest charge (GIC) on AUD 10,000.00 from 2025-12-01 to 2026-11-30 (365 days): AUD 1,169.76");
    expect(t).toContain("2025-Q4 (October – December 2025), 2025-12-01 to 2025-12-31, 31 days at 10.61% a year (0.02906849% a day)");
    credited(r, ATO, "/australia/ato-interest-calculator");
  });

  it("calculate_ato_interest_charge: part-payments are GIC only; an unpublished quarter is refused", async () => {
    const { api, calls } = client();
    const n = calls.length;
    const sic = await atoInterestCharge(api, { charge: "sic", amount: 1, due_date: "2026-01-01", end_date: "2026-06-01", payments: [{ date: "2026-03-01", amount: 1 }] });
    expect(text(sic)).toContain("gic) only");
    expect(calls.length).toBe(n);
    await atoInterestCharge(api, { amount: 10000, due_date: "2025-12-01", end_date: "2026-12-01", payments: [{ date: "2026-03-01", amount: 2000 }] });
    expect(calls.at(-1)!.query).toMatchObject({ payment_1_date: "2026-03-01", payment_1_amount: "2000" });
    const late = await atoInterestCharge(api, { amount: 1000, due_date: "2027-01-01", end_date: "2027-05-01" });
    expect(late.isError).toBe(true);
    expect(text(late)).toContain("not published yet");
  });
});

describe("behaviour: an API older than 1.15", () => {
  it("each of the twelve tools gets a plain answer", async () => {
    const { api } = client(() => ({ status: 404, body: { error: { code: "not_found", message: "Unknown endpoint." } } }));
    const results = await Promise.all([
      hmrcInterestRates(api, {}),
      hmrcLatePaymentInterest(api, { balancing_amount: 1, balancing_paid_on: "2027-02-01" }),
      indiaAdvanceTax(api, {}),
      indiaAdvanceTaxInterest(api, { net_tax: 1 }),
      irdUomiRates(api, {}),
      nzProvisionalTaxInterest(api, { rit: 1, prior_rit: 1 }),
      sarsInterestRates(api, {}),
      sarsProvisionalTaxPenalty(api, { taxable_income: 1, first_estimate: 1, second_estimate: 1, assessment_date: "2026-12-15" }),
      craInterestRates(api, {}),
      craInstalmentInterest(api, { net_tax_owing: 1, prior_net_tax_owing: 1, second_prior_net_tax_owing: 1 }),
      atoInterestRates(api, {}),
      atoInterestCharge(api, { amount: 1, due_date: "2026-01-01", end_date: "2026-02-01" }),
    ]);
    for (const r of results) {
      expect(r.isError).toBe(true);
      expect(text(r)).toContain("needs API 1.15 or later");
    }
  });
});
