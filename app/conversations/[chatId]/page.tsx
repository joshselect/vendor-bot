import { Conversations } from "@/components/conversations";

export const instant = false;

export default async function Conversation({
  params,
  searchParams,
}: PageProps<"/conversations/[chatId]">) {
  const { chatId } = await params;
  const query = await searchParams;
  return (
    <Conversations
      chatId={chatId}
      paymentMessage={
        typeof query.payment === "string" ? query.payment : undefined
      }
    />
  );
}
