require("dotenv").config();
const mongoose = require("mongoose"),
  connectDB = require("./config/db"),
  User = require("./models/User");
(async () => {
  const { ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME } = process.env;
  if (
    !ADMIN_EMAIL ||
    !ADMIN_PASSWORD ||
    ADMIN_PASSWORD.length < 12 ||
    Buffer.byteLength(ADMIN_PASSWORD) > 72
  )
    throw new Error(
      "Set ADMIN_EMAIL and ADMIN_PASSWORD (12–72 bytes) locally.",
    );
  await connectDB();
  const email = ADMIN_EMAIL.toLowerCase().trim();
  if (await User.exists({ email }))
    throw new Error("Email already exists. No changes made.");
  await User.create({
    name: ADMIN_NAME || "Campus Administrator",
    email,
    password: ADMIN_PASSWORD,
    role: "admin",
  });
  console.log("Admin created.");
})()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
