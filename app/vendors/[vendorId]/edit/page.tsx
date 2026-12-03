import { getVendor } from "@/actions/vendors";
import { VendorForm } from "@/components/vendor-form";
import { H2 } from "@/components/typography";
import { notFound } from "next/navigation";

export const instant = false;

export default async function EditVendor({
  params,
}: PageProps<"/vendors/[vendorId]/edit">) {
  const { vendorId } = await params;
  const vendor = await getVendor(vendorId);
  if (!vendor) notFound();
  return (
    <>
      <header>
        <H2>Edit vendor</H2>
      </header>
      <VendorForm key={vendor.id} vendor={vendor} />
    </>
  );
}
