const mongoose = require("mongoose");

const categories = [
  "Electronics",
  "Clothing",
  "Accessories",
  "Documents",
  "Keys",
  "Wallet",
  "Bag",
  "Other",
];

const safe = (val, max = 120) =>
  typeof val === "string" ? val.trim().slice(0, max) : "";

const validId = (val) => typeof val === "string" && /^[a-f0-9]{24}$/i.test(val);

const escapeRegex = (v) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const asyncRoute = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

const account = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  phone: user.phone,
  role: user.role,
  savedItems: user.savedItems || [],
});

// Serialize item and protect private information

function serialize(item, viewer) {
  const data =
    typeof item.toObject === "function" ? item.toObject() : { ...item };

  const id = (x) => String(x?._id || x || "");

  const allowed =
    viewer &&
    (viewer.role === "admin" ||
      id(viewer) === id(data.reportedBy) ||
      id(viewer) === id(data.claimedBy));

  if (!allowed) {
    delete data.internalMessage;
    delete data.venueOfCollection;

    if (
      data.reportedBy &&
      typeof data.reportedBy === "object" &&
      data.reportedBy.name
    ) {
      data.reportedBy = {
        _id: data.reportedBy._id,
        name: data.reportedBy.name,
      };
    }

    if (
      data.claimedBy &&
      typeof data.claimedBy === "object" &&
      data.claimedBy.name
    ) {
      data.claimedBy = {
        _id: data.claimedBy._id,
        name: data.claimedBy.name,
      };
    }
  }

  // Support older reports without rewardAmount

  data.rewardAmount = data.rewardAmount ?? 0;

  if (typeof data.image === "string" && data.image.startsWith("data:")) {
    data.image = "/api/items/" + data._id + "/image";
  }

  return data;
}

// Image validation

function imageType(s) {
  if (typeof s !== "string" || s.length > 1000000) return null;

  const m = s.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);

  if (!m) return null;

  const b = Buffer.from(m[2], "base64");

  const good =
    m[1] === "jpeg"
      ? b[0] === 255 && b[1] === 216 && b[2] === 255
      : m[1] === "png"
        ? b
            .subarray(0, 8)
            .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
        : b.toString("ascii", 0, 4) === "RIFF" &&
          b.toString("ascii", 8, 12) === "WEBP";

  return good && b.length <= 700000
    ? { mime: "image/" + m[1], buffer: b }
    : null;
}

// Validate report form fields

function itemFields(body, partial = false) {
  const out = {};

  const required = {
    title: 100,
    description: 1000,
    location: 120,
  };

  for (const [key, max] of Object.entries(required)) {
    if (!partial || body[key] !== undefined) {
      out[key] = safe(body[key], max);

      if (!out[key]) {
        throw new Error(key + " is required.");
      }
    }
  }

  if (!partial || body.type !== undefined) {
    if (!["lost", "found"].includes(body.type)) {
      throw new Error("Select lost or found.");
    }

    out.type = body.type;
  }

  if (!partial || body.category !== undefined) {
    if (!categories.includes(body.category)) {
      throw new Error("Select a valid category.");
    }

    out.category = body.category;
  }

  if (!partial || body.date !== undefined) {
    const d = new Date(body.date);

    if (
      typeof body.date !== "string" ||
      !Number.isFinite(+d) ||
      +d > Date.now() + 86400000
    ) {
      throw new Error("Enter a valid date (not in the future).");
    }

    out.date = d;
  }

  // Optional text fields

  for (const [key, max] of Object.entries({
    reward: 100,
    internalMessage: 500,
    venueOfCollection: 160,
  })) {
    if (body[key] !== undefined) {
      out[key] = safe(body[key], max);
    }
  }

  // NEW: Monetary reward validation

  if (body.rewardAmount !== undefined) {
    const amount = body.rewardAmount;

    if (
      typeof amount !== "number" ||
      !Number.isInteger(amount) ||
      amount < 0 ||
      amount > 10000
    ) {
      throw new Error("Reward must be a whole number between 0 and 10000.");
    }

    out.rewardAmount = amount;
  } else if (!partial) {
    out.rewardAmount = 0;
  }

  // Image validation

  if (body.image !== undefined) {
    if (body.image !== "" && !imageType(body.image)) {
      throw new Error("Use a JPG, PNG or WEBP image under 700 KB.");
    }

    out.image = body.image;
  }

  return out;
}

// Matching algorithm

const stopWords = new Set([
  "the",
  "and",
  "with",
  "from",
  "this",
  "that",
  "item",
  "lost",
  "found",
  "demo",
  "listing",
  "fictional",
  "was",
  "for",
  "outside",
]);

const words = (s) =>
  new Set(
    (
      String(s || "")
        .toLowerCase()
        .match(/[a-z0-9]{3,}/g) || []
    ).filter((w) => !stopWords.has(w)),
  );

function matchScore(a, b) {
  const first = words(a.title + " " + a.description);
  const other = words(b.title + " " + b.description);

  const overlap = [...first].filter((x) => other.has(x)).length;

  const locA = words(a.location);
  const locB = words(b.location);

  const loc = [...locA].some((x) => locB.has(x));

  const nearby =
    Math.abs(+new Date(a.date) - +new Date(b.date)) <= 7 * 86400000;

  return Math.min(
    100,
    (a.category === b.category ? (a.category === "Other" ? 10 : 35) : 0) +
      Math.min(40, overlap * 10) +
      (loc ? 15 : 0) +
      (nearby ? 10 : 0),
  );
}

module.exports = {
  categories,
  safe,
  validId,
  escapeRegex,
  asyncRoute,
  account,
  serialize,
  imageType,
  itemFields,
  matchScore,
};
