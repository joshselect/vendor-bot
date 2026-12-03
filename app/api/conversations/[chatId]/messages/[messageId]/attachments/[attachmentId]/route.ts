import { getConversation } from "@/actions/conversations";
import { photon, photonProjectId } from "@/lib/photon";
import type { Message } from "@photon-ai/api";
import { ApiError } from "@photon-ai/api";
import { imageTypes } from "@/lib/messages";

export async function GET(
  request: Request,
  {
    params,
  }: {
    params: Promise<{
      chatId: string;
      messageId: string;
      attachmentId: string;
    }>;
  },
) {
  const { chatId, messageId, attachmentId } = await params;
  if (
    !/^pho_msg_[0-9a-hjkmnp-tv-z]{26}$/.test(messageId) ||
    !/^pho_att_[0-9a-hjkmnp-tv-z]{26}$/.test(attachmentId)
  ) {
    return new Response("Not found", { status: 404 });
  }
  const conversation = await getConversation(chatId, undefined, 1);
  if (conversation.deletedMessageIds.includes(messageId))
    return new Response("This message was deleted.", { status: 410 });
  try {
    const message: Message | undefined = await photon.projects.getMessage({
      path: { id: photonProjectId, messageId },
    });
    if (
      !message ||
      message.platform !== "whatsapp_business" ||
      message.space.platform !== "whatsapp_business" ||
      message.space.id !== chatId
    )
      return new Response("Not found", { status: 404 });
    const parts =
      message.content.type === "group"
        ? message.content.parts
        : [message.content];
    if (
      !parts.some(
        (part) =>
          (part.type === "attachment" || part.type === "voice") &&
          part.attachmentId === attachmentId,
      )
    )
      return new Response("Not found", { status: 404 });
    const path = { id: photonProjectId, attachmentId };
    const [metadata, bytes] = await Promise.all([
      photon.projects.getAttachment({ path }),
      photon.projects.downloadAttachment({ path }),
    ]);
    const preview =
      new URL(request.url).searchParams.has("preview") &&
      imageTypes.includes(metadata.contentType);
    return new Response(bytes, {
      headers: {
        "Content-Type": preview
          ? metadata.contentType
          : "application/octet-stream",
        "Content-Disposition": `${preview ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(metadata.filename ?? "attachment")}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof ApiError)
      return new Response("Attachment could not be downloaded. Try again.", {
        status: error.status >= 500 ? 502 : error.status,
      });
    throw error;
  }
}
