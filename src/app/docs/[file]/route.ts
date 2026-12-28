import { allProductsMarkdown, getDocProducts, productMarkdown } from "@/lib/api-docs";

type Params = { params: Promise<{ file: string }> };

function originOf(req: Request) {
  const url = new URL(req.url);
  const host = req.headers.get("x-forwarded-host") || url.host;
  const proto = req.headers.get("x-forwarded-proto") || url.protocol.replace(":", "");
  return `${proto}://${host}`;
}

/** /docs/api-v1.md, /docs/api-v1-gmail.md, /docs/api-v1-phone.md (ou .txt). */
export async function GET(req: Request, { params }: Params) {
  const { file } = await params;
  const match = /^api-v1(?:-([a-z]+))?\.(md|txt)$/.exec(file);
  if (!match) return new Response("Not found", { status: 404 });

  const origin = originOf(req);
  const [, slug, ext] = match;
  let body: string;
  if (!slug) {
    body = allProductsMarkdown(origin);
  } else {
    const product = getDocProducts(origin).find((p) => p.slug === slug);
    if (!product) return new Response("Not found", { status: 404 });
    body = productMarkdown(product, origin);
  }

  return new Response(body, {
    headers: {
      "Content-Type": `${ext === "md" ? "text/markdown" : "text/plain"}; charset=utf-8`,
      "Cache-Control": "public, max-age=300",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
