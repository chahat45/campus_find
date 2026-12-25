const router = require("express").Router();
const Item = require("../models/Item");
const RewardPayment = require("../models/RewardPayment");

const { protect } = require("../middleware/auth");
const { asyncRoute, validId } = require("../utils");
const paypal = require("../services/paypal");

// Validate report ID
router.param("id", (req, res, next, id) => {
  if (!validId(id)) {
    return res.status(400).json({
      message: "Invalid item ID.",
    });
  }

  next();
});

// Check report ownership
const isOwner = (item, user) => String(item.reportedBy) === String(user._id);

// Validate payment eligibility
function eligible(item) {
  return (
    item.type === "lost" &&
    item.status === "resolved" &&
    item.reporterConfirmed &&
    item.claimerConfirmed &&
    !!item.claimedBy &&
    String(item.reportedBy) !== String(item.claimedBy) &&
    Number.isInteger(item.rewardAmount) &&
    item.rewardAmount > 0 &&
    item.rewardAmount <= 10000
  );
}

// Check whether the reporter can initiate payment
async function ownedItem(req, res) {
  const item = await Item.findById(req.params.id);

  if (!item) {
    res.status(404).json({
      message: "Item not found.",
    });

    return null;
  }

  if (!isOwner(item, req.user)) {
    res.status(403).json({
      message: "Only the reporter can pay the reward.",
    });

    return null;
  }

  if (!eligible(item)) {
    res.status(409).json({
      message: "This item is not eligible for reward payment.",
    });

    return null;
  }

  return item;
}

// Verify payment record against the report
function matchesPayment(payment, item) {
  return (
    payment.provider === "paypal" &&
    payment.testMode === true &&
    String(payment.item) === String(item._id) &&
    String(payment.payer) === String(item.reportedBy) &&
    String(payment.recipient) === String(item.claimedBy) &&
    payment.amount === item.rewardAmount &&
    payment.currency === "INR" &&
    payment.checkoutCurrency === paypal.TEST_CURRENCY &&
    payment.checkoutAmount === Number(paypal.TEST_AMOUNT)
  );
}

// Save verified PayPal transaction
async function recordCapture(payment, order) {
  const capture = paypal.verifiedCapture(order, payment);

  if (!capture) return null;

  return RewardPayment.findOneAndUpdate(
    {
      _id: payment._id,
      provider: "paypal",
      gatewayOrderId: payment.gatewayOrderId,
      testMode: true,
    },
    {
      $set: {
        status: "paid",
        paymentId: capture.id,
      },
    },
    { new: true, runValidators: true },
  );
}

// Handle provider failures
const providerError = (res) =>
  res.status(502).json({
    message: "PayPal sandbox is unavailable. Check credentials or retry.",
  });

// ADMIN: Payment history
router.get(
  "/admin",
  protect,
  asyncRoute(async (req, res) => {
    if (req.user.role !== "admin") {
      return res.status(403).json({
        message: "Admin access required.",
      });
    }

    const payments = await RewardPayment.find()
      .populate("item", "title")
      .populate("payer", "name")
      .populate("recipient", "name")
      .sort({ createdAt: -1 })
      .limit(100);

    res.json(payments);
  }),
);

// CREATE PAYMENT ORDER
router.post(
  "/:id/order",
  protect,
  asyncRoute(async (req, res) => {
    const item = await ownedItem(req, res);

    if (!item) return;

    await RewardPayment.init();

    const itemId = String(item._id);

    let payment;

    try {
      payment = await RewardPayment.findOneAndUpdate(
        { item: item._id },
        {
          $setOnInsert: {
            item: item._id,
            payer: item.reportedBy,
            recipient: item.claimedBy,
            amount: item.rewardAmount,
            currency: "INR",
            provider: "paypal",
            orderId: "paypal_" + itemId,
            gatewayOrderId: "",
            checkoutAmount: Number(paypal.TEST_AMOUNT),
            checkoutCurrency: paypal.TEST_CURRENCY,
            status: "pending",
            testMode: true,
          },
        },
        {
          upsert: true,
          new: true,
          runValidators: true,
        },
      );
    } catch (error) {
      if (error.code !== 11000) throw error;

      payment = await RewardPayment.findOne({
        item: item._id,
      });

      if (!payment) throw error;
    }

    if (!matchesPayment(payment, item)) {
      return res.status(409).json({
        message:
          "This report has an earlier payment record. Use a fresh test report.",
      });
    }

    if (payment.status === "paid") {
      return res.json({ payment });
    }

    let order;

    try {
      order = payment.gatewayOrderId
        ? await paypal.getOrder(payment.gatewayOrderId)
        : await paypal.createOrder(itemId);
    } catch (err) {
      return providerError(res);
    }

    // Store PayPal-generated order ID
    if (!payment.gatewayOrderId) {
      const candidate = {
        gatewayOrderId: order.id,
        item: payment.item,
      };

      if (!order.id || !paypal.matchesOrder(order, candidate)) {
        return res.status(502).json({
          message: "Unexpected PayPal order details.",
        });
      }

      const saved = await RewardPayment.findOneAndUpdate(
        {
          _id: payment._id,
          gatewayOrderId: "",
        },
        {
          $set: {
            gatewayOrderId: order.id,
          },
        },
        { new: true },
      );

      payment = saved || (await RewardPayment.findById(payment._id));
    }

    if (!payment || !paypal.matchesOrder(order, payment)) {
      return res.status(409).json({
        message: "Order verification failed. Retry.",
      });
    }

    // Already completed order
    if (order.status === "COMPLETED") {
      const updated = await recordCapture(payment, order);

      if (updated) {
        return res.json({ payment: updated });
      }

      return res.status(409).json({
        message: "Completed capture not confirmed.",
      });
    }

    // Customer has already approved checkout
    if (order.status === "APPROVED") {
      return res.json({
        payment,
        readyToCapture: true,
      });
    }

    const url = paypal.approvalUrl(order);

    if (!url) {
      return res.status(409).json({
        message:
          "Checkout unavailable. If expired, create a fresh test report.",
      });
    }

    res.json({
      payment,
      approvalUrl: url,
    });
  }),
);

// CAPTURE AND VERIFY PAYMENT
router.post(
  "/:id/capture",
  protect,
  asyncRoute(async (req, res) => {
    const item = await ownedItem(req, res);

    if (!item) return;

    const payment = await RewardPayment.findOne({
      item: item._id,
    });

    if (!payment || !matchesPayment(payment, item)) {
      return res.status(404).json({
        message: "PayPal payment not found.",
      });
    }

    // Prevent duplicate successful transactions
    if (payment.status === "paid") {
      return res.json(payment);
    }

    if (!payment.gatewayOrderId) {
      return res.status(409).json({
        message: "Create the payment order first.",
      });
    }

    let order;

    try {
      order = await paypal.getOrder(payment.gatewayOrderId);
    } catch (err) {
      return providerError(res);
    }

    if (!paypal.matchesOrder(order, payment)) {
      return res.status(409).json({
        message: "Invalid PayPal order details.",
      });
    }

    // Capture only after buyer approval
    if (order.status === "APPROVED") {
      try {
        await paypal.captureOrder(payment.gatewayOrderId, String(item._id));
      } catch (err) {
        console.warn("Capture outcome needs verification.");
      }

      // Independently retrieve final order status
      try {
        order = await paypal.getOrder(payment.gatewayOrderId);
      } catch (err) {
        return providerError(res);
      }
    }

    const updated = await recordCapture(payment, order);

    if (!updated) {
      return res.status(409).json({
        message:
          "Payment not completed. Approve checkout and retry verification.",
      });
    }

    res.json(updated);
  }),
);

// VIEW PAYMENT STATUS
router.get(
  "/:id",
  protect,
  asyncRoute(async (req, res) => {
    const item = await Item.findById(req.params.id);

    if (!item) {
      return res.status(404).json({
        message: "Item not found.",
      });
    }

    const allowed =
      isOwner(item, req.user) ||
      String(item.claimedBy) === String(req.user._id) ||
      req.user.role === "admin";

    if (!allowed) {
      return res.status(403).json({
        message: "Not authorized.",
      });
    }

    const payment = await RewardPayment.findOne({
      item: item._id,
    });

    res.json(payment);
  }),
);

module.exports = router;
