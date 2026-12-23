import { getVendors, getVendorEventHistory } from "@/actions/vendors";
import { getVendorAudiences } from "@/actions/audiences";
import { VendorList } from "@/components/vendor-list";
import { H2 } from "@/components/typography";
import { Button } from "@/components/ui/button";
import Link from "next/link";

export const instant = false;

export default async function Vendors() {
  const [vendors, history, audiences] = await Promise.all([
    getVendors(),
    getVendorEventHistory(),
    getVendorAudiences(),
  ]);
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <H2>Vendors</H2>
        <Button nativeButton={false} render={<Link href="/vendors/new" />}>
          Add vendor
        </Button>
      </header>
      <VendorList vendors={vendors} history={history} audiences={audiences} />
    </>
  );
}
