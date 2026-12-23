import { getFollowUpQueue } from "@/actions/follow-ups";
import { FollowUpQueue } from "@/components/follow-up-queue";
import { H2 } from "@/components/typography";

export const instant = false;

export default async function FollowUps() {
  const queue = await getFollowUpQueue();
  return (
    <>
      <header>
        <H2>Follow-ups</H2>
      </header>
      <FollowUpQueue queue={queue} />
    </>
  );
}
