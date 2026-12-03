import "server-only";
import { Photon } from "@photon-ai/api";

export const photonProjectId = process.env.PHOTON_PROJECT_ID!;
export const whatsappResourceId = process.env.PHOTON_WHATSAPP_RESOURCE_ID!;

export const photon = new Photon({
  headers: () => {
    const apiKey = process.env.PHOTON_API_KEY;
    if (!apiKey || !photonProjectId || !whatsappResourceId) {
      throw new Error(
        "Configure PHOTON_API_KEY, PHOTON_PROJECT_ID, and PHOTON_WHATSAPP_RESOURCE_ID.",
      );
    }
    return {
      Authorization: `Bearer ${apiKey}`,
      "Photon-Version": "2026-07-01",
    };
  },
  retry: false,
  timeoutMs: 15000,
});
