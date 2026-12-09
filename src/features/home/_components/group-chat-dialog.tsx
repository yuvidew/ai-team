"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useAuth } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { Trash2Icon } from "lucide-react";
import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";

import { createGroupChat, deleteGroupChat, updateGroupChat } from "@/actions/chat";
import { ChatAvatar } from "@/components/chat-avatar";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
  DialogTrigger,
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
import { useUpgradeToast } from "@/hooks/use-upgrade-toast";
import { createGroupChatSchema, type CreateGroupChatInput } from "@/db/validators";

// A bot the user can add to a group.
export interface GroupChatBot {
  id: string;
  name: string;
  avatar: string;
}

// An existing group's editable fields; passing one switches the dialog to edit mode.
export interface EditableGroup {
  id: string;
  name: string;
  botIds: string[];
}

export interface GroupChatDialogProps {
  bots: GroupChatBot[];
  /** When set, the dialog edits this group instead of creating a new one. */
  group?: EditableGroup;
  /** Element that opens the dialog, e.g. a <Button>. */
  trigger?: React.ReactElement;
  /** Controlled open state (opened from the sidebar's create menu); omit when using `trigger`. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/**
 * @component GroupChatDialog
 * @description Dialog with a form to name a group chat and pick its bots: creates one through `createGroupChat` (and opens it), or edits/deletes an existing one through `updateGroupChat` / `deleteGroupChat` when `group` is given.
 * @param bots The signed-in user's bots to choose from.
 * @param group Existing group to edit; omit to create.
 * @param trigger Element that opens the dialog (omit when controlling it with `open`).
 * @param open Optional controlled open state.
 * @param onOpenChange Called when the dialog wants to open or close.
 */
export const GroupChatDialog = ({ bots, group, trigger, open: openProp, onOpenChange }: GroupChatDialogProps) => {
  const router = useRouter();
  // Error toast with a link to the pricing page, shown when the free plan blocks an action.
  const showUpgradeToast = useUpgradeToast();
  const { has } = useAuth();
  const [internalOpen, setInternalOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  // Delete confirmation state and its own pending flag (separate from the save transition).
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isDeleting, startDeleteTransition] = useTransition();

  // Falls back to internal state when the parent does not control the dialog.
  const open = openProp ?? internalOpen;
  const setOpen = (next: boolean) => {
    setInternalOpen(next);
    onOpenChange?.(next);
  };

  // Initial form values: the group's current details when editing, else blank.
  const getDefaults = (): CreateGroupChatInput => ({
    name: group?.name ?? "",
    botIds: group?.botIds ?? [],
  });

  const form = useForm<CreateGroupChatInput>({
    resolver: zodResolver(createGroupChatSchema),
    defaultValues: getDefaults(),
  });

  // Opens/closes the dialog and resets the form so the next open starts from the saved values.
  const handleOpenChange = (next: boolean) => {
    // Free plan: creating a group is paid, so keep the form closed and show the upgrade toast.
    if (next && !group && !has?.({ plan: "pro" })) {
      showUpgradeToast();
      return;
    }
    setOpen(next);
    if (!next) form.reset(getDefaults());
  };

  // Creates or updates the group via the server action; creating opens the new chat.
  const onSubmit = (values: CreateGroupChatInput) => {
    startTransition(async () => {
      if (group) {
        const result = await updateGroupChat(group.id, values);
        if (!result.ok) {
          toast.add({ title: "Couldn't update group", description: result.error, type: "error" });
          return;
        }
        toast.add({ title: "Group updated", description: values.name });
        // Closes without resetting, so the form keeps the saved values as the new baseline.
        setOpen(false);
        form.reset(values);
        router.refresh();
        return;
      }

      const result = await createGroupChat(values);
      if (!result.ok) {
        if (result.upgradeRequired) {
          showUpgradeToast();
          return;
        }
        toast.add({ title: "Couldn't create group", description: result.error, type: "error" });
        return;
      }
      handleOpenChange(false);
      router.push(`/chats/${result.id}`);
    });
  };

  // Deletes the group after confirmation, then leaves its (now gone) chat for the home page.
  const onDelete = () => {
    if (!group) return;

    startDeleteTransition(async () => {
      const result = await deleteGroupChat(group.id);
      if (!result.ok) {
        toast.add({ title: "Couldn't delete group", description: result.error, type: "error" });
        return;
      }
      toast.add({ title: "Group deleted", description: group.name });
      setConfirmOpen(false);
      setOpen(false);
      router.push("/");
      router.refresh();
    });
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {trigger && <DialogTrigger render={trigger} />}
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{group ? "Edit group chat" : "New group chat"}</DialogTitle>
          <DialogDescription>
            {group ? "Rename the group, or add and remove bots." : "Name the group and pick which bots are in it."}
          </DialogDescription>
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
          {group && (
            <Button
              type="button"
              variant="destructive"
              className="sm:mr-auto"
              disabled={isPending || isDeleting}
              onClick={() => setConfirmOpen(true)}
            >
              <Trash2Icon data-icon="inline-start" />
              Delete
            </Button>
          )}
          <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
          <Button type="submit" form="group-chat-form" disabled={isPending}>
            {isPending && <Spinner data-icon="inline-start" />}
            {group ? "Save changes" : "Create group"}
          </Button>
        </DialogFooter>
      </DialogContent>

      {group && (
        <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete {group.name}?</AlertDialogTitle>
              <AlertDialogDescription>
                This permanently deletes the group chat and its messages. The bots stay. This can&apos;t be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
              <AlertDialogAction variant="destructive" disabled={isDeleting} onClick={onDelete}>
                {isDeleting && <Spinner data-icon="inline-start" />}
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </Dialog>
  );
};
