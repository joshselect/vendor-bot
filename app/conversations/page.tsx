import { Conversations } from "@/components/conversations";

export const instant = false;

export default async function Inbox({
  searchParams,
}: PageProps<"/conversations">) {
  const query = await searchParams;
  return (
    <Conversations
      cursor={typeof query.cursor === "string" ? query.cursor : undefined}
    />
  );
}
