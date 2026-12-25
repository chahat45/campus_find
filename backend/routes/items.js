const router = require("express").Router();
const Item = require("../models/Item");
const User = require("../models/User");

const {
  reportCreated,
  claimCreated,
  claimResolved,
  claimCancelled,
} = require("../services/email");

const { protect } = require("../middleware/auth");

const {
  safe,
  validId,
  escapeRegex,
  asyncRoute,
  serialize,
  imageType,
  itemFields,
  matchScore,
  categories,
} = require("../utils");

const person = (q) =>
  q
    .populate("reportedBy", "name email phone")
    .populate("claimedBy", "name email phone");

const missing = (res) => res.status(404).json({ message: "Item not found." });

const own = (item, user) =>
  String(item.reportedBy?._id || item.reportedBy) === String(user._id);

const participate = (item, user) =>
  own(item, user) ||
  String(item.claimedBy?._id || item.claimedBy) === String(user._id);

const permitted = (item, user) => own(item, user) || user.role === "admin";

// Prevent notification scheduling errors from breaking API requests.
function notify(action) {
  try {
    action();
  } catch (error) {
    console.error("Notification scheduling failed:", error.code || error.name);
  }
}

// Dashboard statistics
router.get(
  "/stats",
  asyncRoute(async (req, res) => {
    const [lost, found, resolved] = await Promise.all([
      Item.countDocuments({ type: "lost", status: "open" }),
      Item.countDocuments({ type: "found", status: "open" }),
      Item.countDocuments({ status: "resolved" }),
    ]);

    res.json({ lost, found, resolved });
  }),
);

// Browse reports
router.get(
  "/",
  asyncRoute(async (req, res) => {
    const q = { status: "open" };

    const type = safe(req.query.type);
    const category = safe(req.query.category);
    const search = safe(req.query.search, 100);

    if (["lost", "found"].includes(type)) {
      q.type = type;
    }

    if (categories.includes(category)) {
      q.category = category;
    }

    if (search) {
      const r = new RegExp(escapeRegex(search), "i");

      q.$or = [{ title: r }, { description: r }, { location: r }];
    }

    const page = Math.max(1, Math.min(1000, parseInt(req.query.page) || 1));

    const limit = 12;

    const [items, total] = await Promise.all([
      Item.find(q)
        .populate("reportedBy", "name")
        .sort({
          createdAt: req.query.sort === "oldest" ? 1 : -1,
        })
        .skip((page - 1) * limit)
        .limit(limit),

      Item.countDocuments(q),
    ]);

    res.json({
      items: items.map((x) => serialize(x)),
      total,
      page,
      limit,
    });
  }),
);

// My reports
router.get(
  "/my",
  protect,
  asyncRoute(async (req, res) => {
    const items = await person(
      Item.find({
        $or: [{ reportedBy: req.user._id }, { claimedBy: req.user._id }],
      }),
    ).sort({ createdAt: -1 });

    res.json(items.map((x) => serialize(x, req.user)));
  }),
);

// Saved reports
router.get(
  "/saved",
  protect,
  asyncRoute(async (req, res) => {
    const items = await person(
      Item.find({
        _id: { $in: req.user.savedItems || [] },
      }),
    ).sort({ createdAt: -1 });

    res.json(items.map((x) => serialize(x, req.user)));
  }),
);

// Create report and send notifications
router.post(
  "/",
  protect,
  asyncRoute(async (req, res) => {
    let data;

    try {
      data = itemFields(req.body);
    } catch (e) {
      return res.status(400).json({ message: e.message });
    }
    if (data.type !== "lost" && data.rewardAmount > 0) {
      return res.status(400).json({
        message: "Monetary rewards are only allowed for lost-item reports.",
      });
    }
    const item = await Item.create({
      ...data,
      reportedBy: req.user._id,
    });

    // Report confirmation and automatic match notifications
    notify(() => reportCreated(item, req.user.email));

    res.status(201).json(serialize(item, req.user));
  }),
);

// Validate item ID
router.param("id", (req, res, next, id) =>
  validId(id) ? next() : res.status(400).json({ message: "Invalid item ID." }),
);

// Get item image
router.get(
  "/:id/image",
  asyncRoute(async (req, res) => {
    const item = await Item.findById(req.params.id).select("image");

    if (!item || !item.image) {
      return missing(res);
    }

    const img = imageType(item.image);

    if (!img) {
      return missing(res);
    }

    res
      .set({
        "Content-Type": img.mime,
        "Cache-Control": "public, max-age=300",
        "X-Content-Type-Options": "nosniff",
      })
      .send(img.buffer);
  }),
);

// Find matching reports
router.get(
  "/:id/matches",
  protect,
  asyncRoute(async (req, res) => {
    const item = await Item.findById(req.params.id);

    if (!item) {
      return missing(res);
    }

    if (!participate(item, req.user) && req.user.role !== "admin") {
      return res.status(403).json({
        message: "Only participants can view matches.",
      });
    }

    const candidates = await Item.find({
      type: item.type === "lost" ? "found" : "lost",
      status: "open",
      reportedBy: { $ne: req.user._id },
    })
      .populate("reportedBy", "name")
      .sort({ createdAt: -1 })
      .limit(100);

    const matches = candidates
      .map((x) => ({
        item: serialize(x),
        score: matchScore(item, x),
      }))
      .filter((x) => x.score >= 55)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);

    res.json(matches);
  }),
);

// Get individual report
router.get(
  "/:id",
  protect,
  asyncRoute(async (req, res) => {
    const item = await person(Item.findById(req.params.id));

    if (!item) {
      return missing(res);
    }

    if (
      item.status !== "open" &&
      !participate(item, req.user) &&
      req.user.role !== "admin"
    ) {
      return missing(res);
    }

    res.json(serialize(item, req.user));
  }),
);

// Update report
router.put(
  "/:id",
  protect,
  asyncRoute(async (req, res) => {
    const item = await Item.findById(req.params.id);

    if (!item) {
      return missing(res);
    }

    if (!permitted(item, req.user)) {
      return res.status(403).json({
        message: "Not authorized.",
      });
    }

    if (item.status === "resolved") {
      return res.status(409).json({
        message: "Resolved reports cannot be edited.",
      });
    }

    let data;

    try {
      data = itemFields(req.body, true);
    } catch (e) {
      return res.status(400).json({ message: e.message });
    }

    if (item.status === "claimed") {
      delete data.type;

      if (
        data.rewardAmount !== undefined &&
        data.rewardAmount !== (item.rewardAmount ?? 0)
      ) {
        return res.status(409).json({
          message: "Reward cannot be changed after an item is claimed.",
        });
      }

      delete data.rewardAmount;
    }

    const finalType = data.type ?? item.type;
    const finalReward = data.rewardAmount ?? item.rewardAmount ?? 0;

    if (finalType !== "lost" && finalReward > 0) {
      return res.status(400).json({
        message: "Monetary rewards are only allowed for lost-item reports.",
      });
    }

    const updated = await Item.findOneAndUpdate(
      {
        _id: item._id,
        status: item.status,
        updatedAt: item.updatedAt,
      },
      {
        $set: {
          ...data,
          updatedAt: new Date(),
        },
      },
      {
        new: true,
        runValidators: true,
      },
    );

    if (!updated) {
      return res.status(409).json({
        message: "Report changed. Refresh and try again.",
      });
    }

    res.json(serialize(updated, req.user));
  }),
);

// Save or unsave report
router.post(
  "/:id/save",
  protect,
  asyncRoute(async (req, res) => {
    const item = await Item.findById(req.params.id).select("_id");

    if (!item) {
      return missing(res);
    }

    const exists = (req.user.savedItems || []).some(
      (x) => String(x) === req.params.id,
    );

    const user = await User.findByIdAndUpdate(
      req.user._id,
      exists
        ? { $pull: { savedItems: item._id } }
        : { $addToSet: { savedItems: item._id } },
      { new: true },
    );

    res.json({
      saved: !exists,
      savedItems: user.savedItems,
    });
  }),
);

// Claim item and notify the reporter
router.post(
  "/:id/claim",
  protect,
  asyncRoute(async (req, res) => {
    const item = await Item.findById(req.params.id);

    if (!item) {
      return missing(res);
    }

    if (own(item, req.user)) {
      return res.status(400).json({
        message: "You cannot claim your own report.",
      });
    }

    const changed = await Item.findOneAndUpdate(
      {
        _id: item._id,
        status: "open",
      },
      {
        $set: {
          status: "claimed",
          claimedBy: req.user._id,
          reporterConfirmed: false,
          claimerConfirmed: false,
          updatedAt: new Date(),
        },
      },
      { new: true },
    );

    if (!changed) {
      return res.status(409).json({
        message: "This item is no longer open.",
      });
    }

    // Send claim notification
    notify(() => claimCreated(changed));

    res.json(serialize(changed, req.user));
  }),
);

// Confirm successful return
router.post(
  "/:id/confirm",
  protect,
  asyncRoute(async (req, res) => {
    const item = await Item.findById(req.params.id);

    if (!item) {
      return missing(res);
    }

    if (!participate(item, req.user)) {
      return res.status(403).json({
        message: "Not authorized.",
      });
    }

    if (item.status !== "claimed") {
      return res.status(409).json({
        message: "Item is not awaiting confirmation.",
      });
    }

    const key = own(item, req.user) ? "reporterConfirmed" : "claimerConfirmed";

    const updated = await Item.findOneAndUpdate(
      {
        _id: item._id,
        status: "claimed",
      },
      {
        $set: {
          [key]: true,
          updatedAt: new Date(),
        },
      },
      { new: true },
    );

    if (!updated) {
      return res.status(409).json({
        message: "Item status changed; refresh and try again.",
      });
    }

    const done = await Item.findOneAndUpdate(
      {
        _id: item._id,
        status: "claimed",
        reporterConfirmed: true,
        claimerConfirmed: true,
      },
      {
        $set: {
          status: "resolved",
          updatedAt: new Date(),
        },
      },
      { new: true },
    );

    // Notify both users after successful return
    if (done) {
      notify(() => claimResolved(done));
    }

    res.json({
      resolved: !!done,
      item: serialize(done || updated, req.user),
    });
  }),
);

// Cancel claim and notify the other participant
router.post(
  "/:id/cancel-claim",
  protect,
  asyncRoute(async (req, res) => {
    const item = await Item.findById(req.params.id);

    if (!item) {
      return missing(res);
    }

    if (!participate(item, req.user) && req.user.role !== "admin") {
      return res.status(403).json({
        message: "Not authorized.",
      });
    }

    const updated = await Item.findOneAndUpdate(
      {
        _id: item._id,
        status: "claimed",
      },
      {
        $set: {
          status: "open",
          claimedBy: null,
          reporterConfirmed: false,
          claimerConfirmed: false,
          updatedAt: new Date(),
        },
      },
      { new: true },
    );

    if (!updated) {
      return res.status(409).json({
        message: "No active claim.",
      });
    }

    // Notify the other participant
    notify(() => claimCancelled(item, req.user._id));

    res.json(serialize(updated, req.user));
  }),
);

// Delete report
router.delete(
  "/:id",
  protect,
  asyncRoute(async (req, res) => {
    const item = await Item.findById(req.params.id);

    if (!item) {
      return missing(res);
    }

    if (!permitted(item, req.user)) {
      return res.status(403).json({
        message: "Not authorized.",
      });
    }

    await item.deleteOne();

    await User.updateMany(
      { savedItems: item._id },
      { $pull: { savedItems: item._id } },
    );

    res.json({ message: "Report deleted." });
  }),
);

module.exports = router;
