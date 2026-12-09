import "server-only";

import { auth } from "@clerk/nextjs/server";

import { PAID_PLAN_SLUG } from "@/lib/usage-limits";

// Slug of the Clerk plan that unlocks every billable feature (bots + sandboxes).
export const PAID_PLAN = PAID_PLAN_SLUG;

// Path of the pricing page; only reachable through the upgrade toast, not the sidebar.
export const PRICING_PATH = "/pricing";

// Shared failure for gated server actions; `upgradeRequired` tells the client to show the upgrade toast.
export const UPGRADE_REQUIRED = {
  ok: false as const,
  error: "Upgrade to the Pro plan to use bots and sandboxes",
  upgradeRequired: true as const,
};

// True when the signed-in user is on the paid plan. Reads request data, so call it inside a request.
export const hasPaidPlan = async () => {
  const { has } = await auth();
  return has({ plan: PAID_PLAN });
};
