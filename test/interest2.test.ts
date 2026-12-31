import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as z from "zod/v4";
import { CalcBlocClient } from "../src/api.js";
import { SERVER_INSTRUCTIONS } from "../src/constants.js";
import {
  belastingrente,
  belastingrenteRates,
  germanyLatePayment,
  germanyTaxInterestRates,
  irelandPreliminaryTaxInterest,
  italyLegalInterestRates,
  japanDelinquencyTax,
  japanDelinquencyTaxRates,
  ravvedimentoOperoso,
  registerTools,
  revenueInterestRates,
  spainInterestRates,
  spainLateFilingSurcharge,
} from "../src/tools.js";
import { mockFetch, type MockReply } from "./mock-api.js";

/**
 * 0.9.0: API 1.16. Twelve tools on the tax interest of the Belastingdienst (Netherlands), the Abgabenordnung (Germany),
 * Revenue (Ireland), the National Tax Agency (Japan), the Agencia Tributaria (Spain) and the Agenzia delle Entrate
 * (Italy). The fixtures are answers of the site's API code on branch feat/interest-round2 (handleApiRequest with an
 * in-memory store and key), since 1.16.0 is not live yet. No test reaches the network.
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

/** Every answer: the credit, official sources on the authority's domains, and the calcbloc.com page with the referral tag. */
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
  "get_belastingrente_rates",
  "calculate_belastingrente",
  "get_germany_tax_interest_rates",
  "calculate_germany_late_payment",
  "get_revenue_interest_rates",
  "calculate_ireland_preliminary_tax_interest",
  "get_japan_delinquency_tax_rates",
  "calculate_japan_delinquency_tax",
  "get_spain_interest_rates",
  "calculate_spain_late_filing_surcharge",
  "get_italy_legal_interest_rates",
  "calculate_ravvedimento_operoso",
];

const NL = /^https:\/\/(www\.belastingdienst\.nl|wetten\.overheid\.nl)\//;
const DE = /^https:\/\/(www\.gesetze-im-internet\.de|ao\.bundesfinanzministerium\.de|www\.recht\.bund\.de)\//;
const IE = /^https:\/\/www\.(irishstatutebook|revenue)\.ie\//;
const JP = /^https:\/\/(www\.nta\.go\.jp|laws\.e-gov\.go\.jp)\//;
const ES = /^https:\/\/(www\.boe\.es|sede\.agenciatributaria\.gob\.es)\//;
const IT = /^https:\/\/www\.(gazzettaufficiale|normattiva|agenziaentrate\.gov)\.it\//;

describe("schema: the 0.9.0 tools (API 1.16)", () => {
  it("twelve read-only tools after the 0.8.0 interest tools, each describing its country, years, official source and that it is not tax advice", () => {
    const names = tools().map((t) => t.name);
    const at = names.indexOf("calculate_ato_interest_charge");
    expect(names.slice(at + 1, at + 13)).toEqual(NEW_TOOLS);
    expect(names.at(-1)).toBe("list_countries");
    for (const n of NEW_TOOLS) {
      const t = tool(n);
      expect(t.annotations).toEqual({ readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true });
      expect(t.description, n).toContain("not tax advice");
      expect(t.description, n).toContain("Needs CalcBloc API 1.16.");
    }
    const words: Record<string, string[]> = {
      get_belastingrente_rates: ["Belastingdienst", "belastingrente", "invorderingsrente", "Hoge Raad", "nothing is projected"],
      calculate_belastingrente: ["Dutch", "2022, 2023, 2024 and 2025", "360", "An estimate"],
      get_germany_tax_interest_rates: ["§ 233a", "§ 240", "0.3% from 1 January 2027", "2019 to 2025"],
      calculate_germany_late_payment: ["Nachzahlungszinsen", "Säumniszuschlag", "2019 to 2025", "An estimate"],
      get_revenue_interest_rates: ["Revenue Commissioners", "s.1080", "0.0219% a day", "nothing is projected"],
      calculate_ireland_preliminary_tax_interest: ["Form 11", "2023, 2024, 2025 and 2026", "s.959AO(3)", "An estimate"],
      get_japan_delinquency_tax_rates: ["延滞税", "National Tax Agency", "from 2014", "nothing is projected"],
      calculate_japan_delinquency_tax: ["延滞税", "÷ 365", "art. 61(1)", "An estimate"],
      get_spain_interest_rates: ["interés de demora", "interés legal del dinero", "from 2015", "nothing is projected"],
      calculate_spain_late_filing_surcharge: ["art. 27", "2023, 2024, 2025 and 2026", "25% reduction", "An estimate"],
      get_italy_legal_interest_rates: ["art. 1284", "Gazzetta Ufficiale", "ravvedimento operoso", "nothing is projected"],
      calculate_ravvedimento_operoso: ["D.Lgs. 472/1997", "1 September 2024", "legal rate", "An estimate"],
    };
    for (const [n, list] of Object.entries(words)) for (const w of list) expect(tool(n).description, `${n}: ${w}`).toContain(w);
    for (const n of NEW_TOOLS) expect(SERVER_INSTRUCTIONS).toContain(n);
  });

  it("inputs: required fields, the endpoints' enums, at most eight payments and no CSV", () => {
    const required: Record<string, string[]> = {
      get_belastingrente_rates: [],
      calculate_belastingrente: ["amount", "assessment_date"],
      get_germany_tax_interest_rates: [],
      calculate_germany_late_payment: ["amount"],
      get_revenue_interest_rates: [],
      calculate_ireland_preliminary_tax_interest: ["tax_payable", "prior_year_tax_payable"],
      get_japan_delinquency_tax_rates: [],
      calculate_japan_delinquency_tax: ["tax_amount", "statutory_deadline", "payment_date"],
      get_spain_interest_rates: [],
      calculate_spain_late_filing_surcharge: ["amount", "deadline", "filing_date"],
      get_italy_legal_interest_rates: [],
      calculate_ravvedimento_operoso: ["amount", "due_date", "payment_date"],
    };
    for (const [n, req] of Object.entries(required)) expect(schema(n).required ?? [], n).toEqual(req);
    for (const n of NEW_TOOLS) expect(schema(n).properties.format, n).toBeUndefined();
    expect(schema("get_belastingrente_rates").properties.table!.enum).toEqual(["general", "corporate", "collection", "collection-refund"]);
    expect(schema("calculate_belastingrente").properties.tax!.enum).toEqual(["income", "corporate"]);
    expect(schema("calculate_belastingrente").properties.assessment!.enum).toEqual(["final", "provisional", "additional"]);
    expect(schema("calculate_belastingrente").properties.basis!.enum).toEqual(["return", "request", "inspector"]);
    expect(schema("calculate_germany_late_payment").properties.type!.enum).toEqual(["interest", "surcharge"]);
    expect(schema("calculate_germany_late_payment").properties.direction!.enum).toEqual(["payable", "refund"]);
    expect(schema("calculate_germany_late_payment").properties.payment_method!.enum).toEqual(["transfer", "cash", "cheque", "direct_debit"]);
    expect(schema("get_revenue_interest_rates").properties.schedule!.enum).toEqual(["income-corporation-cgt", "employer", "vat", "rct", "cat", "repayment"]);
    expect(schema("calculate_japan_delinquency_tax").properties.filing!.enum).toEqual(["on_time", "late_return", "amended_return", "correction", "determination"]);
    expect(schema("calculate_japan_delinquency_tax").properties.original_return!.enum).toEqual(["on_time", "late"]);
    expect(schema("calculate_ravvedimento_operoso").properties.stage!.enum).toEqual(["spontaneous", "after_pvc", "after_schema", "after_pvc_schema"]);
    expect(schema("calculate_ravvedimento_operoso").properties.deadline_basis!.enum).toEqual(["years", "returns"]);
    const nine = Array.from({ length: 9 }, () => ({ date: "2025-11-19", amount: 1 }));
    expect((tool("calculate_ireland_preliminary_tax_interest").inputSchema as z.ZodObject).shape.payments.safeParse(nine).success).toBe(false);
    expect(tool("calculate_spain_late_filing_surcharge").inputSchema.safeParse({ amount: 1, deadline: "30 June 2025", filing_date: "2026-10-15" }).success).toBe(false);
  });

  it("the README lists the twelve tools", () => {
    const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
    for (const n of NEW_TOOLS) {
      expect(readme).toContain(`| \`${n}\` |`);
      expect(readme).toContain(`### \`${n}\``);
    }
    expect(readme).toContain("forty read-only tools");
  });
});

describe("behaviour and golden: Netherlands (Belastingdienst)", () => {
  it("get_belastingrente_rates: 2026, 5% belastingrente (corporate 5%, was 7.5%) and 4.3% invorderingsrente", async () => {
    const { api, calls } = client();
    const r = await belastingrenteRates(api, { year: 2026 });
    expect(r.isError, text(r)).toBeFalsy();
    expect(calls.at(-1)).toMatchObject({ path: "/belastingrente-rates", query: { year: "2026" } });
    const s = sc(r);
    conforms("get_belastingrente_rates", s);
    expect(s.periods.map((p: { table: string; rate: number; previousRate: number | null }) => [p.table, p.rate, p.previousRate])).toEqual([
      ["general", 0.05, null],
      ["corporate", 0.05, 0.075],
      ["collection", 0.043, null],
      ["collection-refund", 0.043, null],
    ]);
    expect(s.current).toEqual({ effectiveFrom: "2026-01-01", belastingrente: 0.05, belastingrenteCorporate: 0.05, invorderingsrente: 0.043, invorderingsrenteRefund: 0.043 });
    expect(s).toMatchObject({ collectionThreshold: 49, hogeRaad: { ecli: "ECLI:NL:HR:2026:59", date: "2026-01-16" } });
    expect(s.yearsAvailable[0]).toBe(2012);
    expect(text(r)).toContain("2026-01-01 onwards | 5% (7.5% before the Hoge Raad ruling) | 5 (was 7,5)");
    credited(r, NL, "/netherlands/belastingrente-rates/2026");
  });

  it("get_belastingrente_rates passes the filters and reports an unsupported year", async () => {
    const { api, calls } = client();
    await belastingrenteRates(api, { table: "corporate", from: "2024-01-01", to: "2025-12-31" });
    expect(calls.at(-1)!.query).toEqual({ table: "corporate", from: "2024-01-01", to: "2025-12-31" });
    const bad = await belastingrenteRates(api, { year: 2011 });
    expect(bad.isError).toBe(true);
    expect(text(bad)).toContain("[unsupported_year]");
  });

  it("calculate_belastingrente: the Belastingdienst example, 2023 income tax, € 2,500 assessed 11 December 2024 → € 102 (€ 93 + € 9)", async () => {
    const { api, calls } = client();
    const r = await belastingrente(api, { tax: "income", tax_year: 2023, assessment: "final", basis: "inspector", amount: 2500, assessment_date: "2024-12-11" });
    expect(r.isError, text(r)).toBeFalsy();
    expect(calls.at(-1)).toMatchObject({ path: "/belastingrente", query: { tax: "income", tax_year: "2023", assessment: "final", basis: "inspector", amount: "2500", assessment_date: "2024-12-11" } });
    const s = sc(r);
    conforms("calculate_belastingrente", s);
    expect(s).toMatchObject({ taxYear: 2023, charged: true, outcome: "charged", interestFrom: "2024-07-01", interestTo: "2025-01-22", endRule: "six-weeks", days: 202, interest: 102 });
    expect(s.periods.map((p: { from: string; days: number; rate: number; interest: number }) => [p.from, p.days, p.rate, p.interest])).toEqual([
      ["2024-07-01", 180, 0.075, 93],
      ["2025-01-01", 22, 0.065, 9],
    ]);
    const t = text(r);
    expect(t).toContain("tax year 2023: EUR 102.00");
    expect(t).toContain("- 2024-07-01 to 2024-12-31: EUR 2,500.00 × 180 days ÷ 360 × 7.5% = EUR 93.00");
    credited(r, NL, "/netherlands/belastingrente-calculator");
  });

  it("calculate_belastingrente needs received_date with basis return and reports an unsupported tax year", async () => {
    const { api, calls } = client();
    const n = calls.length;
    expect(text(await belastingrente(api, { basis: "return", amount: 1000, assessment_date: "2024-12-04" }))).toContain("needs received_date");
    expect(calls.length).toBe(n);
    await belastingrente(api, { tax: "corporate", basis: "return", amount: 1000, received_date: "2023-06-23", assessment_date: "2023-08-06" });
    expect(calls.at(-1)!.query).toEqual({ tax: "corporate", basis: "return", amount: "1000", received_date: "2023-06-23", assessment_date: "2023-08-06" });
    const bad = await belastingrente(api, { tax_year: 2026, amount: 2500, assessment_date: "2027-12-11" });
    expect(bad.isError).toBe(true);
    expect(text(bad)).toContain("[unsupported_year]");
  });
});

describe("behaviour and golden: Germany (Abgabenordnung)", () => {
  it("get_germany_tax_interest_rates: on 30 December 2026, 0.15% a month; 0.3% from 2027; interest starts for 2019 to 2025", async () => {
    const { api, calls } = client();
    const r = await germanyTaxInterestRates(api, { date: "2026-12-30" });
    expect(r.isError, text(r)).toBeFalsy();
    expect(calls.at(-1)).toMatchObject({ path: "/germany-tax-interest-rates", query: { date: "2026-12-30" } });
    const s = sc(r);
    conforms("get_germany_tax_interest_rates", s);
    expect(s.ranges.map((x: { effectiveFrom: string | null; monthlyRate: number }) => [x.effectiveFrom, x.monthlyRate])).toEqual([
      [null, 0.005],
      ["2019-01-01", 0.0015],
      ["2027-01-01", 0.003],
    ]);
    expect(s.current).toMatchObject({ date: "2026-12-30", monthlyRate: 0.0015, effectiveTo: "2026-12-31" });
    expect(s.latePaymentSurcharge).toMatchObject({ monthlyRate: 0.01, roundDownTo: 50, graceDays: 3, graceExcludes: ["cash", "cheque"] });
    expect(s.interestStart.find((x: { taxYear: number }) => x.taxYear === 2024)).toMatchObject({ months: 17, start: "2026-06-01", agricultureStart: "2027-02-01" });
    expect(s.generalInterest).toMatchObject({ monthlyRate: 0.005 });
    expect(s.rules.find((x: { id: string }) => x.id === "official_example").notes).toContain("Income tax 2016");
    const t = text(r);
    expect(t.indexOf("2027-01-01 onwards | 0.3%")).toBeLessThan(t.indexOf("to 2018-12-31 | 0.5%"));
    credited(r, DE, "/germany/germany-tax-interest-rates");
  });

  it("get_germany_tax_interest_rates reports an unsupported tax year", async () => {
    const { api } = client();
    const bad = await germanyTaxInterestRates(api, { tax_year: 2018 });
    expect(bad.isError).toBe(true);
    expect(text(bad)).toContain("[unsupported_year]");
  });

  it("calculate_germany_late_payment: interest on € 10,000 for 2024 notified 1 July 2027 → € 285 (€ 105 at 0.15% + € 180 at 0.3%)", async () => {
    const { api, calls } = client();
    const r = await germanyLatePayment(api, { type: "interest", tax_year: 2024, amount: 10000, notified_on: "2027-07-01" });
    expect(r.isError, text(r)).toBeFalsy();
    expect(calls.at(-1)).toMatchObject({ path: "/germany-late-payment", query: { type: "interest", tax_year: "2024", amount: "10000", notified_on: "2027-07-01" } });
    const s = sc(r);
    conforms("calculate_germany_late_payment", s);
    expect(s).toMatchObject({ type: "interest", amountRounded: 10000, total: 285, surcharge: null });
    expect(s.interest).toMatchObject({ taxYear: 2024, interestStart: "2026-06-01", fullMonths: 13, lastInterestDay: "2027-06-30", belowMinimum: false });
    expect(s.interest.parts.map((p: { interestDays: number; monthlyRate: number; interest: number }) => [p.interestDays, p.monthlyRate, p.interest])).toEqual([
      [210, 0.0015, 105],
      [180, 0.003, 180],
    ]);
    const t = text(r);
    expect(t).toContain("tax year 2024: EUR 285.00");
    expect(t).toContain("- 2027-01-01 to 2027-06-30: EUR 10,000.00 × 0.3% a month × 180 interest days ÷ 30 = EUR 180.00");
    credited(r, DE, "/germany/germany-tax-interest-calculator");
  });

  it("calculate_germany_late_payment: surcharge on € 10,000 due 10 June 2026, paid 14 August 2026 → € 300 (3 started months)", async () => {
    const { api, calls } = client();
    const r = await germanyLatePayment(api, { type: "surcharge", amount: 10000, due_date: "2026-06-10", paid_on: "2026-08-14" });
    expect(r.isError, text(r)).toBeFalsy();
    expect(calls.at(-1)!.query).toEqual({ type: "surcharge", amount: "10000", due_date: "2026-06-10", paid_on: "2026-08-14" });
    const s = sc(r);
    conforms("calculate_germany_late_payment", s);
    expect(s).toMatchObject({ type: "surcharge", total: 300, interest: null, surcharge: { paymentMethod: "transfer", daysLate: 65, months: 3, withinGrace: false } });
    expect(text(r)).toContain("3 started month(s) × 1% of EUR 10,000.00 = EUR 300.00");
    credited(r, DE, "/germany/germany-tax-interest-calculator");
  });

  it("calculate_germany_late_payment checks the arguments of each type and reports an unsupported tax year", async () => {
    const { api, calls } = client();
    const n = calls.length;
    expect(text(await germanyLatePayment(api, { amount: 1000, notified_on: "2027-07-01" }))).toContain("type interest needs tax_year.");
    expect(text(await germanyLatePayment(api, { amount: 1000, tax_year: 2024 }))).toContain("needs notified_on");
    expect(text(await germanyLatePayment(api, { type: "surcharge", amount: 1000, paid_on: "2026-08-14" }))).toContain("type surcharge needs due_date.");
    expect(text(await germanyLatePayment(api, { type: "surcharge", amount: 1000, due_date: "2026-06-10" }))).toContain("needs paid_on");
    expect(calls.length).toBe(n);
    await germanyLatePayment(api, { type: "surcharge", amount: 1000, due_date: "2026-06-10", payment_method: "direct_debit" });
    expect(calls.at(-1)!.query).toEqual({ type: "surcharge", amount: "1000", due_date: "2026-06-10", payment_method: "direct_debit" });
    const old = await germanyLatePayment(api, { tax_year: 2018, amount: 10000, notified_on: "2021-07-01", direction: "refund", agriculture: true });
    expect(calls.at(-1)!.query).toMatchObject({ direction: "refund", agriculture: "true" });
    expect(old.isError).toBe(true);
    expect(text(old)).toContain("[unsupported_year]");
  });
});

describe("behaviour and golden: Ireland (Revenue)", () => {
  it("get_revenue_interest_rates: six tax heads, 0.0219% a day on income tax since July 2009, 0.011% on repayments", async () => {
    const { api, calls } = client();
    const r = await revenueInterestRates(api, {});
    expect(r.isError, text(r)).toBeFalsy();
    expect(calls.at(-1)).toMatchObject({ path: "/revenue-interest-rates", query: {} });
    const s = sc(r);
    conforms("get_revenue_interest_rates", s);
    expect(s.schedules.map((x: { id: string; currentRate: number }) => [x.id, x.currentRate])).toEqual([
      ["income-corporation-cgt", 0.000219],
      ["employer", 0.000274],
      ["vat", 0.000274],
      ["rct", 0.000274],
      ["cat", 0.000219],
      ["repayment", 0.00011],
    ]);
    expect(s.current).toMatchObject({ "income-corporation-cgt": 0.000219, repayment: 0.00011 });
    expect(s.schedules[0].rows[0]).toMatchObject({ effectiveFrom: "1963-04-06" });
    const t = text(r);
    expect(t).toContain("- 2009-07-01 to the date of payment: 0.0219% a day");
    expect(t.indexOf("2009-07-01 to the date of payment: 0.0219%")).toBeLessThan(t.indexOf("1963-04-06 to 1971-07-31"));
    credited(r, IE, "/ireland/revenue-interest-rates");
  });

  it("get_revenue_interest_rates passes the filters and reports a bad schedule", async () => {
    const { api, calls } = client();
    await revenueInterestRates(api, { schedule: "vat", date: "2008-01-01" });
    expect(calls.at(-1)!.query).toEqual({ schedule: "vat", date: "2008-01-01" });
    const bad = await revenueInterestRates(api, { schedule: "xyz" as never });
    expect(bad.isError).toBe(true);
    expect(text(bad)).toContain("[invalid_parameter]");
  });

  it("calculate_ireland_preliminary_tax_interest: 2025, € 12,000 on time and € 8,000 a year late → € 671.01", async () => {
    const { api, calls } = client();
    const r = await irelandPreliminaryTaxInterest(api, {
      year: 2025,
      tax_payable: 20000,
      prior_year_tax_payable: 16000,
      payments: [
        { date: "2025-11-19", amount: 12000 },
        { date: "2026-11-18", amount: 8000 },
      ],
    });
    expect(r.isError, text(r)).toBeFalsy();
    expect(calls.at(-1)).toMatchObject({
      path: "/ireland-preliminary-tax-interest",
      query: { year: "2025", tax_payable: "20000", prior_year_tax_payable: "16000", payment_1_date: "2025-11-19", payment_1_amount: "12000", payment_2_date: "2026-11-18", payment_2_amount: "8000" },
    });
    const s = sc(r);
    conforms("calculate_ireland_preliminary_tax_interest", s);
    expect(s).toMatchObject({ taxYear: 2025, outcome: "short", interest: 671.01, interestFrom: "2025-10-31", preliminaryTax: { required: 16000, paidOnTime: 12000 }, unpaid: 0 });
    expect(s.lines.map((l: { amount: number; late: boolean; days: number; interest: number }) => [l.amount, l.late, l.days, l.interest])).toEqual([
      [12000, false, 0, 0],
      [8000, true, 383, 671.01],
    ]);
    const t = text(r);
    expect(t).toContain("tax year 2025: interest EUR 671.01");
    expect(t).toContain("paid 2026-11-18: 383 days late × 0.0219% a day = EUR 671.01");
    credited(r, IE, "/ireland/ireland-preliminary-tax-interest-calculator");
  });

  it("calculate_ireland_preliminary_tax_interest passes the options, caps payments at eight and reports an unsupported year", async () => {
    const { api, calls } = client();
    await irelandPreliminaryTaxInterest(api, { tax_payable: 1, prior_year_tax_payable: 1, pre_preceding_year_tax_payable: 2, direct_debit: true, direct_debit_amount: 3, ros: false, interest_to: "2026-12-31" });
    expect(calls.at(-1)!.query).toEqual({ tax_payable: "1", prior_year_tax_payable: "1", pre_preceding_year_tax_payable: "2", direct_debit: "true", direct_debit_amount: "3", ros: "false", interest_to: "2026-12-31" });
    const many = await irelandPreliminaryTaxInterest(api, { tax_payable: 1, prior_year_tax_payable: 1, payments: Array.from({ length: 9 }, () => ({ date: "2025-11-19", amount: 1 })) });
    expect(text(many)).toContain("At most 8 payments");
    const old = await irelandPreliminaryTaxInterest(api, { year: 2022, tax_payable: 20000, prior_year_tax_payable: 16000 });
    expect(old.isError).toBe(true);
    expect(text(old)).toContain("[unsupported_year]");
  });
});

describe("behaviour and golden: Japan (National Tax Agency)", () => {
  it("get_japan_delinquency_tax_rates: 2026, 2.8% and 9.1%; stored 2014 to 2027", async () => {
    const { api, calls } = client();
    const r = await japanDelinquencyTaxRates(api, { year: 2026 });
    expect(r.isError, text(r)).toBeFalsy();
    expect(calls.at(-1)).toMatchObject({ path: "/japan-delinquency-tax-rates", query: { year: "2026" } });
    const s = sc(r);
    conforms("get_japan_delinquency_tax_rates", s);
    expect(s.years).toEqual([expect.objectContaining({ year: 2026, rateUpToTwoMonths: 0.028, rateAfterTwoMonths: 0.091, interestTaxRate: 0.013, refundAdditionRate: 0.013, averageLendingRate: 0.008 })]);
    expect(s).toMatchObject({ latestYear: 2027, current: { year: 2026 } });
    expect(s.yearsAvailable[0]).toBe(2014);
    expect(text(r)).toContain("2026 | 2.8% | 9.1% | 1.3% | 1.3% | 0.8%");
    credited(r, JP, "/japan/japan-delinquency-tax-rates/2026");
  });

  it("get_japan_delinquency_tax_rates reports an unsupported year", async () => {
    const { api } = client();
    const bad = await japanDelinquencyTaxRates(api, { year: 2013 });
    expect(bad.isError).toBe(true);
    expect(text(bad)).toContain("[unsupported_year]");
  });

  it("calculate_japan_delinquency_tax: ¥1,000,000 due 16 March 2026, paid 30 November 2026 → ¥54,000", async () => {
    const { api, calls } = client();
    const r = await japanDelinquencyTax(api, { tax_amount: 1000000, statutory_deadline: "2026-03-16", payment_date: "2026-11-30" });
    expect(r.isError, text(r)).toBeFalsy();
    expect(calls.at(-1)).toMatchObject({ path: "/japan-delinquency-tax", query: { tax_amount: "1000000", statutory_deadline: "2026-03-16", payment_date: "2026-11-30" } });
    const s = sc(r);
    conforms("calculate_japan_delinquency_tax", s);
    expect(s).toMatchObject({ filing: "on_time", days: 259, daysLowerRate: 61, daysHigherRate: 198, unrounded: 54043, delinquencyTax: 54000, total: 1054000, exclusion: null });
    expect(s.rates.map((x: { band: string; amount: number }) => [x.band, x.amount])).toEqual([
      ["up_to_two_months", 4679],
      ["after_two_months", 49364],
    ]);
    const t = text(r);
    expect(t).toContain("paid 2026-11-30 (return filed on time, tax paid late): JPY 54,000");
    expect(t).toContain("JPY 1,000,000 × 9.1% × 198 days ÷ 365 = JPY 49,364");
    credited(r, JP, "/japan/japan-delinquency-tax-calculator");
  });

  it("calculate_japan_delinquency_tax checks the filing dates and reports an unpublished year", async () => {
    const { api, calls } = client();
    const n = calls.length;
    const base = { tax_amount: 1000000, statutory_deadline: "2026-03-16", payment_date: "2026-11-30" };
    expect(text(await japanDelinquencyTax(api, { ...base, filing: "late_return" }))).toContain("filing late_return needs filing_date.");
    expect(text(await japanDelinquencyTax(api, { ...base, filing: "correction" }))).toContain("filing correction needs notice_date.");
    expect(text(await japanDelinquencyTax(api, { ...base, filing: "amended_return", filing_date: "2026-05-01", original_return: "late" }))).toContain("needs original_filing_date");
    expect(calls.length).toBe(n);
    await japanDelinquencyTax(api, { ...base, filing: "amended_return", filing_date: "2026-05-01", original_return: "late", original_filing_date: "2026-04-01", fraud: true });
    expect(calls.at(-1)!.query).toMatchObject({ filing: "amended_return", filing_date: "2026-05-01", original_return: "late", original_filing_date: "2026-04-01", fraud: "true" });
    const late = await japanDelinquencyTax(api, { ...base, payment_date: "2028-01-10" });
    expect(late.isError).toBe(true);
    expect(text(late)).toContain("[invalid_parameter]");
    expect(text(late)).toContain("not published yet");
  });
});

describe("behaviour and golden: Spain (Agencia Tributaria)", () => {
  it("get_spain_interest_rates: 2026, interés de demora 4.0625% and interés legal 3.25% under the extended 2023 budget law", async () => {
    const { api, calls } = client();
    const r = await spainInterestRates(api, { year: 2026 });
    expect(r.isError, text(r)).toBeFalsy();
    expect(calls.at(-1)).toMatchObject({ path: "/spain-interest-rates", query: { year: "2026" } });
    const s = sc(r);
    conforms("get_spain_interest_rates", s);
    expect(s.years).toEqual([expect.objectContaining({ year: 2026, latePaymentInterest: 0.040625, legalInterest: 0.0325, budget: "extended", boeRef: "BOE-A-2022-22128" })]);
    expect(s.current).toMatchObject({ year: 2026, latePaymentInterest: 0.040625, legalInterest: 0.0325 });
    expect(s.yearsAvailable[0]).toBe(2015);
    expect(text(r)).toContain("2026 | 4.0625% | 3.25% | Ley 31/2022");
    credited(r, ES, "/spain/spain-late-payment-interest-rates/2026");
  });

  it("get_spain_interest_rates reports an unsupported year", async () => {
    const { api } = client();
    const bad = await spainInterestRates(api, { year: 2030 });
    expect(bad.isError).toBe(true);
    expect(text(bad)).toContain("[unsupported_year]");
  });

  it("calculate_spain_late_filing_surcharge: € 10,000 due 30 June 2025, filed 15 October 2026 → € 1,244.09 (€ 1,125 + € 119.09 interest)", async () => {
    const { api, calls } = client();
    const r = await spainLateFilingSurcharge(api, { amount: 10000, deadline: "2025-06-30", filing_date: "2026-10-15" });
    expect(r.isError, text(r)).toBeFalsy();
    expect(calls.at(-1)).toMatchObject({ path: "/spain-late-filing-surcharge", query: { amount: "10000", deadline: "2025-06-30", filing_date: "2026-10-15" } });
    const s = sc(r);
    conforms("calculate_spain_late_filing_surcharge", s);
    expect(s).toMatchObject({ after12Months: true, surchargeRate: 0.15, surcharge: 1500, reduction: 375, surchargePayable: 1125, interest: 119.09, total: 1244.09, totalWithTax: 11244.09 });
    expect(s.interestByYear).toEqual([{ year: 2026, from: "2026-07-01", to: "2026-10-15", days: 107, daysInYear: 365, rate: 0.040625, interest: 119.09 }]);
    const t = text(r);
    expect(t).toContain("(recargo por declaración extemporánea, Ley 58/2003 art. 27): EUR 1,244.09");
    expect(t).toContain("- 2026: EUR 10,000.00 × 4.0625% × 107 ÷ 365 = EUR 119.09");
    credited(r, ES, "/spain/spain-late-filing-surcharge-calculator");
  });

  it("calculate_spain_late_filing_surcharge passes reduction and reports an unsupported deadline year", async () => {
    const { api, calls } = client();
    await spainLateFilingSurcharge(api, { amount: 1000, deadline: "2025-06-30", filing_date: "2025-10-01", reduction: false });
    expect(calls.at(-1)!.query).toEqual({ amount: "1000", deadline: "2025-06-30", filing_date: "2025-10-01", reduction: "false" });
    const old = await spainLateFilingSurcharge(api, { amount: 1000, deadline: "2022-06-30", filing_date: "2022-09-01" });
    expect(old.isError).toBe(true);
    expect(text(old)).toContain("[unsupported_year]");
  });
});

describe("behaviour and golden: Italy (Agenzia delle Entrate)", () => {
  it("get_italy_legal_interest_rates: 2027, 3.4% (MEF decree of 14 December 2026)", async () => {
    const { api, calls } = client();
    const r = await italyLegalInterestRates(api, { year: 2027 });
    expect(r.isError, text(r)).toBeFalsy();
    expect(calls.at(-1)).toMatchObject({ path: "/italy-legal-interest-rates", query: { year: "2027" } });
    const s = sc(r);
    conforms("get_italy_legal_interest_rates", s);
    expect(s.rates).toEqual([expect.objectContaining({ year: 2027, rate: 0.034, effectiveTo: null, gazetteCode: "26A06595" })]);
    expect(s.current).toEqual({ year: 2027, rate: 0.034, effectiveFrom: "2027-01-01", published: "3,40 per cento" });
    expect(s.yearsAvailable).toEqual(Array.from({ length: 13 }, (_, i) => 2015 + i));
    expect(text(r)).toContain("2027 | 3.4% (3,40 per cento) | Decreto del Ministro dell'economia e delle finanze 14 dicembre 2026");
    credited(r, IT, "/italy/italy-legal-interest-rate/2027");
  });

  it("get_italy_legal_interest_rates reports an unsupported year", async () => {
    const { api } = client();
    const bad = await italyLegalInterestRates(api, { year: 2028 });
    expect(bad.isError).toBe(true);
    expect(text(bad)).toContain("[unsupported_year]");
  });

  it("calculate_ravvedimento_operoso: € 10,000 due 30 June 2025, paid 15 January 2026 → € 10,420.01 (penalty € 312.50, interest € 107.51)", async () => {
    const { api, calls } = client();
    const r = await ravvedimentoOperoso(api, { amount: 10000, due_date: "2025-06-30", payment_date: "2026-01-15" });
    expect(r.isError, text(r)).toBeFalsy();
    expect(calls.at(-1)).toMatchObject({ path: "/ravvedimento-operoso", query: { amount: "10000", due_date: "2025-06-30", payment_date: "2026-01-15" } });
    const s = sc(r);
    conforms("calculate_ravvedimento_operoso", s);
    expect(s).toMatchObject({ daysLate: 199, regime: "from-2024-09", stage: "spontaneous", penaltyRate: 0.03125, penalty: 312.5, interest: 107.51, extra: 420.01, total: 10420.01 });
    expect(s.basePenalty).toMatchObject({ rate: 0.25, amount: 2500, rule: "full" });
    expect(s.reduction).toMatchObject({ letter: "b", fraction: "1/8" });
    expect(s.interestPeriods.map((p: { year: number; days: number; rate: number; interest: number }) => [p.year, p.days, p.rate, p.interest])).toEqual([
      [2025, 185, 0.02, 101.37],
      [2026, 14, 0.016, 6.14],
    ]);
    const t = text(r);
    expect(t).toContain("(199 days late): EUR 420.01 penalty and interest (EUR 10,420.01 with the tax)");
    expect(t).toContain("- 2025: 2025-06-30 to 2025-12-31: EUR 10,000.00 × 2% × 185 days ÷ 365 = EUR 101.37");
    credited(r, IT, "/italy/ravvedimento-operoso-calculator");
  });

  it("calculate_ravvedimento_operoso passes the stage and deadline basis and reports an unsupported due date", async () => {
    const { api, calls } = client();
    const n = calls.length;
    expect(text(await ravvedimentoOperoso(api, { amount: 1, due_date: "2025-06-30", payment_date: "2026-10-31", deadline_basis: "returns" }))).toContain("needs return_deadline");
    expect(calls.length).toBe(n);
    await ravvedimentoOperoso(api, { amount: 10000, due_date: "2025-06-30", payment_date: "2026-10-31", stage: "after_pvc", deadline_basis: "returns", return_deadline: "2026-10-31", next_return_deadline: "2027-10-31" });
    expect(calls.at(-1)!.query).toEqual({ amount: "10000", due_date: "2025-06-30", payment_date: "2026-10-31", stage: "after_pvc", deadline_basis: "returns", return_deadline: "2026-10-31", next_return_deadline: "2027-10-31" });
    const early = await ravvedimentoOperoso(api, { amount: 1000, due_date: "2022-06-30", payment_date: "2023-06-01" });
    expect(early.isError).toBe(true);
    expect(text(early)).toContain("[unsupported_year]");
  });
});

describe("behaviour: an API older than 1.16", () => {
  it("each of the twelve tools gets a plain answer", async () => {
    const { api } = client(() => ({ status: 404, body: { error: { code: "not_found", message: "Unknown endpoint." } } }));
    const results = await Promise.all([
      belastingrenteRates(api, {}),
      belastingrente(api, { amount: 1, assessment_date: "2024-12-11" }),
      germanyTaxInterestRates(api, {}),
      germanyLatePayment(api, { amount: 1, tax_year: 2024, notified_on: "2027-07-01" }),
      revenueInterestRates(api, {}),
      irelandPreliminaryTaxInterest(api, { tax_payable: 1, prior_year_tax_payable: 1 }),
      japanDelinquencyTaxRates(api, {}),
      japanDelinquencyTax(api, { tax_amount: 1, statutory_deadline: "2026-03-16", payment_date: "2026-11-30" }),
      spainInterestRates(api, {}),
      spainLateFilingSurcharge(api, { amount: 1, deadline: "2025-06-30", filing_date: "2026-10-15" }),
      italyLegalInterestRates(api, {}),
      ravvedimentoOperoso(api, { amount: 1, due_date: "2025-06-30", payment_date: "2026-01-15" }),
    ]);
    for (const r of results) {
      expect(r.isError).toBe(true);
      expect(text(r)).toContain("needs API 1.16 or later");
    }
  });
});
