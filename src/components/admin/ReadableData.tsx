import { Fragment } from "react";

const label = (key: string) => key
  .replace(/([a-z])([A-Z])/g, "$1 $2")
  .replace(/[_-]+/g, " ")
  .replace(/\b\w/g, (value) => value.toUpperCase());

const scalar = (value: unknown) => {
  if (value === null || value === undefined || value === "") return "Not provided";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") return value.toLocaleString();
  return String(value);
};

export const ReadableData = ({ value, empty = "No additional information" }: { value: unknown; empty?: string }) => {
  if (value === null || value === undefined || (typeof value === "string" && !value.trim())) {
    return <span className="text-muted-foreground">{empty}</span>;
  }
  if (typeof value !== "object") return <span>{scalar(value)}</span>;
  if (Array.isArray(value)) {
    if (value.length === 0) return <span className="text-muted-foreground">{empty}</span>;
    return <ul className="list-disc space-y-1 pl-5">{value.map((item, index) => <li key={index}><ReadableData value={item} empty={empty} /></li>)}</ul>;
  }
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length === 0) return <span className="text-muted-foreground">{empty}</span>;
  return <dl className="grid gap-2 sm:grid-cols-2">{entries.map(([key, item]) => <Fragment key={key}><dt className="font-medium text-foreground">{label(key)}</dt><dd className="text-muted-foreground"><ReadableData value={item} empty={empty} /></dd></Fragment>)}</dl>;
};

export const formatFieldLabel = label;
