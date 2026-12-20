import deskHtml from "../index.html";

export function GET() {
  return new Response(deskHtml, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}
