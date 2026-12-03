export { cn } from "cn";
export const paymentLabels = {
  venmo: "Venmo",
  cash_app: "Cash App",
  zelle: "Zelle",
  paypal: "PayPal",
  cash: "Cash",
  other: "Other",
};
export const paymentOptions = Object.entries(paymentLabels).map(
  ([value, label]) => ({
    value,
    label,
  }),
);
export const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});
