// src/lib/sections.ts
import type { ProjectsFieldData } from "../types/kanorio";

// A project's page body is its `sections` json field: blocks the site owner adds in order. Their types come from the field's
// schema, but a stored value can be older than the schema or newer than this front end. Check each block before drawing it
// and skip the ones this page does not know, so one unexpected block does not take the whole page down
export type Section = NonNullable<ProjectsFieldData["sections"]>[number];

export function readSections(value: unknown): Section[] {
  if (!Array.isArray(value)) return [];
  return value.filter((block): block is Section => {
    if (!block || typeof block !== "object") return false;
    const fields = block as Record<string, unknown>;
    if (fields.type === "text") return typeof fields.text === "string" && (fields.heading === undefined || typeof fields.heading === "string");
    if (fields.type === "image") return typeof fields.image === "string" && fields.image.startsWith("asset:");
    return false;
  });
}

// An image inside a json value is written as `asset:<id>`. Kanorio resolves it into the response's `assets`, keyed by the id
export const assetIdOf = (reference: string) => reference.slice("asset:".length);
