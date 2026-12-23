import "server-only";

import { db } from "@/db/drizzle";
import {
  applications,
  bookings,
  conversations,
  events,
  messages,
  paymentClaims,
  registrationSessions,
  vendors,
} from "@/db/schema";
import { imageTypes, sendConversationText } from "@/lib/messages";
import { photon, photonProjectId } from "@/lib/photon";
import {
  parseMoney,
  registrationFields,
  validateVendorAnswer,
  inferVendorCategories,
} from "@/lib/vendor-answers";
import {
  and,
  desc,
  eq,
  inArray,
  isNull,
  like,
  lt,
  ne,
  or,
  sql,
} from "drizzle-orm";
import { revalidatePath } from "next/cache";

async function deliverReplies(chatId: string, messageId: string) {
  const replies = await db
    .select()
    .from(messages)
    .where(like(messages.requestKey, `reply:${messageId}:%`))
    .orderBy(messages.requestKey);
  for (const reply of replies) {
    const result = await sendConversationText(
      chatId,
      reply.body!,
      reply.requestKey!,
      "Registration",
    );
    if (result.error && result.retryable) throw new Error(result.error);
  }
}

export async function processRegistrationMessage(messageId: string) {
  const [incoming] = await db
    .select()
    .from(messages)
    .where(eq(messages.id, messageId));
  if (!incoming || incoming.direction !== "inbound") return;
  const [conversation] = await db
    .select()
    .from(conversations)
    .where(eq(conversations.id, incoming.conversationId));
  if (incoming.processedAt) {
    await deliverReplies(conversation.externalConversationId, incoming.id);
    return;
  }
  const processingId = crypto.randomUUID();
  const [lease] = await db
    .update(conversations)
    .set({
      processingMessageId: processingId,
      processingUntil: new Date(Date.now() + 120_000),
    })
    .where(
      and(
        eq(conversations.id, conversation.id),
        or(
          isNull(conversations.processingUntil),
          lt(conversations.processingUntil, sql`now()`),
        ),
      ),
    )
    .returning({ id: conversations.id });
  if (!lease)
    throw new Error("This conversation is processing another message.");
  try {
    const [current] = await db
      .select()
      .from(messages)
      .where(eq(messages.id, incoming.id));
    if (current.processedAt) {
      await deliverReplies(conversation.externalConversationId, incoming.id);
      return;
    }
    const [previous] = await db
      .select()
      .from(registrationSessions)
      .where(eq(registrationSessions.conversationId, conversation.id));
    const [vendor] = conversation.vendorId
      ? await db
          .select()
          .from(vendors)
          .where(eq(vendors.id, conversation.vendorId))
      : [];
    const session = {
      conversationId: conversation.id,
      step: previous?.step ?? "idle",
      eventId: previous?.eventId ?? null,
      applicationId: previous?.applicationId ?? null,
      bookingId: previous?.bookingId ?? null,
      answers: { ...previous?.answers },
      choices: previous?.choices ?? [],
      method: previous?.method ?? null,
      amountCents: previous?.amountCents ?? null,
      updatedAt: new Date(),
    };
    const text = incoming.body?.trim() ?? "";
    const whatsappPhone = validateVendorAnswer("phone", conversation.phone);
    if (!whatsappPhone.error && !session.answers.phone)
      session.answers.phone = whatsappPhone.value;
    if (!session.answers.categories && session.answers.goodsDescription)
      session.answers.categories = inferVendorCategories(
        session.answers.goodsDescription,
      ).join(", ");
    const command = text.replace(/^\//, "").toUpperCase();
    const changes: { sql: string; params: unknown[] }[] = [];
    let reply = "";
    let vendorId = vendor?.id ?? null;
    const recap = () =>
      registrationFields
        .map(
          (field, index) =>
            `${index + 1}. ${field.label}: ${session.answers[field.key] || "None"}`,
        )
        .join("\n") +
      `\n\nSend /submit to ${session.eventId ? "apply" : "save your details"}. Use /edit followed by a field number to change it, /new to start over, or /cancel to stop.`;
    const openEvents = await db
      .select()
      .from(events)
      .where(eq(events.status, "open"))
      .orderBy(events.startsAt);

    if (command === "STOP") {
      session.step = "idle";
      changes.push(
        db
          .update(conversations)
          .set({ blockedAt: new Date() })
          .where(eq(conversations.id, conversation.id))
          .toSQL(),
      );
    } else if (conversation.blockedAt && command !== "START") {
      session.step = "idle";
    } else if (command === "CANCEL") {
      session.step = "idle";
      reply = "Canceled. Send /apply to apply for an event.";
    } else if (command === "HELP" || command === "START") {
      if (command === "START")
        changes.push(
          db
            .update(conversations)
            .set({ blockedAt: null })
            .where(eq(conversations.id, conversation.id))
            .toSQL(),
        );
      session.step = "idle";
      reply =
        "SELECT vendor registration\n\n/apply: apply for an event\n/vendor: register or update your details\n/id: your vendor number\n/status: your applications and bookings\n/pay: submit payment proof\n/submit: save the completed form\n/edit 3: edit a recap field\n/new: start the form over\n/help: show commands\n/cancel: leave the current step\n/stop: stop automated replies\n/start: resume automated replies";
    } else if (command === "ID") {
      reply = vendor
        ? `Your vendor ID is ${vendor.vendorCode}.`
        : "Send /vendor to register and receive your vendor ID.";
    } else if (command === "SUBMIT" && session.step === "idle") {
      reply = vendor
        ? `Your vendor ID is ${vendor.vendorCode}. Send /status to check your applications.`
        : "There is no form to submit. Send /vendor to register.";
    } else if (command === "STATUS") {
      const history = vendor
        ? await db
            .select({
              name: events.name,
              status: applications.status,
              booking: bookings.status,
            })
            .from(applications)
            .innerJoin(events, eq(applications.eventId, events.id))
            .leftJoin(bookings, eq(bookings.applicationId, applications.id))
            .where(eq(applications.vendorId, vendor.id))
            .orderBy(desc(events.startsAt))
        : [];
      reply = history.length
        ? history
            .map(
              (row) =>
                `${row.name}: ${row.booking ?? row.status.replaceAll("_", " ")}`,
            )
            .join("\n")
        : "No applications yet. Send /apply to apply for an event.";
    } else if (command === "NEW") {
      if (session.step === "idle") session.eventId = null;
      session.step = "field:firstName";
      session.answers = {
        applyAfter: session.answers.applyAfter ?? "",
        ...(!whatsappPhone.error ? { phone: whatsappPhone.value } : {}),
      };
      reply = registrationFields[0].prompt;
    } else if (command === "VENDOR" || command === "APPLY") {
      session.eventId = null;
      session.answers = vendor
        ? Object.fromEntries(
            registrationFields.map((field) => [
              field.key,
              field.key === "categories"
                ? vendor.categories.join(", ")
                : (vendor[field.key] ?? ""),
            ]),
          )
        : {};
      if (!whatsappPhone.error) session.answers.phone = whatsappPhone.value;
      if (command === "APPLY" && vendor) {
        session.step = "event";
        session.choices = openEvents.map((event) => event.id);
        reply = openEvents.length
          ? `Choose an event by number:\n\n${openEvents.map((event, i) => `${i + 1}. ${event.name}`).join("\n")}\n\nSend /future to update your details for future events.`
          : "No events are accepting applications. Send /vendor to update your details for future events.";
      } else {
        session.step = "field:firstName";
        session.answers.applyAfter = command === "APPLY" ? "yes" : "";
        reply =
          "Register with SELECT. You can send /cancel at any step.\n\n" +
          registrationFields[0].prompt;
      }
    } else if (command === "PAY" && !vendor) {
      reply = "Send /vendor to register before submitting payment proof.";
    } else if (
      (command === "PAY" ||
        (incoming.attachments.length > 0 && session.step === "idle")) &&
      vendor
    ) {
      const held = await db
        .select({ id: bookings.id, name: events.name })
        .from(bookings)
        .innerJoin(applications, eq(bookings.applicationId, applications.id))
        .innerJoin(events, eq(applications.eventId, events.id))
        .where(
          and(
            eq(applications.vendorId, vendor.id),
            ne(events.status, "draft"),
            inArray(bookings.status, ["held", "confirmed"]),
          ),
        );
      session.choices = held.map((row) => row.id);
      if (incoming.attachments.length)
        session.answers.proofMessageId = incoming.id;
      if (held.length === 1) {
        session.bookingId = held[0].id;
        session.step = "payment_method";
        reply = `${held[0].name}\n\nWhich payment method did you use?\n1. Venmo\n2. Cash App\n3. Zelle\n4. PayPal`;
      } else {
        session.step = held.length ? "payment_booking" : "idle";
        reply = held.length
          ? "Choose the booking you paid for:\n" +
            held.map((row, i) => `${i + 1}. ${row.name}`).join("\n")
          : "You don't have a booking to pay for yet.";
      }
    } else if (session.step === "event") {
      if (command === "FUTURE") {
        session.step = "review";
        session.eventId = null;
        reply = recap();
      } else {
        const event = openEvents.find(
          (event) => event.id === session.choices[Number(text) - 1],
        );
        if (!event)
          reply =
            "Choose an event from the list, or send /apply for the current list.";
        else {
          session.eventId = event.id;
          session.step = "review";
          reply = `${event.name}\n${event.startsAt?.toLocaleString("en-US", { timeZone: event.timezone, dateStyle: "medium", timeStyle: "short" })}\n${event.location}\n${event.defaultFeeCents === null ? "Fee to be confirmed" : `$${(event.defaultFeeCents / 100).toFixed(2)} per booking`}${event.spaceDescription ? `\n${event.spaceDescription} per spot` : ""}${event.vendorInstructions ? `\n\n${event.vendorInstructions}` : ""}\n\n${recap()}`;
        }
      }
    } else if (
      session.step.startsWith("field:") ||
      session.step.startsWith("edit:")
    ) {
      const fieldKey = session.step.split(":")[1];
      const index = registrationFields.findIndex(
        (field) => field.key === fieldKey,
      );
      if (index === -1) throw new Error("Unknown registration field.");
      const answer = validateVendorAnswer(fieldKey, text);
      if (answer.error) reply = answer.error;
      else {
        session.answers[fieldKey] = answer.value;
        if (fieldKey === "goodsDescription")
          session.answers.categories = inferVendorCategories(answer.value).join(
            ", ",
          );
        if (
          session.step.startsWith("edit:") ||
          index === registrationFields.length - 1
        ) {
          session.step = "review";
          reply = recap();
        } else {
          const next = registrationFields
            .slice(index + 1)
            .find(
              (field) =>
                !(
                  (field.key === "phone" || field.key === "categories") &&
                  session.answers[field.key]
                ),
            );
          if (next) {
            session.step = `field:${next.key}`;
            reply = next.prompt;
          } else {
            session.step = "review";
            reply = recap();
          }
        }
      }
    } else if (session.step === "review") {
      const editNumber = /^EDIT\s+(\d+)$/.exec(command)?.[1] ?? text;
      if (registrationFields[Number(editNumber) - 1]) {
        const field = registrationFields[Number(editNumber) - 1];
        session.step = `edit:${field.key}`;
        reply = field.prompt;
      } else if (command !== "SUBMIT") reply = recap();
      else {
        const missing = registrationFields.find(
          (field) =>
            validateVendorAnswer(
              field.key,
              session.answers[field.key] ||
                (field.key === "shopName"
                  ? "SKIP"
                  : field.key === "equipmentRequests"
                    ? "NONE"
                    : ""),
            ).error,
        );
        const event = session.eventId
          ? openEvents.find((event) => event.id === session.eventId)
          : null;
        if (missing) {
          session.step = `edit:${missing.key}`;
          reply = missing.prompt;
        } else if (session.eventId && !event) {
          session.step = "idle";
          reply =
            "This event is no longer accepting applications. Send /apply to choose another event.";
        } else {
          const data = {
            firstName: session.answers.firstName,
            lastName: session.answers.lastName,
            shopName: session.answers.shopName || null,
            instagram: session.answers.instagram || null,
            email: session.answers.email || null,
            phone: session.answers.phone || null,
            city: session.answers.city || null,
            region: session.answers.region || null,
            categories: [
              ...new Set(
                session.answers.categories
                  .split(",")
                  .map((value) => value.trim())
                  .filter(Boolean),
              ),
            ],
            goodsDescription: session.answers.goodsDescription || null,
            equipmentRequests: session.answers.equipmentRequests || null,
          };
          vendorId = vendor?.id ?? crypto.randomUUID();
          changes.push(
            vendor
              ? db
                  .update(vendors)
                  .set(data)
                  .where(eq(vendors.id, vendorId))
                  .toSQL()
              : db
                  .insert(vendors)
                  .values({ id: vendorId, ...data })
                  .toSQL(),
          );
          changes.push(
            db
              .update(conversations)
              .set({ vendorId })
              .where(eq(conversations.id, conversation.id))
              .toSQL(),
          );
          if (event) {
            const [existing] = await db
              .select()
              .from(applications)
              .where(
                and(
                  eq(applications.vendorId, vendorId),
                  eq(applications.eventId, event.id),
                ),
              );
            if (
              existing &&
              existing.status !== "draft" &&
              existing.status !== "withdrawn"
            )
              reply = `Your application for ${event.name} is already ${existing.status.replaceAll("_", " ")}. Send /status to check your bookings.`;
            else {
              session.applicationId = existing?.id ?? crypto.randomUUID();
              changes.push(
                db
                  .insert(applications)
                  .values({
                    id: session.applicationId,
                    vendorId,
                    eventId: event.id,
                    status: "submitted",
                    answers: data,
                    submittedAt: new Date(),
                  })
                  .onConflictDoUpdate({
                    target: [applications.vendorId, applications.eventId],
                    set: {
                      status: "submitted",
                      answers: data,
                      submittedAt: new Date(),
                      reviewedAt: null,
                      reviewedBy: null,
                      reviewNote: null,
                    },
                    setWhere: inArray(applications.status, [
                      "draft",
                      "withdrawn",
                    ]),
                  })
                  .toSQL(),
              );
              reply = `Your application for ${event.name} has been submitted. We'll reply here after review.`;
            }
          } else reply = "Your vendor details have been saved.";
          reply = "Your vendor ID is {{vendorCode}}.\n\n" + reply;
          session.step = "idle";
          if (!event && session.answers.applyAfter === "yes") {
            session.step = "event";
            session.choices = openEvents.map((event) => event.id);
            reply += openEvents.length
              ? "\n\nChoose an event by number:\n" +
                openEvents
                  .map((event, i) => `${i + 1}. ${event.name}`)
                  .join("\n")
              : "\n\nNo events are accepting applications right now.";
            if (!openEvents.length) session.step = "idle";
          } else if (!event) reply += "\nSend /apply to choose an event.";
        }
      }
    } else if (session.step === "payment_booking") {
      const selected = session.choices[Number(text) - 1];
      if (!selected) reply = "Choose a booking number from the list.";
      else {
        session.bookingId = selected;
        session.step = "payment_method";
        reply =
          "Which payment method did you use?\n1. Venmo\n2. Cash App\n3. Zelle\n4. PayPal";
      }
    } else if (session.step === "payment_method") {
      const methods = ["venmo", "cash_app", "zelle", "paypal"] as const;
      const selected =
        methods[Number(text) - 1] ??
        methods.find(
          (method) =>
            method.replace("_", "") ===
            text.toLowerCase().replace(/[\s_]/g, ""),
        );
      if (!selected) reply = "Choose Venmo, Cash App, Zelle, or PayPal.";
      else {
        session.method = selected;
        session.step = "payment_amount";
        reply = "How much did you pay in USD? For example, 85.00.";
      }
    } else if (session.step === "payment_amount") {
      const amount = parseMoney(text);
      if (amount === null || amount <= 0)
        reply = "Enter the amount paid, such as 85.00.";
      else {
        session.amountCents = amount;
        session.step = "payment_proof";
        reply = "Send a screenshot of your payment.";
      }
    } else if (text.startsWith("/") && session.step === "idle") {
      reply = "Unknown command. Send /help for commands.";
    }

    if (
      session.step === "payment_proof" &&
      session.bookingId &&
      session.method &&
      session.amountCents
    ) {
      const proofId = incoming.attachments.length
        ? incoming.id
        : session.answers.proofMessageId;
      const [proof] = proofId
        ? await db
            .select()
            .from(messages)
            .where(
              and(
                eq(messages.id, proofId),
                eq(messages.conversationId, conversation.id),
              ),
            )
        : [];
      if (proof?.attachments.length) {
        const attachment = await photon.projects.getAttachment({
          path: {
            id: photonProjectId,
            attachmentId: proof.attachments[0].fileId,
          },
        });
        if (!imageTypes.includes(attachment.contentType)) {
          reply = "Send a JPEG, PNG, WebP, or GIF screenshot.";
          delete session.answers.proofMessageId;
        } else {
          const [owned] = vendorId
            ? await db
                .select({ id: bookings.id })
                .from(bookings)
                .innerJoin(
                  applications,
                  eq(bookings.applicationId, applications.id),
                )
                .innerJoin(events, eq(applications.eventId, events.id))
                .where(
                  and(
                    eq(bookings.id, session.bookingId),
                    eq(applications.vendorId, vendorId),
                    ne(events.status, "draft"),
                    inArray(bookings.status, ["held", "confirmed"]),
                  ),
                )
            : [];
          if (!owned) {
            reply =
              "This booking is no longer available. Send /status to check your bookings.";
          } else {
            changes.push(
              db
                .insert(paymentClaims)
                .values({
                  bookingId: owned.id,
                  messageId: proof.id,
                  method: session.method,
                  claimedAmountCents: session.amountCents,
                })
                .onConflictDoNothing({ target: paymentClaims.messageId })
                .toSQL(),
            );
            reply = "Screenshot received. We'll review your payment.";
          }
          session.step = "idle";
          delete session.answers.proofMessageId;
        }
      }
    }

    changes.push(
      db
        .insert(registrationSessions)
        .values(session)
        .onConflictDoUpdate({
          target: registrationSessions.conversationId,
          set: session,
        })
        .toSQL(),
    );
    changes.push(
      db
        .update(messages)
        .set({ processedAt: new Date() })
        .where(eq(messages.id, incoming.id))
        .toSQL(),
    );
    const characters = Array.from(reply);
    for (let offset = 0; offset < characters.length; offset += 4000) {
      if (
        !characters
          .slice(offset, offset + 4000)
          .join("")
          .trim()
      )
        continue;
      changes.push(
        db
          .insert(messages)
          .values({
            conversationId: conversation.id,
            requestKey: `reply:${incoming.id}:${String(offset / 4000).padStart(4, "0")}`,
            direction: "outbound",
            body:
              reply.includes("Your vendor ID is {{vendorCode}}.") && vendorId
                ? sql`replace(${characters.slice(offset, offset + 4000).join("")}, '{{vendorCode}}', (select "vendorCode" from vendors where id = ${vendorId}::uuid))`
                : characters.slice(offset, offset + 4000).join(""),
            status: "queued",
            sentBy: "Registration",
          })
          .onConflictDoNothing({ target: messages.requestKey })
          .toSQL(),
      );
    }
    await db.$client.transaction((tx) =>
      changes.map((change) => tx.query(change.sql, change.params)),
    );
    revalidatePath("/vendors");
    if (vendorId) {
      revalidatePath(`/vendors/${vendorId}`);
      revalidatePath(`/vendors/${vendorId}/edit`);
    }
    revalidatePath("/events");
    revalidatePath("/applications");
    revalidatePath("/events/[eventId]/applications", "page");
    revalidatePath("/payments");
    revalidatePath("/");
    await deliverReplies(conversation.externalConversationId, incoming.id);
  } finally {
    await db
      .update(conversations)
      .set({ processingMessageId: null, processingUntil: null })
      .where(
        and(
          eq(conversations.id, conversation.id),
          eq(conversations.processingMessageId, processingId),
        ),
      );
  }
}
