import { getEvents } from "@/actions/events";
import { H2, H3, H4, Large, Muted, P } from "@/components/typography";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { usd } from "@/lib/utils";
import Link from "next/link";
import { getOverview } from "@/actions/overview";
import { ArrowRightIcon } from "@phosphor-icons/react/ssr";

export const instant = false;

export default async function Home() {
  const [events, summary] = await Promise.all([getEvents(), getOverview()]);
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <H2>Overview</H2>
        <div className="flex gap-3">
          <Button
            nativeButton={false}
            variant="outline"
            render={<Link href="/vendors" />}
          >
            View vendors
            <ArrowRightIcon aria-hidden="true" />
          </Button>
          <Button nativeButton={false} render={<Link href="/events/new" />}>
            Create event
          </Button>
        </div>
      </header>
      <div className="bg-sidebar-accent p-6 rounded-lg [column-rule:1px_solid_var(--sidebar-ring)] columns-3 gap-x-12">
        <section>
          <H3>{summary.applications}</H3>
          <P>Applications to review</P>
          <Button
            nativeButton={false}
            render={<Link href="/applications" />}
            variant="outline"
            size="sm"
            className="mt-4"
          >
            Review applications
            <ArrowRightIcon aria-hidden="true" />
          </Button>
        </section>
        <section>
          <H3>{summary.payments}</H3>
          <P>Payments to verify</P>
          <Button
            nativeButton={false}
            render={<Link href="/payments" />}
            variant="outline"
            size="sm"
            className="mt-4"
          >
            Review payments
            <ArrowRightIcon aria-hidden="true" />
          </Button>
        </section>
        <section>
          <H3>{summary.conversations}</H3>
          <P>Conversations need a reply</P>
          <Button
            nativeButton={false}
            render={<Link href="/conversations" />}
            variant="outline"
            size="sm"
            className="mt-4"
          >
            Open conversations
            <ArrowRightIcon aria-hidden="true" />
          </Button>
        </section>
      </div>
      <Collapsible defaultOpen className="flex flex-col gap-3 mt-2">
        <div className="flex justify-between">
          <CollapsibleTrigger nativeButton={false} render={<H4 />}>
            Active events
          </CollapsibleTrigger>
          <Button
            nativeButton={false}
            variant="outline"
            size="sm"
            render={<Link href="/events" />}
          >
            View all events
            <ArrowRightIcon aria-hidden="true" />
          </Button>
        </div>
        <CollapsibleContent>
          {events
            .filter((e) => e.status === "open")
            .map((e) => (
              <div
                key={e.id}
                className="border border-sidebar-ring/50 p-6 rounded-lg grid grid-cols-[2fr_2fr_1fr_1fr] grid-rows-1 items-center gap-8"
              >
                <section>
                  <Large>{e.name}</Large>
                  <Muted className="space-x-1">
                    <span>
                      {e.startsAt?.toLocaleDateString("en-US", {
                        timeZone: e.timezone,
                        dateStyle: "long",
                      }) ?? "Date not set"}
                    </span>
                    <span>&bull;</span>
                    <span>{e.location}</span>
                  </Muted>
                  <P className="capitalize text-xs mt-3 text-chart-5">
                    {e.status}
                  </P>
                </section>
                <section>
                  <P>
                    {e.confirmedSpots} confirmed · {e.heldSpots} held
                    {e.openSpots !== null && ` · ${e.openSpots} open`}
                  </P>
                  {e.totalSpots !== null && (
                    <Progress
                      value={e.confirmedSpots + e.heldSpots}
                      max={e.totalSpots}
                      className="relative mt-3 overflow-hidden rounded-full **:data-[slot=progress-track]:h-1.5 **:data-[slot=progress-indicator]:bg-primary/40"
                      aria-label={`${e.confirmedSpots} confirmed and ${e.heldSpots} held out of ${e.totalSpots} spots`}
                    >
                      <div
                        aria-hidden="true"
                        className="absolute inset-y-0 left-0 z-10 bg-primary"
                        style={{
                          width: `${(e.confirmedSpots / e.totalSpots) * 100}%`,
                        }}
                      />
                    </Progress>
                  )}
                </section>
                <section className="space-y-3">
                  <Muted>{e.totalSpots} spots</Muted>
                  <Muted>
                    {e.defaultFeeCents === null
                      ? "Fee not set"
                      : `${usd.format(e.defaultFeeCents / 100)} default fee`}
                  </Muted>
                </section>
                <section className="flex flex-wrap gap-2">
                  <Button
                    nativeButton={false}
                    variant="outline"
                    size="sm"
                    render={<Link href={`/events/${e.id}/edit`} />}
                  >
                    Edit event
                    <ArrowRightIcon aria-hidden="true" />
                  </Button>
                  <Button
                    nativeButton={false}
                    variant="outline"
                    size="sm"
                    render={<Link href={`/events/${e.id}/invite`} />}
                  >
                    Invite vendors
                    <ArrowRightIcon aria-hidden="true" />
                  </Button>
                </section>
              </div>
            ))}
        </CollapsibleContent>
      </Collapsible>
    </>
  );
}
