export type DissipationSort = {column: number; direction: "ascending" | "descending"};

const names = new Intl.Collator("en", {numeric: true, sensitivity: "base"});
const missing = /^(?:|[-—–]|n\/a)$/i;
const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)%?$/;

export function sortDissipationRows(rows: string[][], {column, direction}: DissipationSort) {
  return [...rows].sort((left, right) => {
    const a = left[column]?.trim() ?? "", b = right[column]?.trim() ?? "";
    if (missing.test(a) || missing.test(b)) return Number(missing.test(a)) - Number(missing.test(b));
    const an = numeric.test(a), bn = numeric.test(b);
    if (an !== bn) return an ? -1 : 1;
    const order = an ? parseFloat(a) - parseFloat(b) : names.compare(a, b);
    return direction === "ascending" ? order : -order;
  });
}
