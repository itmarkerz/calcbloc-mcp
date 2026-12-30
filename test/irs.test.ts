import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as z from "zod/v4";
import { CalcBlocClient } from "../src/api.js";
import { SERVER_INSTRUCTIONS } from "../src/constants.js";
import { estimatedTaxPenalty, irsInterestRates, registerTools } from "../src/tools.js";
import { mockFetch, type MockReply } from "./mock-api.js";

/**
 * 0.7.0: API 1.14. get_irs_interest_rates (/irs-interest-rates) and calculate_estimated_tax_penalty
 * (/estimated-tax-penalty). The fixtures are answers of the site's API code on branch feat/irs-interest-penalty
 * (handleApiRequest with an in-memory store and key), since 1.14.0 is not live yet. No test reaches the network.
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

const RATES = "get_irs_interest_rates";
const PENALTY = "calculate_estimated_tax_penalty";

describe("schema: the 0.7.0 tools (API 1.14)", () => {
  it("both are read-only; the penalty needs tax, prior_year_tax and prior_year_agi", () => {
    expect(tool(RATES).annotations?.readOnlyHint).toBe(true);
    expect(tool(PENALTY).annotations?.readOnlyHint).toBe(true);
    expect(schema(RATES).required ?? []).toEqual([]);
    expect(schema(PENALTY).required).toEqual(["tax", "prior_year_tax", "prior_year_agi"]);
    for (const words of ["Form 2210", "2024, 2025 and 2026", "110%", "Schedule AI", "not tax advice"]) expect(tool(PENALTY).description).toContain(words);
    for (const words of ["IRC 6621", "Revenue Ruling", "nothing is projected"]) expect(tool(RATES).description).toContain(words);
    expect(SERVER_INSTRUCTIONS).toContain("calculate_estimated_tax_penalty");
  });

  it("the README lists both tools", () => {
    const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
    for (const n of [RATES, PENALTY]) {
      expect(readme).toContain(`| \`${n}\` |`);
      expect(readme).toContain(`### \`${n}\``);
    }
    expect(readme).toContain("twenty-eight read-only tools");
  });
});

describe("behaviour and golden: get_irs_interest_rates", () => {
  it("every quarter since 2020 Q1, newest first in the text, with Revenue Rulings and sources", async () => {
    const { api, calls } = client();
    const r = await irsInterestRates(api, {});
    expect(r.isError, text(r)).toBeFalsy();
    expect(calls.at(-1)).toMatchObject({ path: "/irs-interest-rates", query: {} });
    const s = sc(r);
    conforms(RATES, s);
    expect(s.quarters).toHaveLength(29);
    expect(s.latestQuarter).toBe("2027-Q1");
    expect(s.quarters.at(-1)).toMatchObject({ quarter: "2027-Q1", underpayment: 0.08, revenueRuling: "Rev. Rul. 2026-25", sourceUrl: "https://www.irs.gov/irb/2026-50_irb" });
    expect(s.rateOnDate).toBeNull();
    expect(s.rules.map((x: { url: string }) => x.url)).toContain("https://www.irs.gov/irb/2026-50_irb");
    const t = text(r);
    expect(t.indexOf("2027-Q1 (2027-01-01 to 2027-03-31) | 8%")).toBeLessThan(t.indexOf("2020-Q1"));
    expect(t).toContain("Data by CalcBloc");
    expect(s.sources[0].url).toBe("https://www.irs.gov/payments/quarterly-interest-rates");
  });

  it("year and date filters; an unpublished date says so", async () => {
    const { api, calls } = client();
    const y = sc(await irsInterestRates(api, { year: 2026 }));
    expect(calls.at(-1)!.query).toEqual({ year: "2026" });
    expect(y.quarters.map((q: { underpayment: number }) => q.underpayment)).toEqual([0.07, 0.06, 0.07, 0.07]);
    const d = await irsInterestRates(api, { date: "2027-02-01" });
    expect(calls.at(-1)!.query).toEqual({ from: "2027-02-01", to: "2027-02-01" });
    expect(sc(d).rateOnDate).toMatchObject({ quarter: "2027-Q1", underpayment: 0.08 });
    const later = await irsInterestRates(api, { date: "2027-05-01" });
    expect(sc(later).rateOnDate).toBeNull();
    expect(text(later)).toContain("has not published the rate for 2027-05-01 yet");
    expect((await irsInterestRates(api, { year: 2026, date: "2026-01-01" })).isError).toBe(true);
  });

  it("an API older than 1.14 gets a plain answer", async () => {
    const { api } = client((u) => (u.pathname.endsWith("/irs-interest-rates") ? { status: 404, body: { error: { code: "not_found", message: "Unknown endpoint." } } } : undefined));
    const r = await irsInterestRates(api, {});
    expect(r.isError).toBe(true);
    expect(text(r)).toContain("needs API 1.14 or later");
  });
});

describe("behaviour and golden: calculate_estimated_tax_penalty", () => {
  it("2026: April and June paid, $5,000 on February 1, 2027 → $78.15 across the 7% to 8% change", async () => {
    const { api, calls } = client();
    const r = await estimatedTaxPenalty(api, {
      tax_year: 2026,
      tax: 12000,
      prior_year_tax: 10000,
      prior_year_agi: 90000,
      payments: [
        { date: "2026-04-15", amount: 2500 },
        { date: "2026-06-15", amount: 2500 },
        { date: "2027-02-01", amount: 5000 },
      ],
    });
    expect(r.isError, text(r)).toBeFalsy();
    expect(calls.at(-1)).toMatchObject({
      path: "/estimated-tax-penalty",
      query: { year: "2026", tax: "12000", prior_year_tax: "10000", prior_year_agi: "90000", payment_1_date: "2026-04-15", payment_1_amount: "2500", payment_3_date: "2027-02-01", payment_3_amount: "5000" },
    });
    const s = sc(r);
    conforms(PENALTY, s);
    expect(s).toMatchObject({ taxYear: 2026, totalPenalty: 78.15, outcome: "penalty", safeHarbor: false, instructionsFinal: false });
    expect(s.requiredAnnualPayment).toMatchObject({ required: 10000, installment: 2500, basis: "prior-year", priorYearShare: 1 });
    expect(s.installments[2]).toMatchObject({ dueDate: "2026-09-15", daysLate: 139, penalty: 68.83 });
    expect(s.installments[2].periods.map((p: { days: number; rate: number; penalty: number }) => [p.days, p.rate, p.penalty])).toEqual([
      [15, 0.07, 7.19],
      [92, 0.07, 44.11],
      [32, 0.08, 17.53],
    ]);
    expect(s.installments[3]).toMatchObject({ dueDate: "2027-01-15", daysLate: 17, penalty: 9.32 });
    const t = text(r);
    expect(t).toContain("Estimated tax penalty, tax year 2026 (Form 2210 regular method): USD 78.15");
    expect(t).toContain("2027-01-01 to 2027-02-01: USD 2,500.00 × 32 days ÷ 365 × 8% = USD 17.53");
    expect(t).toContain("Rev. Rul. 2026-25");
    expect(t).toContain("not published yet");
    expect(t).toContain("Data by CalcBloc");
    for (const src of s.sources) expect(src.url).toMatch(/^https:\/\/www\.(irs|govinfo)\.gov\//);
  });

  it("2025: the 110% safe harbor met with a Monday payment after a Sunday due date → no penalty", async () => {
    const { api } = client();
    const r = await estimatedTaxPenalty(api, {
      tax_year: 2025,
      tax: 50000,
      prior_year_tax: 40000,
      prior_year_agi: 200000,
      payments: [
        { date: "2025-04-15", amount: 11000 },
        { date: "2025-06-16", amount: 11000 },
        { date: "2025-09-15", amount: 11000 },
        { date: "2026-01-15", amount: 11000 },
      ],
    });
    const s = sc(r);
    conforms(PENALTY, s);
    expect(s).toMatchObject({ totalPenalty: 0, outcome: "paid-on-time", safeHarbor: true, instructionsFinal: true });
    expect(s.requiredAnnualPayment).toMatchObject({ priorYear: 44000, priorYearShare: 1.1, higherIncome: true });
    expect(s.installments[1]).toMatchObject({ dueDate: "2025-06-15", payableBy: "2025-06-16", penalty: 0 });
    expect(text(r)).toContain("the 110% rule");
  });

  it("passes the options through and reports API errors", async () => {
    const { api, calls } = client();
    await estimatedTaxPenalty(api, {
      tax: 12000,
      prior_year_tax: 10000,
      prior_year_agi: 90000,
      filing_status: "mfs",
      withholding_dates: "actual",
      filed_by_jan31: true,
      prior_year_full_year: false,
      prior_year_resident: false,
      payments: [{ date: "2026-12-31", amount: 6000, type: "withholding" }],
    });
    expect(calls.at(-1)!.query).toMatchObject({ filing_status: "mfs", withholding_dates: "actual", filed_by_jan31: "true", prior_year_full_year: "false", prior_year_resident: "false", payment_1_type: "withholding" });
    expect(calls.at(-1)!.query.year).toBeUndefined();
    const old = await estimatedTaxPenalty(api, { tax_year: 2023, tax: 1, prior_year_tax: 1, prior_year_agi: 1 });
    expect(old.isError).toBe(true);
    expect(text(old)).toContain("[unsupported_year]");
    const many = await estimatedTaxPenalty(api, { tax: 1, prior_year_tax: 1, prior_year_agi: 1, payments: Array.from({ length: 9 }, () => ({ date: "2026-04-15", amount: 1 })) });
    expect(many.isError).toBe(true);
  });
});
