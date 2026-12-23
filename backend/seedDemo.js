// Optional, clearly labeled demo records. Run only on a database you own.
require("dotenv").config();
const mongoose = require("mongoose"),
  connect = require("./config/db"),
  User = require("./models/User"),
  Item = require("./models/Item"),
  crypto = require("crypto");
(async () => {
  if (process.env.ALLOW_DEMO_SEED !== "yes")
    throw new Error(
      "Set ALLOW_DEMO_SEED=yes to confirm adding fictional demo listings.",
    );
  await connect();
  const email = "campusfind-demo@example.invalid";
  let user = await User.findOne({ email });
  if (!user)
    user = await User.create({
      name: "CampusFind demo",
      email,
      password: crypto.randomBytes(24).toString("hex"),
    });
  const sample = [
    [
      "Orange smartphone",
      "Electronics",
      "lost",
      "Main library",
      "An orange phone with a dark case.",
      "/uploads/1777890625535.png",
    ],
    [
      "Stationery kit",
      "Other",
      "found",
      "Lecture hall",
      "Blue stationery kit left on a desk.",
      "/uploads/1777891416368.png",
    ],
    [
      "Set of keys",
      "Keys",
      "found",
      "Cafeteria",
      "Three keys attached to a blue key holder.",
    ],
    [
      "Brown wallet",
      "Wallet",
      "lost",
      "Parking area",
      "Brown leather wallet with a snap closure.",
      "/uploads/1777890811133.png",
    ],
    [
      "Wireless earbuds",
      "Electronics",
      "found",
      "IT block",
      "White wireless earbuds in a charging case.",
    ],
    [
      "Student ID card",
      "Documents",
      "lost",
      "Admin block",
      "A student identity card; please verify ownership privately.",
    ],
  ];
  for (const [title, category, type, location, description, image] of sample)
    await Item.updateOne(
      { title: "[DEMO] " + title, reportedBy: user._id },
      {
        $setOnInsert: {
          title: "[DEMO] " + title,
          description: "Fictional demo listing. " + description,
          category,
          type,
          location,
          date: new Date(),
          image: image || "",
          reportedBy: user._id,
          status: "open",
        },
      },
      { upsert: true },
    );
  console.log("Six clearly marked fictional demo reports added.");
})()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
