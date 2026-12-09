import { PricingTable } from "@clerk/nextjs";

/**
 * @component PricingView
 * @description Pricing page body: Clerk's pricing table lists the Free and Pro plans and opens its checkout drawer.
 */
export const PricingView = () => {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-8 p-6 md:p-10">
      <header className="flex flex-col gap-2 text-center">
        <h1 className="text-3xl font-semibold tracking-tight">Pricing</h1>
        <p className="text-muted-foreground">
          Free accounts can browse the app. Pro unlocks bots and sandboxes: creating, chatting and connecting.
        </p>
      </header>
      <PricingTable />
    </main>
  );
};
