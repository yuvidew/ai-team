import { Avatar, Style } from "@dicebear/core";
import gaze from "@dicebear/styles/gaze.json" with { type: "json" };
import Image from "next/image";

import { cn } from "@/lib/utils";

// DiceBear "gaze" style shared by every avatar.
const style = new Style(gaze);

export interface ChatAvatarProps {
  seed: string;
  animated?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * @component ChatAvatar
 * @description Renders a deterministic DiceBear face for a bot from its seed.
 * @param seed Avatar seed (the bot's `avatar` column).
 * @param animated Plays the avatar animation when true.
 */
export const ChatAvatar = ({
  seed,
  animated = false,
  className,
  style: inlineStyle,
}: ChatAvatarProps) => {
  const src = new Avatar(style, {
    seed,
    animation: animated,
  }).toDataUri();

  return (
    <Image
      src={src}
      alt=""
      width={32}
      height={32}
      unoptimized
      style={inlineStyle}
      className={cn("size-8 shrink-0 rounded-full", className)}
    />
  );
};
