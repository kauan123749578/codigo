export function featuredRank(name: string) {
  const n = name.toLowerCase();
  if (n.includes("instagram")) return 0;
  if (n === "facebook" || (n.includes("facebook") && !n.includes("business"))) return 1;
  if (n.includes("facebook")) return 2;
  if (n.includes("tiktok") && !n.includes("shop")) return 3;
  if (n.includes("tiktok")) return 4;
  if (n.includes("reddit")) return 5;
  if (n.includes("chatgpt") || n.includes("openai")) return 6;
  if (n.includes("claude")) return 7;
  return 100;
}
