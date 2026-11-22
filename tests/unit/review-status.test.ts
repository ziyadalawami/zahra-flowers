import { describe, expect, it } from "vitest";
import {
  REVIEW_STATUSES,
  MODERATION_INTENTS,
  afterCustomerEdit,
  allowedIntents,
  moderationOutcome,
  rejectReasonKey,
  reviewStatusKey,
  type ModerationIntent,
  type ReviewStatusValue,
} from "@/lib/reviews/review-status";

const PHOTOS = [
  { id: "p1", state: "PENDING" as const },
  { id: "p2", state: "PENDING" as const },
];

describe("allowed transitions (specs/017-product-reviews data-model.md)", () => {
  const allowed: Record<ReviewStatusValue, ModerationIntent[]> = {
    PENDING: ["publish", "reject"],
    PUBLISHED: ["updatePhotos", "takeDown"],
    REJECTED: ["publish"],
  };

  for (const status of REVIEW_STATUSES) {
    for (const intent of MODERATION_INTENTS) {
      const ok = allowed[status].includes(intent);
      it(`${intent} from ${status} is ${ok ? "allowed" : "refused"}`, () => {
        expect(allowedIntents(status).includes(intent)).toBe(ok);
        const outcome = moderationOutcome({
          status,
          intent,
          photos: [],
          decisions: {},
          reason: "SPAM",
        });
        if (ok) expect(outcome.ok).toBe(true);
        else expect(outcome).toEqual({ ok: false, error: "transitionNotAllowed" });
      });
    }
  }
});

describe("publish (FR-012)", () => {
  it("needs a decision on every photo", () => {
    expect(
      moderationOutcome({ status: "PENDING", intent: "publish", photos: PHOTOS, decisions: { p1: "approve" } }),
    ).toEqual({ ok: false, error: "photoDecisionMissing" });
  });

  it("publishes with the photo decisions and events", () => {
    const outcome = moderationOutcome({
      status: "PENDING",
      intent: "publish",
      photos: PHOTOS,
      decisions: { p1: "approve", p2: "reject" },
    });
    expect(outcome).toEqual({
      ok: true,
      nextStatus: "PUBLISHED",
      publishedChanged: true,
      publicChanged: true,
      photoStates: [
        { photoId: "p1", state: "APPROVED" },
        { photoId: "p2", state: "REJECTED" },
      ],
      events: [
        { action: "PUBLISHED" },
        { action: "PHOTO_APPROVED", photoId: "p1" },
        { action: "PHOTO_REJECTED", photoId: "p2" },
      ],
    });
  });

  it("publishes a review without photos", () => {
    const outcome = moderationOutcome({ status: "REJECTED", intent: "publish", photos: [], decisions: {} });
    expect(outcome.ok && outcome.nextStatus).toBe("PUBLISHED");
  });
});

describe("reject and take down (FR-011)", () => {
  it("needs a reason", () => {
    expect(moderationOutcome({ status: "PENDING", intent: "reject", photos: [], decisions: {} })).toEqual({
      ok: false,
      error: "reasonRequired",
    });
    expect(moderationOutcome({ status: "PUBLISHED", intent: "takeDown", photos: [], decisions: {} })).toEqual({
      ok: false,
      error: "reasonRequired",
    });
  });

  it("rejecting a pending review changes nothing public", () => {
    const outcome = moderationOutcome({
      status: "PENDING",
      intent: "reject",
      photos: PHOTOS,
      decisions: {},
      reason: "OFFENSIVE_LANGUAGE",
    });
    expect(outcome).toMatchObject({
      ok: true,
      nextStatus: "REJECTED",
      publishedChanged: false,
      publicChanged: false,
      events: [{ action: "REJECTED", reason: "OFFENSIVE_LANGUAGE" }],
    });
  });

  it("taking down changes the rating and the pages", () => {
    const outcome = moderationOutcome({
      status: "PUBLISHED",
      intent: "takeDown",
      photos: [],
      decisions: {},
      reason: "CONTENT_RULES",
    });
    expect(outcome).toMatchObject({
      ok: true,
      nextStatus: "REJECTED",
      publishedChanged: true,
      publicChanged: true,
      events: [{ action: "TAKEN_DOWN", reason: "CONTENT_RULES" }],
    });
  });
});

describe("updatePhotos on a published review", () => {
  const published = [
    { id: "p1", state: "APPROVED" as const },
    { id: "p2", state: "APPROVED" as const },
  ];

  it("records only the photos that change", () => {
    const outcome = moderationOutcome({
      status: "PUBLISHED",
      intent: "updatePhotos",
      photos: published,
      decisions: { p1: "approve", p2: "reject" },
    });
    expect(outcome).toMatchObject({
      ok: true,
      publishedChanged: false,
      publicChanged: true,
      events: [{ action: "PHOTO_REJECTED", photoId: "p2" }],
    });
  });

  it("changes nothing public when nothing changes", () => {
    const outcome = moderationOutcome({
      status: "PUBLISHED",
      intent: "updatePhotos",
      photos: published,
      decisions: { p1: "approve", p2: "approve" },
    });
    expect(outcome).toMatchObject({ ok: true, publicChanged: false, events: [] });
  });
});

describe("customer edits (FR-026, clarification Q1)", () => {
  it("always return the review to pending", () => {
    expect(afterCustomerEdit("PUBLISHED")).toEqual({ nextStatus: "PENDING", wasPublished: true });
    expect(afterCustomerEdit("PENDING")).toEqual({ nextStatus: "PENDING", wasPublished: false });
    expect(afterCustomerEdit("REJECTED")).toEqual({ nextStatus: "PENDING", wasPublished: false });
  });
});

describe("message keys", () => {
  it("maps statuses and reasons to camelCase keys", () => {
    expect(reviewStatusKey("PUBLISHED")).toBe("published");
    expect(rejectReasonKey("PERSONAL_INFORMATION")).toBe("personalInformation");
  });
});
