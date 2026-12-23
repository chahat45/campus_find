const router = require("express").Router();
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { protect } = require("../middleware/auth");
const { safe, account, asyncRoute } = require("../utils");
const token = (user) =>
  jwt.sign({ id: String(user._id) }, process.env.JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "7d",
  });
router.post(
  "/register",
  asyncRoute(async (req, res) => {
    const name = safe(req.body.name, 80),
      email = safe(req.body.email, 254).toLowerCase(),
      password = req.body.password,
      phone = safe(req.body.phone, 30);
    if (
      !name ||
      !/^\S+@\S+\.\S+$/.test(email) ||
      typeof password !== "string" ||
      password.length < 8 ||
      Buffer.byteLength(password) > 72
    )
      return res
        .status(400)
        .json({
          message: "Valid name, email and password of 8–72 bytes are required.",
        });
    if (await User.exists({ email }))
      return res.status(409).json({ message: "Email already registered." });
    const user = await User.create({ name, email, password, phone });
    res.status(201).json({ ...account(user), token: token(user) });
  }),
);
router.post(
  "/login",
  asyncRoute(async (req, res) => {
    const email = safe(req.body.email, 254).toLowerCase(),
      password = req.body.password;
    if (typeof password !== "string" || Buffer.byteLength(password) > 72)
      return res.status(401).json({ message: "Invalid email or password." });
    const user = await User.findOne({ email });
    if (!user || !(await user.matchPassword(password)))
      return res.status(401).json({ message: "Invalid email or password." });
    res.json({ ...account(user), token: token(user) });
  }),
);
router.get("/me", protect, (req, res) => res.json(account(req.user)));
module.exports = router;
