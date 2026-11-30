import { describe, expect, it } from "vitest";
import {
  COMPONENT_REGISTRY,
  getGroupScreenConfig,
  getVisibleSections,
  GROUP_SCREENS,
  resolveActionAccess,
  resolveFieldAccess,
  type SectionConfig,
} from "./groupScreen.config";

describe("DVT - screen configuration", () => {
  it("is the DVT informal screen", () => {
    const config = getGroupScreenConfig("DVT");
    expect(config.screenId).toBe("dvt-informal-drs");
    expect(config.screenType).toBe("DVT_INFORMAL");
  });

  it("lays the four detail cards out in a four column grid", () => {
    expect(GROUP_SCREENS.DVT.cardsGrid).toEqual({ columns: 4, gap: 2 });
    expect(getVisibleSections("DVT", "cards").map((s) => s.id)).toEqual([
      "card-application",
      "card-source",
      "card-group",
      "card-risk",
    ]);
  });

  it("places quick links, BRE decision and applicant profile in their regions", () => {
    expect(getVisibleSections("DVT", "floating").map((s) => s.id)).toEqual(["quick-links"]);
    expect(getVisibleSections("DVT", "footer").map((s) => s.id)).toEqual(["bre-decision"]);
    expect(getVisibleSections("DVT", "body").map((s) => s.id)).toEqual(["life-assured"]);
  });

  it("gives every section an id that is unique within the screen", () => {
    const ids = GROUP_SCREENS.DVT.sections.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("only uses components that are registered", () => {
    for (const section of GROUP_SCREENS.DVT.sections) {
      expect(Object.keys(COMPONENT_REGISTRY)).toContain(section.component);
    }
  });

  it("sorts the visible sections by order", () => {
    const orders = getVisibleSections("DVT", "cards").map((s) => s.order);
    expect(orders).toEqual([...orders].sort((a, b) => a - b));
  });

  it("offers the four quick links", () => {
    const quickLinks = GROUP_SCREENS.DVT.sections.find((s) => s.id === "quick-links");
    expect(quickLinks && "links" in quickLinks ? (quickLinks.links ?? []).map((l) => l.label) : []).toEqual([
      "Proposal Form & Documents",
      "Previous Policy",
      "Open Task",
      "Audit Trail",
    ]);
  });
});

describe("DVT - field and action access", () => {
  const section: SectionConfig = {
    id: "s",
    component: "DETAIL_CARD",
    order: 1,
    slot: "cards",
    access: "write",
    defaultFieldAccess: "read",
    fields: { name: "hidden" },
  };

  it("uses an explicit field entry first", () => {
    expect(resolveFieldAccess(section, "name")).toBe("hidden");
  });

  it("falls back to the section default field access, then to the section access", () => {
    expect(resolveFieldAccess(section, "other")).toBe("read");
    expect(resolveFieldAccess({ ...section, defaultFieldAccess: undefined }, "other")).toBe("write");
  });

  it("uses an explicit action entry and otherwise the section access", () => {
    const bre = GROUP_SCREENS.DVT.sections.find((s) => s.id === "bre-decision");
    expect(bre).toBeDefined();
    if (!bre) return;
    expect(resolveActionAccess(bre, "refresh")).toBe("write");
    expect(resolveActionAccess(bre, "viewDetail")).toBe("read");
    expect(resolveActionAccess(bre, "unknown")).toBe("write");
  });

  it("makes the detail cards read only", () => {
    for (const card of getVisibleSections("DVT", "cards")) {
      expect(card.access).toBe("read");
      expect(resolveFieldAccess(card, "any")).toBe("read");
    }
  });
});
