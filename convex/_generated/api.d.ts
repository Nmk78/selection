/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as activity from "../activity.js";
import type * as agenda from "../agenda.js";
import type * as announcements from "../announcements.js";
import type * as archive from "../archive.js";
import type * as auth from "../auth.js";
import type * as authz from "../authz.js";
import type * as candidates from "../candidates.js";
import type * as cheers from "../cheers.js";
import type * as faculties from "../faculties.js";
import type * as freeze from "../freeze.js";
import type * as help from "../help.js";
import type * as http from "../http.js";
import type * as metadata from "../metadata.js";
import type * as migration from "../migration.js";
import type * as network from "../network.js";
import type * as rateLimit from "../rateLimit.js";
import type * as rounds from "../rounds.js";
import type * as scoreCalculation from "../scoreCalculation.js";
import type * as secretKeys from "../secretKeys.js";
import type * as setup from "../setup.js";
import type * as users from "../users.js";
import type * as votes from "../votes.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  activity: typeof activity;
  agenda: typeof agenda;
  announcements: typeof announcements;
  archive: typeof archive;
  auth: typeof auth;
  authz: typeof authz;
  candidates: typeof candidates;
  cheers: typeof cheers;
  faculties: typeof faculties;
  freeze: typeof freeze;
  help: typeof help;
  http: typeof http;
  metadata: typeof metadata;
  migration: typeof migration;
  network: typeof network;
  rateLimit: typeof rateLimit;
  rounds: typeof rounds;
  scoreCalculation: typeof scoreCalculation;
  secretKeys: typeof secretKeys;
  setup: typeof setup;
  users: typeof users;
  votes: typeof votes;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
