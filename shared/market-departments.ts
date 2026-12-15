export const departments = ["home", "beauty", "food", "fresh"] as const;
export type Department = (typeof departments)[number];

// Use catalogue labels only for discovery. Keep the backend category verbatim for navigation.
export function departmentOf(category: string): Department {
  const name = category
    .toLowerCase()
    .replace(/[أإآ]/g, "ا")
    .replace(/[\u064B-\u065Fـ]/g, "");
  if (
    /جمال|تجميل|مكياج|ميك اب|عطور|بشرة|عناي[ةه]|شامبو|شعر|beauty|cosmetic|skin care|personal care|makeup|hair care|perfume/.test(
      name,
    )
  )
    return "beauty";
  if (
    /وجبات|جاهز|مطبوخ|ساندوتش|سندوتش|بيتزا|برجر|ركن الاكل|اكل بيتي|ready meal|prepared|pizza|sandwich|burger/.test(
      name,
    )
  )
    return "food";
  if (
    /فريش|طازج|خض[را]|فاكه|فواكه|لحوم|دواجن|اسماك|البان|اجبان|مخبوز|fresh|fruit|vegetable|meat|poultry|fish|dairy|bakery/.test(
      name,
    )
  )
    return "fresh";
  return "home";
}

export function marketSections(
  names: readonly string[],
  requested: Department,
) {
  const groups = names.map((name) => ({ name, key: departmentOf(name) }));
  const tabs = departments.filter(
    (key) => key === "home" || groups.some((g) => g.key === key),
  );
  const active = tabs.includes(requested) ? requested : "home";
  const categories = groups
    .filter((g) => active === "home" || g.key === active)
    .map((g) => g.name);
  return { tabs, active, categories };
}
