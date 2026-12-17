const MAIN = [
  { id: "discord", test: (n: string) => n === "discord" },
  { id: "instagram", test: (n: string) => n === "instagram" },
  { id: "facebook", test: (n: string) => n === "facebook" },
  {
    id: "x",
    test: (n: string) =>
      n === "x" || n === "twitter" || n.includes("twitter") || n.includes("twitter - x"),
  },
  { id: "tiktok", test: (n: string) => n === "tiktok" },
  { id: "reddit", test: (n: string) => n === "reddit" },
  { id: "claude", test: (n: string) => n === "claude" || n.includes("claude") },
  {
    id: "chatgpt",
    test: (n: string) => n.includes("chatgpt") || n.includes("openai"),
  },
  { id: "steam", test: (n: string) => n === "steam" },
  { id: "snapchat", test: (n: string) => n === "snapchat" },
  { id: "shopee", test: (n: string) => n === "shopee" },
  { id: "cursor", test: (n: string) => n === "cursor" },
  { id: "grok", test: (n: string) => n === "grok" },
  { id: "github", test: (n: string) => n === "github" },
  { id: "higgsfield", test: (n: string) => n.includes("higgsfield") },
  { id: "lovable", test: (n: string) => n === "lovable" },
  { id: "openrouter", test: (n: string) => n === "openrouter" },
  { id: "primevideo", test: (n: string) => n.includes("prime video") || n === "primevideo" },
  { id: "runninghub", test: (n: string) => n.includes("runninghub") },
  { id: "tinder", test: (n: string) => n === "tinder" },
  { id: "twilio", test: (n: string) => n === "twilio" },
  { id: "wechat", test: (n: string) => n === "wechat" },
] as const;

export function isMainService(name: string) {
  const n = name.toLowerCase().trim();
  return MAIN.some((item) => item.test(n));
}

export function featuredRank(name: string) {
  const n = name.toLowerCase().trim();
  const index = MAIN.findIndex((item) => item.test(n));
  return index === -1 ? 999 : index;
}
