import type React from "react";
import { useState } from "react";

export default function TextShortcutter({ children, linesLimit }: {
  children: React.ReactNode,
  linesLimit: number
}) {
  const [unfolded, setUnfolded] = useState(false);

  const description = (
    <span
      className="overflow-y-hidden text-ellipsis"
      style={{
        display: "-webkit-box",
        WebkitBoxOrient: "vertical",
        WebkitLineClamp: unfolded || linesLimit < 1 ? undefined : linesLimit,
      }}
    >{ children }</span>
  );

  if (linesLimit < 1) return description;

  return (
    <button
      type="button"
      className="block w-full cursor-pointer text-start"
      aria-expanded={ unfolded }
      onClick={() => { setUnfolded(fs => !fs) }}
    >{ description }</button>
  );
}
