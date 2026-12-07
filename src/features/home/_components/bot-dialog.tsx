"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ShuffleIcon } from "lucide-react";
import { nanoid } from "nanoid";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";

import { createBot } from "@/actions/bot";
import { ChatAvatar } from "@/components/chat-avatar";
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

export interface BotDialogProps {
  /** Element that opens the dialog, e.g. a <Button>. */
  trigger?: React.ReactElement;
  /** Controlled open state; use when opening from elsewhere (e.g. a dropdown item). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/**
 * @component BotDialog
 * @description Dialog with a form to create a new bot (face, name, job, instructions) through the `createBot` server action.
 * @param trigger Element that opens the dialog (omit when controlling it with `open`).
 * @param open Optional controlled open state.
 * @param onOpenChange Called when the controlled dialog wants to open or close.
 */
export const BotDialog = ({
  trigger,
  open: openProp,
  onOpenChange,
}: BotDialogProps) => {
  const router = useRouter();
  const [internalOpen, setInternalOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  // Falls back to internal state when the parent does not control the dialog.
  const open = openProp ?? internalOpen;
  const setOpen = (next: boolean) => {
    setInternalOpen(next);
    onOpenChange?.(next);
  };

  const form = useForm<CreateBotInput>({
    resolver: zodResolver(createBotSchema),
    defaultValues: {
      name: "",
      job: "",
      instructions: "",
      avatar: nanoid(),
    },
  });

  // Opens/closes the dialog and resets the form with a fresh face on close.
  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) {
      form.reset({ name: "", job: "", instructions: "", avatar: nanoid() });
    }
  };

  // Creates the bot via the server action, then closes and refreshes the page data.
  const onSubmit = (values: CreateBotInput) => {
    startTransition(async () => {
      const result = await createBot(values);

      if (!result.ok) {
        toast.add({ title: "Couldn't create bot", description: result.error });
        return;
      }

      toast.add({ title: "Bot created", description: values.name });
      handleOpenChange(false);
      router.refresh();
    });
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {trigger && <DialogTrigger render={trigger} />}
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New bot</DialogTitle>
          <DialogDescription>
            Give it a face, a name, and a job to do.
          </DialogDescription>
        </DialogHeader>

        <form
          id="bot-form"
          onSubmit={form.handleSubmit(onSubmit)}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-wrap gap-2">
            {SUGGESTIONS.map(({ name, job, instructions }) => (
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
          <DialogClose render={<Button type="button" variant="outline" />}>
            Cancel
          </DialogClose>
          <Button type="submit" form="bot-form" disabled={isPending}>
            {isPending && <Spinner data-icon="inline-start" />}
            Create bot
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
