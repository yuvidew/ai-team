import { ChatAvatar } from "@/components/chat-avatar";
import { cn } from "@/lib/utils";

// Most bot faces shown at once; any further bots collapse into one "+N" tile.
const MAX_FACES = 3;

type Tile = { left: number; top: number; size: number };

// Tile boxes as percentages of the avatar square, by how many tiles are shown:
// 2 step diagonally, 3 form a triangle, 4 fill a 2x2 grid.
const LAYOUTS: Record<number, Tile[]> = {
  2: [
    { left: 0, top: 0, size: 66 },
    { left: 34, top: 34, size: 66 },
  ],
  3: [
    { left: 24, top: 0, size: 52 },
    { left: 0, top: 48, size: 52 },
    { left: 48, top: 48, size: 52 },
  ],
  4: [
    { left: 0, top: 0, size: 48 },
    { left: 52, top: 0, size: 48 },
    { left: 0, top: 52, size: 48 },
    { left: 52, top: 52, size: 48 },
  ],
};

export interface GroupChatAvatarProps {
  /** Avatar seeds of the chat's bots, in join order. */
  seeds: string[];
  className?: string;
}

/**
 * @component GroupChatAvatar
 * @description Avatar for a chat's bots with the same footprint as a single ChatAvatar (size-9 by default): one bot renders its plain face, 2-3 bots overlap or form a triangle, and 4+ show three faces plus a "+N" tile in a 2x2 grid.
 * @param seeds Avatar seeds of the chat's bots.
 * @param className Overrides the size, e.g. "size-12".
 */
export const GroupChatAvatar = ({ seeds, className }: GroupChatAvatarProps) => {
  if (seeds.length <= 1) return <ChatAvatar seed={seeds[0] ?? ""} className={className} />;

  // With more than 3 bots the 4th tile becomes the overflow counter.
  const overflow = seeds.length > MAX_FACES ? seeds.length - MAX_FACES : 0;
  const faces = seeds.slice(0, MAX_FACES);
  const tiles = LAYOUTS[faces.length + (overflow ? 1 : 0)];

  return (
    <div className={cn("relative size-9 shrink-0", className)} aria-hidden>
      {faces.map((seed, i) => (
        <ChatAvatar
          key={`${seed}-${i}`}
          seed={seed}
          className="absolute ring-2 ring-sidebar"
          // Inline percent box from the layout table; inline size beats ChatAvatar's default size-8.
          style={{
            left: `${tiles[i].left}%`,
            top: `${tiles[i].top}%`,
            width: `${tiles[i].size}%`,
            height: `${tiles[i].size}%`,
          }}
        />
      ))}
      {overflow > 0 && (
        <div
          className="absolute flex items-center justify-center rounded-full bg-muted text-[0.5rem] leading-none font-semibold text-muted-foreground ring-2 ring-sidebar"
          style={{
            left: `${tiles[3].left}%`,
            top: `${tiles[3].top}%`,
            width: `${tiles[3].size}%`,
            height: `${tiles[3].size}%`,
          }}
        >
          +{overflow}
        </div>
      )}
    </div>
  );
};
