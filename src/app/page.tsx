import { PlusIcon } from "lucide-react";
import { Suspense } from "react";

import { BotDialog } from "@/components/bot-dialog";
import { ChatAvatar } from "@/components/chat-avatar";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { requireAuth } from "@/lib/auth-utils";

async function AuthGate({ children }: { children: React.ReactNode }) {
  await requireAuth();
  return <>{children}</>;
}

function HomeContent() {
  return (
    <div className="flex min-h-screen flex-1">
      <Empty>
        <EmptyHeader>
          <EmptyMedia>
            <ChatAvatar seed="first-bot" animated className="size-12" />
          </EmptyMedia>
          <EmptyTitle>Meet your first bot</EmptyTitle>
          <EmptyDescription>
            Every bot gets its own personality, memory, and face. Spin one up
            and start the conversation.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <BotDialog
            trigger={
              <Button>
                <PlusIcon data-icon="inline-start" />
                Create a new bot
              </Button>
            }
          />
        </EmptyContent>
      </Empty>
    </div>
  );
}

export default function Home() {
  return (
    <Suspense>
      <AuthGate>
        <HomeContent />
      </AuthGate>
    </Suspense>
  );
}
