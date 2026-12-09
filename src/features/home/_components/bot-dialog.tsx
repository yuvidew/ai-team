"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ShuffleIcon, Trash2Icon } from "lucide-react";
import { nanoid } from "nanoid";
import { useAuth } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";

import { createBot, deleteBot, updateBot } from "@/actions/bot";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogClose,
} from "@/components/ui/dialog";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { useLimitToast, useUpgradeToast } from "@/hooks/use-upgrade-toast";
import { createBotSchema, type CreateBotInput } from "@/db/validators";

// Quick-fill presets shown as chips; clicking one fills name, job and instructions.
const SUGGESTIONS = [
  {
    name: "Ada",
    job: "Research assistant",
    instructions:
      "Answer briefly, cite sources, and ask before running anything destructive.",
  },
  {
    name: "Grace",
    job: "Code reviewer",
    instructions:
      "Review changes for bugs, security issues, and readability. Be specific, point to the exact lines, and suggest a fix for each problem.",
  },
  {
    name: "Ernest",
    job: "Writing editor",
    instructions:
      "Tighten prose, fix grammar, and keep the author's voice. Explain significant edits and never change the meaning.",
  },
  {
    name: "Socrates",
    job: "Tutor",
    instructions:
      "Explain concepts step by step in plain language. Ask guiding questions before giving answers and check understanding along the way.",
  },
];

// An existing bot's editable fields; passing one switches the dialog to edit mode.
export interface EditableBot {
  id: string;
  name: string;
  job: string;
  instructions: string | null;
  avatar: string;
}

export interface BotDialogProps {
  /** When set, the dialog edits this bot instead of creating a new one. */
  bot?: EditableBot;
  /** Element that opens the dialog, e.g. a <Button>. */
  trigger?: React.ReactElement;
  /** Controlled open state; use when opening from elsewhere (e.g. a dropdown item). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/**
 * @component BotDialog
 * @description Dialog with a form to create a bot (face, name, job, instructions) through `createBot`, or to edit an existing one through `updateBot` when `bot` is given.
 * @param bot Existing bot to edit; omit to create.
 * @param trigger Element that opens the dialog (omit when controlling it with `open`).
 * @param open Optional controlled open state.
 * @param onOpenChange Called when the controlled dialog wants to open or close.
 */
export const BotDialog = ({
  bot,
  trigger,
  open: openProp,
  onOpenChange,
}: BotDialogProps) => {
  const router = useRouter();
  // Error toast with a link to the pricing page, shown when the free plan blocks an action.
  const showUpgradeToast = useUpgradeToast();
  // Error toast with a link to the usage page, shown when a usage limit blocks creating the bot.
  const showLimitToast = useLimitToast();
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

  // Initial form values: the bot's current details when editing, else blank with a fresh face.
  const getDefaults = (): CreateBotInput => ({
    name: bot?.name ?? "",
    job: bot?.job ?? "",
    instructions: bot?.instructions ?? "",
    avatar: bot?.avatar ?? nanoid(),
  });

  const form = useForm<CreateBotInput>({
    resolver: zodResolver(createBotSchema),
    defaultValues: getDefaults(),
  });

  // Opens/closes the dialog and resets the form with a fresh face on close.
  const handleOpenChange = (next: boolean) => {
    // Free plan: keep the form closed and show the upgrade toast instead.
    if (next && !has?.({ plan: "pro" })) {
      showUpgradeToast();
      return;
    }
    setOpen(next);
    if (!next) {
      form.reset(getDefaults());
    }
  };

  // Creates or updates the bot via the server action, then closes and refreshes the page data.
  const onSubmit = (values: CreateBotInput) => {
    startTransition(async () => {
      const result = bot ? await updateBot(bot.id, values) : await createBot(values);

      if (!result.ok) {
        if (result.upgradeRequired) {
          showUpgradeToast();
          return;
        }
        if ("limitReached" in result && result.limitReached) {
          showLimitToast(result.error);
          return;
        }
        toast.add({
          title: bot ? "Couldn't update bot" : "Couldn't create bot",
          description: result.error,
        });
        return;
      }

      toast.add({ title: bot ? "Bot updated" : "Bot created", description: values.name });
      if (bot) {
        // Closes without resetting, so the form keeps the saved values as the new baseline.
        setOpen(false);
        form.reset(values);
      } else {
        handleOpenChange(false);
      }
      router.refresh();
    });
  };

  // Deletes the bot after confirmation, then leaves its (now gone) chat for the home page.
  const onDelete = () => {
    if (!bot) return;

    startDeleteTransition(async () => {
      const result = await deleteBot(bot.id);

      if (!result.ok) {
        toast.add({ title: "Couldn't delete bot", description: result.error });
        return;
      }

      toast.add({ title: "Bot deleted", description: bot.name });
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
          <DialogTitle>{bot ? "Edit bot" : "New bot"}</DialogTitle>
          <DialogDescription>
            {bot
              ? "Change its face, name, job, or instructions."
              : "Give it a face, a name, and a job to do."}
          </DialogDescription>
        </DialogHeader>

        <form
          id="bot-form"
          onSubmit={form.handleSubmit(onSubmit)}
          className="flex flex-col gap-4"
        >
          {/* Presets only make sense when creating. */}
          <div className="flex flex-wrap gap-2">
            {!bot && SUGGESTIONS.map(({ name, job, instructions }) => (
              <Button
                key={job}
                type="button"
                variant="outline"
                size="sm"
                className="rounded-full"
                onClick={() => {
                  const options = {
                    shouldDirty: true,
                    shouldValidate: form.formState.isSubmitted,
                  };
                  form.setValue("name", name, options);
                  form.setValue("job", job, options);
                  form.setValue("instructions", instructions, options);
                }}
              >
                {job}
              </Button>
            ))}
          </div>

          <FieldGroup>
            <Controller
              name="avatar"
              control={form.control}
              render={({ field }) => (
                <Field orientation="horizontal">
                  <ChatAvatar
                    seed={field.value ?? ""}
                    className="size-10 rounded-lg"
                  />
                  <FieldContent>
                    <FieldTitle>Face</FieldTitle>
                    <FieldDescription>
                      Shuffle until you find one you like.
                    </FieldDescription>
                  </FieldContent>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => field.onChange(nanoid())}
                  >
                    <ShuffleIcon data-icon="inline-start" />
                    Shuffle
                  </Button>
                </Field>
              )}
            />

            <Controller
              name="name"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="bot-name">Name</FieldLabel>
                  <Input
                    {...field}
                    id="bot-name"
                    placeholder="Ada"
                    autoComplete="off"
                    aria-invalid={fieldState.invalid}
                  />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />

            <Controller
              name="job"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="bot-job">Job</FieldLabel>
                  <Input
                    {...field}
                    id="bot-job"
                    placeholder="Research assistant"
                    autoComplete="off"
                    aria-invalid={fieldState.invalid}
                  />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />

            <Controller
              name="instructions"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="bot-instructions">
                    How it should work
                  </FieldLabel>
                  <Textarea
                    {...field}
                    value={field.value ?? ""}
                    id="bot-instructions"
                    rows={4}
                    placeholder="Answer briefly, cite sources, and ask before running anything destructive."
                    aria-invalid={fieldState.invalid}
                  />
                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
          </FieldGroup>
        </form>

        <DialogFooter>
          {bot && (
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
          <DialogClose render={<Button type="button" variant="outline" />}>
            Cancel
          </DialogClose>
          <Button type="submit" form="bot-form" disabled={isPending}>
            {isPending && <Spinner data-icon="inline-start" />}
            {bot ? "Save changes" : "Create bot"}
          </Button>
        </DialogFooter>
      </DialogContent>

      {bot && (
        <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete {bot.name}?</AlertDialogTitle>
              <AlertDialogDescription>
                This permanently deletes the bot and its direct chat. This
                can&apos;t be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                disabled={isDeleting}
                onClick={onDelete}
              >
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
