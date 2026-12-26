const base = process.env.NEXT_PUBLIC_BASE_PATH || "";

// Preview and development servers do not bundle a portable Windows runtime.
const release = base || "https://guswn2521.github.io/grape";

export const downloads = {
  guide: base + "/install/",
  windows: release + "/downloads/OneGrape-Windows-x64.zip",
  shortcut: base + "/grape-check.shortcut",
  checksums: release + "/downloads/SHA256SUMS.txt",
};
