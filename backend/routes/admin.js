const router = require("express").Router();
const User = require("../models/User"),
  Item = require("../models/Item");
const { protect, adminOnly } = require("../middleware/auth");
const { asyncRoute, validId, serialize } = require("../utils");
router.use(protect, adminOnly);
router.get(
  "/stats",
  asyncRoute(async (req, res) => {
    const [
      totalUsers,
      totalItems,
      openItems,
      claimedItems,
      resolvedItems,
      lostItems,
      foundItems,
    ] = await Promise.all([
      User.countDocuments({ role: "user" }),
      Item.countDocuments(),
      Item.countDocuments({ status: "open" }),
      Item.countDocuments({ status: "claimed" }),
      Item.countDocuments({ status: "resolved" }),
      Item.countDocuments({ type: "lost" }),
      Item.countDocuments({ type: "found" }),
    ]);
    res.json({
      totalUsers,
      totalItems,
      openItems,
      claimedItems,
      resolvedItems,
      lostItems,
      foundItems,
    });
  }),
);
router.get(
  "/users",
  asyncRoute(async (req, res) =>
    res.json(
      await User.find()
        .select("-password -savedItems")
        .sort({ createdAt: -1 })
        .limit(200),
    ),
  ),
);
router.get(
  "/items",
  asyncRoute(async (req, res) =>
    res.json(
      (
        await Item.find()
          .populate("reportedBy", "name email")
          .populate("claimedBy", "name email")
          .sort({ createdAt: -1 })
          .limit(200)
      ).map((x) => serialize(x, req.user)),
    ),
  ),
);
router.delete(
  "/items/:id",
  asyncRoute(async (req, res) => {
    if (!validId(req.params.id))
      return res.status(400).json({ message: "Invalid ID." });
    const item = await Item.findByIdAndDelete(req.params.id);
    if (!item) return res.status(404).json({ message: "Item not found." });
    await User.updateMany(
      { savedItems: item._id },
      { $pull: { savedItems: item._id } },
    );
    res.json({ message: "Report deleted." });
  }),
);
router.delete(
  "/users/:id",
  asyncRoute(async (req, res) => {
    if (!validId(req.params.id))
      return res.status(400).json({ message: "Invalid ID." });
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: "User not found." });
    if (user.role === "admin")
      return res.status(400).json({ message: "An admin cannot be deleted." });
    const deleted = await Item.find({ reportedBy: user._id }).select("_id");
    await Item.deleteMany({ reportedBy: user._id });
    await Item.updateMany(
      { claimedBy: user._id, status: "claimed" },
      {
        $set: {
          status: "open",
          claimedBy: null,
          reporterConfirmed: false,
          claimerConfirmed: false,
        },
      },
    );
    await User.updateMany(
      { savedItems: { $in: deleted.map((x) => x._id) } },
      { $pull: { savedItems: { $in: deleted.map((x) => x._id) } } },
    );
    await user.deleteOne();
    res.json({ message: "User and reports deleted." });
  }),
);
module.exports = router;
