import React from "react";

/**
 * The logo drawing itself in and out, for a page or section that's loading.
 * `size` is its height; `onDark` for dark backgrounds. Buttons and other
 * small spots keep the Loader2 icon, where the logo would be too small to read.
 */
export const NuraLoader: React.FC<{ size?: number; onDark?: boolean }> = ({ size = 56, onDark = false }) => (
  <img
    src={onDark ? "/nura-loader-on-dark.svg" : "/nura-loader.svg"}
    alt=""
    width={Math.round((size * 340) / 412)}
    height={size}
  />
);
