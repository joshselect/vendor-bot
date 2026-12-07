import { searchAddresses } from "@/actions/addresses";

export async function GET(request: Request) {
  const text = new URL(request.url).searchParams.get("text") ?? "";
  return Response.json(await searchAddresses(text));
}
