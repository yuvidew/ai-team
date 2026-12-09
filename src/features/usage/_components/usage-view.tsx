import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getUsageSummary } from "@/lib/usage";
import { formatDuration, formatTokens } from "@/lib/usage-limits";
import { ResetCountdown } from "./reset-countdown";
import { UsageMeter } from "./usage-meter";

// Used share of an allowance as a percentage.
const pct = ({ used, limit }: { used: number; limit: number }) => (limit > 0 ? (used / limit) * 100 : 0);

/**
 * @component UsageView
 * @description Usage page body: the signed-in user's ledger for the current subscription period as limit progress bars, plus the time until it resets. Free users see an upgrade prompt instead.
 * @param userId Signed-in user whose ledger is shown.
 */
export const UsageView = async ({ userId }: { userId: string }) => {
  // Forces a fresh read of the subscription so the reset time is exact.
  const usage = await getUsageSummary(userId, true);

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 p-6 md:p-10">
      <header className="flex flex-col gap-1">
        <h1 className="text-3xl font-semibold tracking-tight">Usage</h1>
        <p className="text-muted-foreground">What you have used in the current billing period.</p>
      </header>

      {usage.paid && usage.window ? (
        <Card>
          <CardHeader>
            <CardTitle>Pro plan</CardTitle>
            <CardDescription>
              Resets in{" "}
              <span className="font-medium text-foreground">
                <ResetCountdown resetAt={usage.window.end.toISOString()} serverNow={usage.now} />
              </span>{" "}
              ({usage.window.end.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })})
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            <UsageMeter
              label="AI tokens"
              description="Input and output tokens your bots use when they reply"
              used={formatTokens(usage.aiTokens.used)}
              limit={formatTokens(usage.aiTokens.limit)}
              percent={pct(usage.aiTokens)}
            />
            <UsageMeter
              label="Sandbox time"
              description="Time your bots spend running commands, using the desktop and waking sandboxes"
              used={formatDuration(usage.sandboxSeconds.used)}
              limit={formatDuration(usage.sandboxSeconds.limit)}
              percent={pct(usage.sandboxSeconds)}
            />
            <UsageMeter
              label="Sandboxes"
              description="One per bot; delete a bot to free a slot (not reset each period)"
              used={String(usage.sandboxes.used)}
              limit={String(usage.sandboxes.limit)}
              percent={pct(usage.sandboxes)}
            />
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>You are on the Free plan</CardTitle>
            <CardDescription>
              Bots and sandboxes are part of the Pro plan, so there is no usage to show yet.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button render={<Link href="/pricing" />}>View plans</Button>
          </CardContent>
        </Card>
      )}
    </main>
  );
};
