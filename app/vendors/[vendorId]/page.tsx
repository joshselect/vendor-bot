import {
  getVendor,
  getVendorHistory,
  getVendorNotes,
  getVendorConversations,
} from "@/actions/vendors";
import { VendorNotes } from "@/components/vendor-notes";
import { H2, H4, Muted } from "@/components/typography";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { usd } from "@/lib/utils";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRightIcon } from "@phosphor-icons/react/ssr";

export const instant = false;

export default async function VendorProfile({
  params,
}: PageProps<"/vendors/[vendorId]">) {
  const { vendorId } = await params;
  const vendor = await getVendor(vendorId);
  if (!vendor) notFound();
  const [history, notes, chats] = await Promise.all([
    getVendorHistory(vendorId),
    getVendorNotes(vendorId),
    getVendorConversations(vendorId),
  ]);
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <H2>{vendor.shopName || `${vendor.firstName} ${vendor.lastName}`}</H2>
          <Muted>
            {vendor.firstName} {vendor.lastName}
            {` · Vendor ID ${vendor.vendorCode}`}
          </Muted>
        </div>
        <Button
          nativeButton={false}
          render={<Link href={`/vendors/${vendor.id}/edit`} />}
        >
          Edit vendor
        </Button>
      </header>
      {chats.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {chats.map((chat) => (
            <Button
              key={chat.id}
              nativeButton={false}
              variant="outline"
              size="sm"
              render={
                <Link href={`/conversations/${chat.externalConversationId}`} />
              }
            >
              Open conversation{chats.length > 1 && ` · ${chat.phone}`}
              <ArrowRightIcon aria-hidden="true" />
            </Button>
          ))}
        </div>
      )}
      <dl className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <dt className="text-sm text-muted-foreground">Email</dt>
          <dd>
            {vendor.email ? (
              <a
                className="text-primary hover:underline"
                href={`mailto:${vendor.email}`}
              >
                {vendor.email}
              </a>
            ) : (
              "Not set"
            )}
          </dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Phone</dt>
          <dd>{vendor.phone || "Not set"}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Instagram</dt>
          <dd>{vendor.instagram ? `@${vendor.instagram}` : "Not set"}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Location</dt>
          <dd>
            {[vendor.city, vendor.region].filter(Boolean).join(", ") ||
              "Not set"}
          </dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Categories</dt>
          <dd>{vendor.categories.join(", ") || "Not set"}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Events attended</dt>
          <dd>{history.filter((entry) => entry.attendedAt !== null).length}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Total paid</dt>
          <dd>
            {usd.format(
              history.reduce((sum, row) => sum + row.paidCents, 0) / 100,
            )}
          </dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-sm text-muted-foreground">What they sell</dt>
          <dd className="whitespace-pre-wrap">
            {vendor.goodsDescription || "Not set"}
          </dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Equipment requests</dt>
          <dd className="whitespace-pre-wrap">
            {vendor.equipmentRequests || "Not set"}
          </dd>
        </div>
      </dl>
      <section className="min-w-0 space-y-4">
        <H4>Event history</H4>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Event</TableHead>
              <TableHead>Application</TableHead>
              <TableHead>Booking</TableHead>
              <TableHead>Spots</TableHead>
              <TableHead>Booking fee</TableHead>
              <TableHead>Paid</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {history.map((entry) => (
              <TableRow key={entry.eventId}>
                <TableCell className="py-5">
                  <Link
                    className="font-medium hover:underline"
                    href={`/events/${entry.eventId}`}
                  >
                    {entry.name}
                  </Link>
                  <Muted>
                    {entry.startsAt?.toLocaleDateString("en-US", {
                      timeZone: entry.timezone,
                      dateStyle: "medium",
                    }) ?? "Date not set"}
                  </Muted>
                </TableCell>
                <TableCell className="capitalize">
                  {entry.applicationStatus.replaceAll("_", " ")}
                </TableCell>
                <TableCell className="capitalize">
                  {entry.attendedAt
                    ? "Attended"
                    : (entry.bookingStatus ?? "Not booked")}
                </TableCell>
                <TableCell>{entry.spots ?? "Not booked"}</TableCell>
                <TableCell>
                  {entry.feeCents === null
                    ? "Not set"
                    : usd.format(entry.feeCents / 100)}
                </TableCell>
                <TableCell>{usd.format(entry.paidCents / 100)}</TableCell>
              </TableRow>
            ))}
            {history.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="py-12 text-center text-muted-foreground"
                >
                  No event history yet.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </section>
      <VendorNotes vendorId={vendor.id} notes={notes} />
    </>
  );
}
