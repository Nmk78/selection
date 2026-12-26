import { convexAuth } from "@convex-dev/auth/server";
import Google from "@auth/core/providers/google";
import { MutationCtx } from "./_generated/server";

// Validate environment variables
if (!process.env.AUTH_GOOGLE_ID) {
  throw new Error("AUTH_GOOGLE_ID environment variable is not set");
}
if (!process.env.AUTH_GOOGLE_SECRET) {
  throw new Error("AUTH_GOOGLE_SECRET environment variable is not set");
}

// Configure Google provider
const googleProvider = Google({
  clientId: process.env.AUTH_GOOGLE_ID,
  clientSecret: process.env.AUTH_GOOGLE_SECRET,
});


export const { auth, signIn, signOut, store, isAuthenticated } = convexAuth({
  providers: [googleProvider, ],
  callbacks: {
    async createOrUpdateUser(genericCtx, args) {
      // The callback's ctx is untyped; cast it so the schema's indexes can be used.
      const ctx = genericCtx as unknown as MutationCtx;
      // Check if user already exists by ID
      if (args.existingUserId) {
        // Existing user - allow sign in
        return args.existingUserId;
      }

      // New user - check if they're invited
      const email = args.profile?.email;
      if (!email || typeof email !== "string") {
        throw new Error("Email is required");
      }

      const normalizedEmail = email.toLowerCase().trim();

      // Check if user already exists by email (existing users can always sign in).
      // Emails are stored lowercased, so the index lookup matches.
      const existingUser = await ctx.db
        .query("users")
        .withIndex("email", (q) => q.eq("email", normalizedEmail))
        .first();
      if (existingUser) {
        // Existing user - allow sign in
        return existingUser._id;
      }

      // New user - check if they're invited
      const invites = await ctx.db
        .query("invites")
        .withIndex("by_email", (q) => q.eq("email", normalizedEmail))
        .collect();
      const invite = invites.find((i) => !i.used);
      if (!invite) {
        throw new Error("You are not invited. Please contact an admin.");
      }

      // Create the user
      const userId = await ctx.db.insert("users", {
        email: normalizedEmail,
        name: typeof args.profile?.name === "string" ? args.profile.name : undefined,
        image: typeof args.profile?.image === "string" ? args.profile.image : undefined,
        role: invite.role ?? "user",
        facultyIds: invite.facultyIds,
      });

      // Mark invite as used
      await ctx.db.patch(invite._id, { used: true, usedAt: Date.now() });

      return userId;
    },
  },
});
