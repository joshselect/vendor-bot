import { VendorForm } from "@/components/vendor-form";
import { H2 } from "@/components/typography";

export default function NewVendor() {
  return (
    <>
      <header>
        <H2>Add vendor</H2>
      </header>
      <VendorForm />
    </>
  );
}
