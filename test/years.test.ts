import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CalcBlocClient, type CountryInfo } from "../src/api.js";
import { resolveCalcYear } from "../src/resolve.js";
import { compareCountries, listCountries, takeHomePay, taxTables } from "../src/tools.js";
import { mockFetch, type MockReply } from "./mock-api.js";

/**
 * 0.6.0: the tax year of a calculation. The fixtures are answers of the site's API code (1.13.0): "2027" with today's
 * date (2026-12-26) and "latest" with the build date set to 2027-01-02, when the calculators have moved to 2027 but the
 * tax tables still list 2026 as the current year.
 */
const load = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));
const text = (r: { content: { text: string }[] }) => r.content.map((c) => c.text).join("\n");
const sc = (r: { structuredContent?: Record<string, unknown> }) => r.structuredContent as Record<string, any>;
const countries = (load("countries.json") as { countries: CountryInfo[] }).countries;
const by = (code: string) => countries.find((c) => c.code === code)!;

const client = () => {
  const m = mockFetch((u): MockReply | undefined => {
    const q = u.searchParams;
    if (u.pathname.endsWith("/net-salary") && q.get("country") === "poland") return { status: 200, body: load(q.get("year") === "2027" ? "net-salary-poland-2027.json" : "net-salary-poland-latest.json") };
    if (u.pathname.endsWith("/tax-tables/poland/2027")) return { status: 200, body: load("table-poland-2027.json") };
    if (u.pathname.endsWith("/compare") && q.get("a") === "poland") return { status: 200, body: load("compare-poland-estonia-2027.json") };
    return undefined;
  });
  return { api: new CalcBlocClient({ apiUrl: "https://calcbloc.test/api/v1", fetch: m.fetch }), calls: m.calls };
};

describe("tax years", () => {
  it("accepts every calculation year and leaves the default to the API", () => {
    const pl = by("poland");
    expect(pl.current_year).toBe("2026");
    expect(resolveCalcYear(pl, "2027")).toBe("2027");
    expect(resolveCalcYear(pl, "2026")).toBe("2026");
    expect(resolveCalcYear(pl, undefined)).toBe("latest");
    expect(() => resolveCalcYear(pl, "2024")).toThrow("calculations: 2027, 2026");
    expect(resolveCalcYear(by("uk"), "2026/27")).toBe("2026-27");
  });

  it("a table year the calculator does not have points to the tax tables", () => {
    const c = countries.find((x) => x.endpoints["net-salary"] && x.years_available.includes("2027") && !x.calculation_years!.includes("2027"))!;
    expect(() => resolveCalcYear(c, "2027")).toThrow(/the tax year 2026 only.*get_tax_tables with year "2027"/);
  });

  it("without calculation_years (API before 1.11) only the current year is accepted", () => {
    const old = { ...by("poland"), calculation_years: undefined };
    expect(resolveCalcYear(old, "2026")).toBe("2026");
    expect(() => resolveCalcYear(old, "2027")).toThrow("the tax year 2026 only");
  });

  for (const year of ["2027", undefined])
    it(`Poland, year ${year ?? "not given, on 2 January 2027"}: 2027 figures with 2027 tables and sources`, async () => {
      const { api, calls } = client();
      const r = await takeHomePay(api, { country: "pl", gross_salary: 120000, year });
      expect(r.isError).toBeFalsy();
      expect(calls.find((c) => c.path === "/net-salary")!.query.year).toBe(year ?? "latest");
      expect(sc(r).taxYear).toBe("2027");
      expect(sc(r).taxTablesUrl).toContain("/poland/tax-tables/2027");
      expect(calls.some((c) => c.path === "/tax-tables/poland/2027")).toBe(true);
      expect(calls.some((c) => c.path === "/tax-tables/poland/2026")).toBe(false);
      expect(sc(r).sources.length).toBeGreaterThan(0);
    });

  it("a comparison shows the year the API used on each side", async () => {
    const r = await compareCountries(client().api, { country_a: "pl", country_b: "ee", gross_salary: 120000 });
    expect(sc(r).a.taxYear).toBe("2027");
    expect(sc(r).taxYear).toBe("2027 (Poland) / 2027 (Estonia)");
  });

  it("a 2027 table that is still being completed says so", async () => {
    const r = await taxTables(client().api, { country: "pl", year: "2027" });
    expect(sc(r).taxYear).toBe("2027");
    expect(sc(r).warnings.join(" ")).toContain("This table holds the 2027 figures officially published by");
    expect(text(r)).toContain("Not published yet");
  });

  it("list_countries shows the calculation years", async () => {
    const all = sc(await listCountries(client().api, {})).countries as { shortCode: string; calculationYears: string[] }[];
    expect(all.find((c) => c.shortCode === "pl")!.calculationYears).toEqual(["2027", "2026"]);
    expect(all.find((c) => c.shortCode === "it")!.calculationYears).toEqual([]);
    expect(text(await listCountries(client().api, { country: "pl" }))).toContain("calculation years: 2027, 2026");
  });
});
