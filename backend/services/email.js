const nodemailer = require("nodemailer");
const Item = require("../models/Item");
const User = require("../models/User");
const { matchScore } = require("../utils");

async function sendEmail(to, subject, text) {
  if (!to || !/^[^\s,@<>]+@[^\s,@<>]+\.[^\s,@<>]+$/.test(to)) {
    return;
  }

  try {
    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: process.env.MAIL_USER,
        pass: process.env.MAIL_APP_PASSWORD,
      },
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 8000,
    });

    await transporter.sendMail({
      from: `"CampusFind" <${process.env.MAIL_USER}>`,
      to,
      subject,
      text,
    });

    console.log("Email sent successfully");
  } catch (error) {
    console.error("Email failed:", error.code || error.name);
  }
}

function background(task) {
  if (!process.env.MAIL_USER || !process.env.MAIL_APP_PASSWORD) {
    console.warn("Email configuration missing");
    return;
  }

  const work = Promise.resolve()
    .then(task)
    .catch((error) => {
      console.error("Notification failed:", error.name);
    });

  if (process.env.VERCEL === "1") {
    require("@vercel/functions").waitUntil(work);
  }
}

async function sendToUser(id, subject, text) {
  if (!id) return;
  const user = await User.findById(id).select("email");
  if (user) await sendEmail(user.email, subject, text);
}

function reportCreated(item, email) {
  background(async () => {
    await sendEmail(
      email,
      "CampusFind - Report submitted",
      `Your ${item.type} report for "${item.title}" has been successfully submitted.`,
    );
  });

  background(async () => {
    const candidates = await Item.find({
      type: item.type === "lost" ? "found" : "lost",
      status: "open",
      reportedBy: { $ne: item.reportedBy },
    })
      .select("-image")
      .sort({ createdAt: -1 })
      .limit(100);

    const best = candidates
      .map((candidate) => ({
        item: candidate,
        score: matchScore(item, candidate),
      }))
      .filter((match) => match.score >= 55)
      .sort((a, b) => b.score - a.score)[0];

    if (!best) return;

    await Promise.all([
      sendEmail(
        email,
        "CampusFind - Potential match found",
        `A report titled "${best.item.title}" may match your report. Sign in to CampusFind to review it.`,
      ),
      sendToUser(
        best.item.reportedBy,
        "CampusFind - Potential match found",
        `A new report titled "${item.title}" may match your existing report. Sign in to review it.`,
      ),
    ]);
  });
}

function claimCreated(item) {
  background(() =>
    sendToUser(
      item.reportedBy,
      "CampusFind - New claim",
      `Someone has claimed "${item.title}". Sign in to review the claim.`,
    ),
  );
}

function claimResolved(item) {
  background(() =>
    Promise.all([
      sendToUser(
        item.reportedBy,
        "CampusFind - Item returned",
        `The return of "${item.title}" has been confirmed.`,
      ),
      sendToUser(
        item.claimedBy,
        "CampusFind - Item returned",
        `The return of "${item.title}" has been confirmed.`,
      ),
    ]),
  );
}

function claimCancelled(item, actorId) {
  background(() =>
    Promise.all(
      [item.reportedBy, item.claimedBy]
        .filter((id) => id && String(id) !== String(actorId))
        .map((id) =>
          sendToUser(
            id,
            "CampusFind - Claim cancelled",
            `The claim for "${item.title}" has been cancelled.`,
          ),
        ),
    ),
  );
}

module.exports = {
  reportCreated,
  claimCreated,
  claimResolved,
  claimCancelled,
};
