export type User = {
  _id: string;
  name: string;
  email: string;
  phone?: string;
  role: "user" | "admin";
  savedItems: string[];
  token: string;
};
export type Person = {
  _id: string;
  name: string;
  email?: string;
  phone?: string;
};
export type Item = {
  _id: string;
  title: string;
  description: string;
  type: "lost" | "found";
  category: string;
  location: string;
  date: string;
  image?: string;
  status: "open" | "claimed" | "resolved";
  reward?: string;
  venueOfCollection?: string;
  internalMessage?: string;
  reportedBy: Person | string;
  claimedBy?: Person | string | null;
  reporterConfirmed: boolean;
  claimerConfirmed: boolean;
  createdAt: string;
};
export type ItemPage = {
  items: Item[];
  total: number;
  page: number;
  limit: number;
};
export const categories = [
  "Electronics",
  "Clothing",
  "Accessories",
  "Documents",
  "Keys",
  "Wallet",
  "Bag",
  "Other",
];
export const idOf = (p: Person | string | null | undefined) =>
  typeof p === "string" ? p : p?._id || "";
export const nameOf = (p: Person | string | null | undefined) =>
  p && typeof p !== "string" ? p.name : "Campus member";
export const formatDate = (s: string) =>
  new Date(s).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
