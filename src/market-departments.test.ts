import { expect, it } from "vitest";
import { marketSections, departmentOf } from "../shared/market-departments";
import { kioskGroups, isAhoKiosk } from "../shared/kiosk-catalogue";

it("keeps the dashboard labels and order, even for unfamiliar categories", () => {
  const names = ["ألبان", "بقالة", "العناية الشخصية", "وجبات جاهزة", "مخبوزات"];
  expect(marketSections(names, "home").categories).toEqual(names);
  expect(marketSections(names, "fresh").categories).toEqual([
    "ألبان",
    "مخبوزات",
  ]);
  expect(marketSections(names, "beauty").categories).toEqual([
    "العناية الشخصية",
  ]);
  expect(marketSections(names, "food").categories).toEqual(["وجبات جاهزة"]);
  expect(departmentOf("Fresh fruit")).toBe("fresh");
});
it("drops empty tabs and restores home on new inventory", () => {
  expect(marketSections(["منظفات"], "beauty")).toEqual({
    tabs: ["home"],
    active: "home",
    categories: ["منظفات"],
  });
  expect(marketSections([], "food").categories).toEqual([]);
});
it("does not interpret other stores as AHO kiosk or change product references", () => {
  expect(isAhoKiosk({ name: " AHO  كشك " })).toBe(true);
  expect(isAhoKiosk({ name: "كشك المدينة" })).toBe(false);
  const items = [
    { category: "شاي", price: 100 },
    { category: "جبن", price: 120 },
    { category: "شاي", price: 200 },
  ];
  expect(kioskGroups(items)[0].items[1]).toBe(items[2]);
});
