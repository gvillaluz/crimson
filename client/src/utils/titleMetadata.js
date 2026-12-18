const dateFormatter = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });

export function formatRelease(date) {
    if (!date) return "";
    const parsed = new Date(date);
    return Number.isNaN(parsed.getTime()) ? "" : dateFormatter.format(parsed);
}

export function formatCount(count, unit) {
    return count > 0 ? `${count.toLocaleString("en-US")} ${unit}${count === 1 ? "" : "s"}` : "";
}
