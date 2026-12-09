"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Controller, useForm } from "react-hook-form";

import { createGroupChat } from "@/actions/chat";
import { ChatAvatar } from "@/components/chat-avatar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldSet,
  FieldLegend,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { createGroupChatSchema, type CreateGroupChatInput } from "@/db/validators";

// A bot the user can add to a group.
export interface GroupChatBot {
  id: string;
  name: string;
  avatar: string;
}

export interface GroupChatDialogProps {
  bots: GroupChatBot[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * @component GroupChatDialog
 * @description Dialog with a form to name a group chat and pick its bots, submitted through `createGroupChat`; opens the new chat on success.
 * @param bots The signed-in user's bots to choose from.
 * @param open Controlled open state (opened from the sidebar's create menu).
 * @param onOpenChange Called when the dialog wants to open or close.
 */
export const GroupChatDialog = ({ bots, open, onOpenChange }: GroupChatDialogProps) => {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const form = useForm<CreateGroupChatInput>({
    resolver: zodResolver(createGroupChatSchema),
    defaultValues: { name: "", botIds: [] },
  });

  // Closes the dialog and clears the form so the next open starts blank.
  const handleOpenChange = (next: boolean) => {
    onOpenChange(next);
    if (!next) form.reset();
  };

  const onSubmit = (values: CreateGroupChatInput) => {
    startTransition(async () => {
      const result = await createGroupChat(values);
      if (!result.ok) {
        toast.add({ title: "Couldn't create group", description: result.error, type: "error" });
        return;
      }
      handleOpenChange(false);
      router.push(`/chats/${result.id}`);
    });
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New group chat</DialogTitle>
          <DialogDescription>Name the group and pick which bots are in it.</DialogDescription>
        </DialogHeader>

        <form id="group-chat-form" onSubmit={form.handleSubmit(onSubmit)}>
          <FieldGroup>
            <Controller
              name="name"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="group-chat-name">Name</FieldLabel>
                  <Input
                    {...field}
                    id="group-chat-name"
                    placeholder="Weekend plans"
                    autoComplete="off"
                    aria-invalid={fieldState.invalid}
                  />
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />

            <Controller
              name="botIds"
              control={form.control}
              render={({ field, fieldState }) => (
                <FieldSet data-invalid={fieldState.invalid}>
                  <FieldLegend variant="label">Bots</FieldLegend>
                  <FieldGroup className="max-h-60 gap-3 overflow-y-auto">
                    {bots.map((bot) => (
                      <Field key={bot.id} orientation="horizontal">
                        <Checkbox
                          id={`group-bot-${bot.id}`}
                          checked={field.value.includes(bot.id)}
                          onCheckedChange={(checked) =>
                            field.onChange(
                              checked
                                ? [...field.value, bot.id]
                                : field.value.filter((id) => id !== bot.id),
                            )
                          }
                        />
                        <FieldLabel htmlFor={`group-bot-${bot.id}`} className="font-normal">
                          <ChatAvatar seed={bot.avatar} />
                          {bot.name}
                        </FieldLabel>
                      </Field>
                    ))}
                  </FieldGroup>
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </FieldSet>
              )}
            />
          </FieldGroup>
        </form>

        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
          <Button type="submit" form="group-chat-form" disabled={isPending}>
            {isPending && <Spinner data-icon="inline-start" />}
            Create group
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
