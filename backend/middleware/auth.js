const jwt = require("jsonwebtoken");
const User = require("../models/User");
async function protect(req, res, next) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer "))
    return res.status(401).json({ message: "Please sign in." });
  try {
    const decoded = jwt.verify(header.slice(7), process.env.JWT_SECRET, {
      algorithms: ["HS256"],
    });
    const user = await User.findById(decoded.id).select("-password");
    if (!user)
      return res.status(401).json({ message: "Account no longer exists." });
    req.user = user;
    next();
  } catch {
    res
      .status(401)
      .json({ message: "Session expired or invalid. Please sign in." });
  }
}
function adminOnly(req, res, next) {
  if (req.user?.role === "admin") return next();
  res.status(403).json({ message: "Administrator access required." });
}
module.exports = { protect, adminOnly };
