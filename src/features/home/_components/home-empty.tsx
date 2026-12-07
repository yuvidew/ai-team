import { PlusIcon } from "lucide-react";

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
import { BotDialog } from "./bot-dialog";

/**
 * @component HomeEmpty
 * @description Empty state that invites the user to create their first bot.
 */
export const HomeEmpty = () => (
  <Empty>
    <EmptyHeader>
      <EmptyMedia>
        <ChatAvatar seed="first-bot" animated className="size-12" />
      </EmptyMedia>
      <EmptyTitle>Meet your first bot</EmptyTitle>
      <EmptyDescription>
        Every bot gets its own personality, memory, and face. Spin one up and
        start the conversation.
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
);
