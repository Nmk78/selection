import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { authTables } from "@convex-dev/auth/server";

// The current step of the agenda board. `at` goes up with every change and `tag`
// names that change; slides and command are explained in lib/agenda.ts.
export const agendaLiveFields = {
  at: v.number(),
  tag: v.string(),
  pos: v.object({ id: v.string(), phase: v.union(v.literal("start"), v.literal("middle"), v.literal("end")) }),
  slides: v.record(v.string(), v.number()),
  playing: v.boolean(),
  command: v.object({ n: v.number(), type: v.union(v.literal("restart"), v.literal("skip"), v.literal("reset")) }),
};

export default defineSchema({
  ...authTables,

  // Users table extended with role
  users: defineTable({
    name: v.optional(v.string()),
    image: v.optional(v.string()),
    email: v.optional(v.string()),
    emailVerificationTime: v.optional(v.number()),
    phone: v.optional(v.string()),
    phoneVerificationTime: v.optional(v.number()),
    isAnonymous: v.optional(v.boolean()),
    // "owner" sees and controls everything. "admin" only the events of `facultyIds`
    // (none listed = no access). Nothing in the dashboard can make an owner: see setup.ts.
    role: v.optional(v.union(v.literal("owner"), v.literal("admin"), v.literal("user"))),
    facultyIds: v.optional(v.array(v.id("faculties"))),
  }).index("email", ["email"]),

  // The faculties that run events. `slug` is the address (/f/fcs); earlier ones
  // stay in `oldSlugs`, so printed posters keep working.
  faculties: defineTable({
    name: v.string(),
    nameMy: v.optional(v.string()),
    short: v.string(),
    slug: v.string(),
    oldSlugs: v.optional(v.array(v.string())),
    order: v.number(),
    createdAt: v.number(),
  }).index("by_slug", ["slug"]),

  // Who did what in the dashboard. Only added to, never changed; read by the owner.
  activityLog: defineTable({
    at: v.number(),
    userId: v.optional(v.id("users")),
    who: v.string(),
    action: v.string(),
    roomId: v.optional(v.id("metadata")),
    detail: v.optional(v.string()),
  })
    .index("by_at", ["at"])
    .index("by_roomId", ["roomId", "at"]),

  metadata: defineTable({
    title: v.string(),
    slug: v.optional(v.string()),
    // Missing only until setup.ts has run: then only the owner can manage the event
    facultyId: v.optional(v.id("faculties")),
    // One event per faculty is live at a time
    active: v.boolean(),
    // Set = nothing about the event can change until the owner unfreezes it
    frozen: v.optional(v.object({ at: v.number(), auto: v.boolean() })),
    // The scores as they were when it froze; the results pages show these
    finalScores: v.optional(
      v.array(
        v.object({
          candidateId: v.id("candidates"),
          totalVotes: v.number(),
          totalRating: v.number(),
          combinedScore: v.number(),
          isFinalist: v.boolean(),
        })
      )
    ),
    description: v.string(),
    maleForSecondRound: v.number(),
    femaleForSecondRound: v.number(),
    leaderBoardCandidates: v.number(),
    // How winners are decided. Missing = "combined" (60% votes + 40% judges),
    // which keeps the results of events created before this setting existed.
    scoring: v.optional(v.union(v.literal("combined"), v.literal("judgeOnly"))),
    // The finalists, fixed when First vote closes (sorted by id, so the order
    // says nothing about the vote). Missing = worked out live from the votes,
    // as in rooms from before this field existed. Never sent to the public.
    finalistIds: v.optional(v.array(v.id("candidates"))),
    // An admin chose to mark the finalists on the public home page. Missing = not marked.
    finalistsShown: v.optional(v.boolean()),
    round: v.optional(v.union(
      v.literal("preview"),
      v.literal("first"),
      v.literal("firstVotingClosed"),
      v.literal("secondPreview"),
      v.literal("second"),
      v.literal("secondVotingClosed"),

      v.literal("closed"),
      v.literal("voting"),
      v.literal("judge"),
      v.literal("result")
    )),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_active", ["active"])
    .index("by_slug", ["slug"]),

  candidates: defineTable({
    roomId: v.id("metadata"),
    name: v.string(),
    slug: v.string(),
    intro: v.string(),
    gender: v.union(v.literal("male"), v.literal("female")),
    major: v.string(),
    profileImage: v.string(),
    carouselImages: v.array(v.string()),
    height: v.number(),
    age: v.number(),
    weight: v.number(),
    hobbies: v.array(v.string()),
    // KS / QS number, by gender. Optional: often decided after they are added
    number: v.optional(v.number()),
  })
    .index("by_roomId", ["roomId"])
    .index("by_slug", ["slug"])
    .index("by_roomId_gender", ["roomId", "gender"])
    .index("by_slug_roomId", ["slug", "roomId"]),

  secretKeys: defineTable({
    adminId: v.string(),
    roomId: v.id("metadata"),
    secretKey: v.string(),
    firstRoundMale: v.boolean(),
    firstRoundFemale: v.boolean(),
    secondRoundMale: v.boolean(),
    secondRoundFemale: v.boolean(),
  })
    .index("by_secretKey", ["secretKey"])
    .index("by_roomId", ["roomId"])
    .index("by_secretKey_roomId", ["secretKey", "roomId"]),

  specialSecretKeys: defineTable({
    adminId: v.string(),
    roomId: v.id("metadata"),
    specialSecretKey: v.string(),
    used: v.boolean(),
    ratings: v.array(
      v.object({
        candidateId: v.string(),
        rating: v.number(),
      })
    ),
  })
    .index("by_specialSecretKey", ["specialSecretKey"])
    .index("by_roomId", ["roomId"])
    .index("by_specialSecretKey_roomId", ["specialSecretKey", "roomId"]),

  votes: defineTable({
    roomId: v.id("metadata"),
    candidateId: v.id("candidates"),
    totalVotes: v.number(),
    totalRating: v.number(),
  })
    .index("by_roomId", ["roomId"])
    .index("by_candidateId", ["candidateId"])
    .index("by_roomId_candidateId", ["roomId", "candidateId"]),

  // Invites table for invite-only access
  invites: defineTable({
    email: v.string(),
    role: v.union(v.literal("admin"), v.literal("user")),
    facultyIds: v.optional(v.array(v.id("faculties"))),
    invitedBy: v.optional(v.id("users")),
    used: v.boolean(),
    usedAt: v.optional(v.number()),
    createdAt: v.number(),
  }).index("by_email", ["email"]),

  // Announcements table
  announcements: defineTable({
    message: v.string(),
    type: v.union(
      v.literal("info"),
      v.literal("important"),
        v.literal("warning"),
        v.literal("success")
    ),
    active: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_active", ["active"]),

  // Announcement history table
  announcementHistory: defineTable({
    announcementId: v.id("announcements"),
    action: v.union(v.literal("activated"), v.literal("deactivated")),
    userId: v.id("users"),
    timestamp: v.number(),
  })
    .index("by_announcementId", ["announcementId"])
    .index("by_announcementId_timestamp", ["announcementId", "timestamp"]),

  // Preset cheers people can pick from (admins add/edit/remove them). Nobody
  // can type free text, so there's nothing to moderate.
  cheerPresets: defineTable({
    text: v.string(),
    active: v.boolean(),
    order: v.number(),
    createdAt: v.number(),
  }).index("by_order", ["order"]),

  // One reaction per browser per candidate. `browserId` is a random id kept in
  // the visitor's browser; `ipHash` is a salted hash of their network address,
  // used only to cap how many reactions one network can add.
  reactions: defineTable({
    roomId: v.id("metadata"),
    candidateId: v.id("candidates"),
    kind: v.union(
      v.literal("heart"),
      v.literal("clap"),
      v.literal("crown"),
      v.literal("fire"),
      v.literal("love")
    ),
    browserId: v.string(),
    ipHash: v.string(),
    createdAt: v.number(),
  })
    .index("by_candidate_browser", ["candidateId", "browserId"])
    .index("by_candidate_ip", ["candidateId", "ipHash"]),

  // Running totals so pages don't count every reaction on each load.
  reactionTotals: defineTable({
    roomId: v.id("metadata"),
    candidateId: v.id("candidates"),
    kind: v.string(),
    count: v.number(),
  })
    .index("by_candidate_kind", ["candidateId", "kind"])
    .index("by_room", ["roomId"]),

  // One preset cheer per browser per candidate, which can be changed (same limits as reactions).
  cheers: defineTable({
    roomId: v.id("metadata"),
    candidateId: v.id("candidates"),
    presetId: v.id("cheerPresets"),
    browserId: v.string(),
    ipHash: v.string(),
    createdAt: v.number(),
  })
    .index("by_candidate", ["candidateId"])
    .index("by_candidate_browser", ["candidateId", "browserId"])
    .index("by_candidate_ip", ["candidateId", "ipHash"])
    .index("by_presetId", ["presetId"]),

  // Running cheer counts per candidate and preset, kept in step by the cheer
  // mutation (and preset deletion), so pages never count every cheer.
  // cheers:backfillCheerTotals rebuilds it from `cheers`.
  cheerTotals: defineTable({
    roomId: v.id("metadata"),
    candidateId: v.id("candidates"),
    presetId: v.id("cheerPresets"),
    count: v.number(),
  })
    .index("by_candidate_preset", ["candidateId", "presetId"])
    .index("by_room", ["roomId"])
    .index("by_preset", ["presetId"]),

  // The agenda board (convex/agenda.ts): one row per event in each table
  agendaPlan: defineTable({ roomId: v.optional(v.id("metadata")), json: v.string() }).index("by_roomId", ["roomId"]),
  agendaLive: defineTable({ roomId: v.optional(v.id("metadata")), ...agendaLiveFields }).index("by_roomId", ["roomId"]),

  // Global limits on wrong voter keys / judge codes (convex/rateLimit.ts).
  // One row per limit and shard; `count` misses since `windowStart`.
  rateLimits: defineTable({
    name: v.string(),
    shard: v.number(),
    windowStart: v.number(),
    count: v.number(),
  }).index("by_name_shard", ["name", "shard"]),
});
