const mongoose = require("mongoose");

const itemSchema = new mongoose.Schema({
  title: { type: String, required: true },
  description: { type: String, required: true },
  type: { type: String, enum: ["lost", "found"], required: true },
  category: { type: String, default: "Other" },
  location: { type: String, required: true },
  date: { type: Date, required: true },
  image: { type: String, default: "" },
  status: {
    type: String,
    enum: ["open", "claimed", "resolved"],
    default: "open",
  },
  reward: { type: String, default: "" },
  rewardAmount: {
    type: Number,
    default: 0,
    min: 0,
    max: 10000,
    validate: Number.isInteger,
  },
  venueOfCollection: { type: String, default: "" },
  internalMessage: { type: String, default: "" },
  reportedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  claimedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    default: null,
  },
  reporterConfirmed: { type: Boolean, default: false },
  claimerConfirmed: { type: Boolean, default: false },
  updatedAt: { type: Date, default: Date.now },
  createdAt: { type: Date, default: Date.now },
});

itemSchema.index({ status: 1, type: 1, createdAt: -1 });
itemSchema.index({ reportedBy: 1 });
itemSchema.index({ claimedBy: 1 });
module.exports = mongoose.model("Item", itemSchema);
