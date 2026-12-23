import type { ConversationTemplate } from "@/lib/conversation";
import type { events, vendors } from "@/db/schema";

export const templateMappings: Record<
  string,
  Record<string, { field: string; label: string }>
> = {
  hello: {
    "body:1": { field: "vendor.firstName", label: "First name" },
  },
  vendor_event_invitation_v2: {
    "body:1": { field: "event.name", label: "Event name" },
    "body:2": { field: "event.hours", label: "Event hours" },
    "body:3": { field: "event.dates", label: "Event dates" },
    "body:4": { field: "event.location", label: "Location" },
    "body:5": { field: "booking.fee", label: "Vendor fee" },
    "body:6": { field: "event.spaceDescription", label: "Space description" },
    "body:7": { field: "outreach.vendorDates", label: "Vendor dates" },
    "body:8": { field: "event.vendorInstructions", label: "Note" },
    "body:9": { field: "event.paymentDeadline", label: "Payment deadline" },
  },
};

export function templateValues(
  template: ConversationTemplate,
  fields: Record<string, string>,
) {
  const mapping = templateMappings[template.name];
  return Object.fromEntries(
    template.variables.map((variable) => [
      variable,
      fields[mapping?.[variable]?.field] ?? "",
    ]),
  );
}

export function templateFields(
  vendor: Pick<
    typeof vendors.$inferSelect,
    "firstName" | "lastName" | "shopName" | "email" | "phone"
  > | null,
  event?: typeof events.$inferSelect,
  feeCents?: number | null,
): Record<string, string> {
  const date = new Intl.DateTimeFormat("en-US", {
    timeZone: event?.timezone ?? "America/New_York",
    dateStyle: "long",
  });
  const time = new Intl.DateTimeFormat("en-US", {
    timeZone: event?.timezone ?? "America/New_York",
    timeStyle: "short",
  });
  const fee = feeCents ?? event?.defaultFeeCents;
  return {
    "vendor.firstName": vendor?.firstName ?? "",
    "vendor.lastName": vendor?.lastName ?? "",
    "vendor.shopName": vendor?.shopName ?? "",
    "vendor.email": vendor?.email ?? "",
    "vendor.phone": vendor?.phone ?? "",
    "event.name": event?.name ?? "",
    "event.hours":
      event?.startsAt && event.endsAt
        ? `${time.format(event.startsAt)} to ${time.format(event.endsAt)}`
        : "",
    "event.dates": event?.startsAt
      ? event.endsAt
        ? date.formatRange(event.startsAt, event.endsAt)
        : date.format(event.startsAt)
      : "",
    "event.location": event?.location ?? "",
    "booking.fee": fee == null ? "" : (fee / 100).toFixed(2),
    "event.spaceDescription": event?.spaceDescription ?? "",
    "outreach.vendorDates": "",
    "event.vendorInstructions": event?.vendorInstructions ?? "",
    "event.paymentDeadline": event?.paymentDeadline
      ? new Intl.DateTimeFormat("en-US", {
          timeZone: event.timezone,
          year: "numeric",
          month: "long",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
          timeZoneName: "short",
        }).format(event.paymentDeadline)
      : "",
  };
}
