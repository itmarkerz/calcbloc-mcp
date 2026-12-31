import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startMockServer } from "./mock-api.js";

/**
 * End to end over stdio: spawns the built server (dist/index.js) with the SDK client, pointed at a local mock of the
 * CalcBloc API. Set TRANSCRIPT_DIR to save each request and response as JSON.
 */
const entry = fileURLToPath(new URL("../dist/index.js", import.meta.url));
const transcriptDir = process.env.TRANSCRIPT_DIR;

let mock: Awaited<ReturnType<typeof startMockServer>>;
let client: Client;

type CallResult = Awaited<ReturnType<Client["callTool"]>>;

function save(file: string, data: unknown) {
  if (!transcriptDir) return;
  mkdirSync(transcriptDir, { recursive: true });
  writeFileSync(join(transcriptDir, file), JSON.stringify(data, null, 2));
}

async function call(name: string, args: Record<string, unknown>): Promise<CallResult> {
  const result = await client.callTool({ name, arguments: args });
  const tag = Object.values(args)
    .filter((v) => typeof v !== "object")
    .join("-")
    .replace(/[^a-z0-9-]+/gi, "_");
  save(`${name}-${tag}.json`, { request: { method: "tools/call", params: { name, arguments: args } }, response: result });
  return result;
}

const textOf = (r: CallResult) => (r.content as { type: string; text: string }[]).map((c) => c.text).join("\n");

beforeAll(async () => {
  mock = await startMockServer();
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [entry],
    env: { CALCBLOC_API_URL: mock.url, CALCBLOC_API_KEY: "cb_test_key", PATH: process.env.PATH ?? "", SystemRoot: process.env.SystemRoot ?? "" },
    stderr: "pipe",
  });
  client = new Client({ name: "calcbloc-mcp-test", version: "1.0.0" });
  await client.connect(transport);
});

afterAll(async () => {
  await client?.close();
  await mock?.close();
});

describe("stdio server", () => {
  it("identifies itself and lists forty read-only tools with input and output schemas", async () => {
    expect(client.getServerVersion()?.name).toBe("calcbloc-mcp");
    expect(client.getInstructions()).toContain("Data by CalcBloc");
    const { tools } = await client.listTools();
    save("tools-list.json", { request: { method: "tools/list" }, response: { tools } });
    expect(tools.map((t) => t.name)).toEqual([
      "calculate_take_home_pay",
      "calculate_employer_cost",
      "compare_countries",
      "calculate_supplemental_withholding",
      "calculate_equity_tax",
      "calculate_cross_border_equity",
      "calculate_import_duty",
      "get_tariff",
      "list_trade_agreements",
      "get_tax_tables",
      "search_tax_facts",
      "get_tax_calendar",
      "get_tax_treaties",
      "get_irs_interest_rates",
      "calculate_estimated_tax_penalty",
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
      "list_countries",
    ]);
    for (const t of tools) {
      expect(t.inputSchema.type).toBe("object");
      expect(t.outputSchema?.type).toBe("object");
      expect(t.annotations?.readOnlyHint).toBe(true);
      expect(t.description!.length).toBeGreaterThan(40);
    }
  });

  it("calculate_take_home_pay", async () => {
    const r = await call("calculate_take_home_pay", { country: "uk", gross_salary: 50000, region: "scotland" });
    expect(r.isError).toBeFalsy();
    const s = r.structuredContent as Record<string, any>;
    expect(s).toMatchObject({ taxYear: "2026-27", netAnnual: 38024.07, attribution: "Data by CalcBloc" });
    expect(s.sources.length).toBeGreaterThan(0);
    expect(textOf(r)).toContain("Official sources:");
    expect(mock.calls.every((c) => c.apiKey === "cb_test_key")).toBe(true);
  });

  it("calculate_employer_cost", async () => {
    const r = await call("calculate_employer_cost", { country: "germany", gross_salary: 60000 });
    expect(r.isError).toBeFalsy();
    expect(r.structuredContent).toMatchObject({ taxYear: "2026", totalCost: 73392, attribution: "Data by CalcBloc" });
  });

  it("compare_countries", async () => {
    const r = await call("compare_countries", { country_a: "uk", country_b: "germany", gross_salary: 50000 });
    expect(r.isError).toBeFalsy();
    expect((r.structuredContent as Record<string, any>).taxYear).toContain("2026-27");
  });

  it("calculate_supplemental_withholding (output validated against the schema by the SDK)", async () => {
    const r = await call("calculate_supplemental_withholding", { country: "us", region: "California", gross_salary: 150000, amount: 10000, type: "bonus" });
    expect(r.isError, textOf(r)).toBeFalsy();
    expect(r.structuredContent).toMatchObject({ taxYear: "2026", totalWithheld: 4118, attribution: "Data by CalcBloc" });
  });

  it("calculate_equity_tax (output validated against the schema by the SDK)", async () => {
    const r = await call("calculate_equity_tax", {
      country: "uk",
      instrument: "emi",
      units: 1000,
      grant_date: "2022-05-01",
      event_date: "2026-06-01",
      fmv_grant: 5,
      fmv_event: 12,
      exercise_price: 3,
      gross_salary: 30000,
      options: { readily_convertible: false },
    });
    expect(r.isError, textOf(r)).toBeFalsy();
    expect(r.structuredContent).toMatchObject({ taxYear: "2026-27", taxableAtEvent: 2000, attribution: "Data by CalcBloc" });
  });

  it("rejects an instrument outside the enum through schema validation", async () => {
    const r = await client.callTool({ name: "calculate_equity_tax", arguments: { country: "us", instrument: "warrant", units: 1, grant_date: "2025-01-01", event_date: "2026-01-01", fmv_event: 1, gross_salary: 1 } });
    expect(r.isError).toBe(true);
    expect(textOf(r)).toMatch(/instrument/);
  });

  it("API 1.9 tools: import duty, tariff, agreements, calendar, facts and cross-border equity (outputs validated by the SDK)", async () => {
    const duty = await call("calculate_import_duty", { destination: "de", origin: "cn", hs_code: "7318 15 42 10", customs_value: 5000 });
    expect(duty.isError, textOf(duty)).toBeFalsy();
    expect(duty.structuredContent).toMatchObject({ currency: "EUR", totals: { customsDuty: 185, complete: false }, attribution: "Data by CalcBloc" });
    const tariff = await call("get_tariff", { destination: "gb", hs_code: "0901", origin: "in" });
    expect(tariff.isError, textOf(tariff)).toBeFalsy();
    const agreements = await call("list_trade_agreements", { destination: "us" });
    expect(agreements.isError, textOf(agreements)).toBeFalsy();
    const calendar = await call("get_tax_calendar", { country: "uk" });
    expect(calendar.isError, textOf(calendar)).toBeFalsy();
    const all = await call("get_tax_calendar", {});
    expect(all.isError, textOf(all)).toBeFalsy();
    const facts = await call("search_tax_facts", { country: "uk", tax_type: "income.pit" });
    expect(facts.isError, textOf(facts)).toBeFalsy();
    const xb = await call("calculate_cross_border_equity", {
      instrument: "rsu",
      units: 1000,
      grant_date: "2024-01-01",
      event_date: "2025-06-30",
      fmv_event: 50,
      periods: [
        { country: "us", start: "2024-01-01", end: "2024-12-31", workdays: 220 },
        { country: "uk", start: "2025-01-01", end: "2025-06-30", workdays: 120 },
      ],
      salaries: { us: 150000, uk: 80000 },
    });
    expect(xb.isError, textOf(xb)).toBeFalsy();
    expect(xb.structuredContent).toMatchObject({ estimate: true, totalIncome: 50000 });
  });

  it("API 1.10: get_tax_treaties and the verification marker (outputs validated by the SDK)", async () => {
    const treaties = await call("get_tax_treaties", { country: "India", partner: "uk" });
    expect(treaties.isError, textOf(treaties)).toBeFalsy();
    expect(treaties.structuredContent).toMatchObject({ country: "in", partner: "gb", count: 1, attribution: "Data by CalcBloc" });
    const ee = await call("calculate_take_home_pay", { country: "ee", gross_salary: 36000, options: { funded_pension: "2" } });
    expect(ee.isError, textOf(ee)).toBeFalsy();
    expect(ee.structuredContent).toMatchObject({ verification: { status: "official-example" } });
    const pl = await call("calculate_employer_cost", { country: "pl", gross_salary: 120000 });
    expect(pl.isError, textOf(pl)).toBeFalsy();
    expect(pl.structuredContent).toMatchObject({ totalCost: 144576, verification: { status: "official-example" } });
  });

  it("get_tax_tables", async () => {
    const r = await call("get_tax_tables", { country: "uk", region: "scotland", group: "income-tax" });
    expect(r.isError).toBeFalsy();
    const s = r.structuredContent as Record<string, any>;
    expect(s.region).toBe("scotland");
    expect(s.sources.every((x: { url: string }) => x.url.startsWith("https://"))).toBe(true);
  });

  it("list_countries", async () => {
    const r = await call("list_countries", { country: "canada" });
    expect(r.isError).toBeFalsy();
    expect(textOf(r)).toContain("on (Ontario)");
  });

  it("returns a tool error (not a crash) for countries without calculations", async () => {
    const r = await call("calculate_take_home_pay", { country: "italy", gross_salary: 50000 });
    expect(r.isError).toBe(true);
    expect(textOf(r)).toContain("https://calcbloc.com/italy/tax-tables/2026");
  });

  it("rejects invalid arguments through schema validation", async () => {
    const r = await client.callTool({ name: "calculate_take_home_pay", arguments: { country: "uk", gross_salary: -5 } });
    expect(r.isError).toBe(true);
    expect(textOf(r)).toMatch(/gross_salary/);
  });
});
