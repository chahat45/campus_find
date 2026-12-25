const mongoose = require("mongoose");

const rewardPaymentSchema = new mongoose.Schema(
  {
    item: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Item",
      required: true,
      unique: true,
    },
    payer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 1,
      max: 10000,
      validate: Number.isInteger,
    },
    currency: {
      type: String,
      default: "INR",
    },
    provider: {
      type: String,
      enum: ["mock", "cashfree", "paypal"],
      default: "mock",
    },
    orderId: {
      type: String,
      required: true,
      unique: true,
    },
    gatewayOrderId: {
      type: String,
      default: "",
    },
    paymentId: {
      type: String,
      default: "",
    },
    checkoutAmount: {
      type: Number,
      min: 0,
    },
    checkoutCurrency: {
      type: String,
    },
    status: {
      type: String,
      enum: ["pending", "simulated", "paid", "failed"],
      default: "pending",
    },
    testMode: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true },
);

module.exports = mongoose.model("RewardPayment", rewardPaymentSchema);
