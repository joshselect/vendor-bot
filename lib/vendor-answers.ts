export const registrationFields = [
  { key: "firstName", label: "First name", prompt: "What is your first name?" },
  { key: "lastName", label: "Last name", prompt: "What is your last name?" },
  {
    key: "shopName",
    label: "Shop name",
    prompt: "What is your shop name? Send /skip if you don't use one.",
  },
  {
    key: "goodsDescription",
    label: "What you sell",
    prompt: "Describe what you sell or the service you provide.",
  },
  {
    key: "instagram",
    label: "Instagram",
    prompt: "What is your Instagram username?",
  },
  { key: "email", label: "Email", prompt: "What is your email address?" },
  { key: "phone", label: "Phone", prompt: "What is your phone number?" },
  { key: "city", label: "City", prompt: "What city are you based in?" },
  {
    key: "region",
    label: "State",
    prompt: "What state are you based in? Use its two-letter abbreviation.",
  },
  {
    key: "categories",
    label: "Categories",
    prompt:
      "Which categories fit your business? Separate multiple categories with commas.",
  },
  {
    key: "equipmentRequests",
    label: "Equipment requests",
    prompt:
      "Do you need help with tables, chairs, or other equipment? Send /skip if you're bringing everything.",
  },
] as const;

export function validateVendorAnswer(key: string, input: string) {
  let value = input.trim();
  if (value.startsWith("/") && !/^\/(skip|none)$/i.test(value))
    return {
      error: "Unknown command. Answer the question or send /help.",
      value,
    };
  if (
    /^\/(skip|none)$/i.test(value) &&
    key !== "shopName" &&
    key !== "equipmentRequests"
  )
    return { error: "This field is required.", value };
  if (
    (key === "shopName" && /^\/?skip$/i.test(value)) ||
    (key === "equipmentRequests" && /^\/?(none|skip)$/i.test(value))
  )
    value = "";
  else if (!value) return { error: "Enter an answer.", value };
  const limit =
    key === "goodsDescription" || key === "equipmentRequests" ? 2000 : 200;
  if (value.length > limit)
    return {
      error: `Use ${limit.toLocaleString("en-US")} characters or fewer.`,
      value,
    };
  if (key === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))
    return { error: "Enter a valid email address.", value };
  if (key === "instagram") {
    value = value.replace(/^@/, "");
    if (!/^[a-zA-Z0-9._]{1,30}$/.test(value))
      return {
        error: "Enter an Instagram username, such as @shopname.",
        value,
      };
  }
  if (key === "phone") {
    const digits = value.replace(/\D/g, "");
    if (value.startsWith("+") && /^[1-9]\d{7,14}$/.test(digits))
      return { error: "", value: `+${digits}` };
    if (!/^(1\d{10}|\d{10})$/.test(digits))
      return { error: "Enter a ten-digit US phone number.", value };
    value = `+${digits.length === 10 ? "1" : ""}${digits}`;
  }
  if (key === "region") {
    value = value.toUpperCase();
    if (
      !/^(AL|AK|AZ|AR|CA|CO|CT|DE|DC|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|AS|GU|MP|PR|VI)$/.test(
        value,
      )
    )
      return { error: "Enter a US state abbreviation, such as MA.", value };
  }
  return { error: "", value };
}

export function inferVendorCategories(description: string) {
  // shortcut: unmatched descriptions use Other; expand rules as new vendor types appear.
  const categories = [];
  if (
    /\b(vintage|clothing|clothes|apparel|streetwear|t[ -]?shirts?|shirts?|denim|jeans?|jackets?|sportswear|workwear|sneakers?|shoes?|hoodies?|dresses?|pants)\b/i.test(
      description,
    )
  )
    categories.push("Clothing/Vintage");
  if (
    /\b(jewelry|jewellery|earrings?|necklaces?|bracelets?|rings?|pendants?|chains?|beads?)\b/i.test(
      description,
    )
  )
    categories.push("Jewelry");
  if (
    /\b(tooth gems?|temporary tattoos?|temp tats?|tattoos?|airbrush(?:ing)?|nails?|nail art|live artist|live art|portraits?|illustrations?|art prints?|paintings?)\b/i.test(
      description,
    )
  )
    categories.push("Creative vendor");
  if (/\b(flowers?|bouquets?|florist)\b/i.test(description))
    categories.push("Flowers");
  return categories.length ? categories : ["Other"];
}

export function parseMoney(value: string) {
  const text = value.trim().replace(/^\$/, "");
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const [dollars, cents = ""] = text.split(".");
  const amount = Number(`${dollars}${cents.padEnd(2, "0")}`);
  return Number.isSafeInteger(amount) && amount <= 2147483647 ? amount : null;
}
