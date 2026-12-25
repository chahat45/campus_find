const BASE = "https://api-m.sandbox.paypal.com";
const TEST_AMOUNT = "1.00";
const TEST_CURRENCY = "USD";

let tokenCache;

// Read private environment variables
function config() {
  const { PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, PAYPAL_MODE, APP_URL } =
    process.env;

  if (!PAYPAL_CLIENT_ID || !PAYPAL_CLIENT_SECRET || PAYPAL_MODE !== "sandbox") {
    throw new Error("PayPal sandbox is not configured.");
  }

  if (process.env.VERCEL && !APP_URL) {
    throw new Error("APP_URL is required on Vercel.");
  }

  const url = new URL(APP_URL || "http://localhost:5173");

  if (
    url.protocol !== "https:" &&
    !(
      url.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(url.hostname)
    )
  ) {
    throw new Error("Invalid application URL.");
  }

  return {
    client: PAYPAL_CLIENT_ID,
    secret: PAYPAL_CLIENT_SECRET,
    origin: url.origin,
  };
}

// Process PayPal API responses
async function jsonResponse(response) {
  const data = await response.json();

  if (!response.ok) {
    console.error(
      "PayPal request failed",
      response.status,
      data.debug_id || "",
    );

    throw new Error("PayPal sandbox request failed.");
  }

  return data;
}

// Obtain OAuth access token
async function accessToken() {
  const { client, secret } = config();

  if (tokenCache?.expires > Date.now()) {
    return tokenCache.value;
  }

  const response = await fetch(BASE + "/v1/oauth2/token", {
    method: "POST",
    headers: {
      Authorization:
        "Basic " + Buffer.from(client + ":" + secret).toString("base64"),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    signal: AbortSignal.timeout(12000),
  });

  const data = await jsonResponse(response);

  if (!data.access_token) {
    throw new Error("PayPal access token unavailable.");
  }

  tokenCache = {
    value: data.access_token,
    expires: Date.now() + Math.max(0, Number(data.expires_in || 0) - 60) * 1000,
  };

  return tokenCache.value;
}

// Common authenticated API request
async function request(path, { method = "GET", body, requestId } = {}) {
  const token = await accessToken();

  const response = await fetch(BASE + path, {
    method,
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
      Prefer: "return=representation",

      ...(requestId ? { "PayPal-Request-Id": requestId } : {}),
    },

    ...(body === undefined ? {} : { body: JSON.stringify(body) }),

    signal: AbortSignal.timeout(15000),
  });

  if (response.status === 401) {
    tokenCache = undefined;
  }

  return jsonResponse(response);
}

// Create a sandbox payment order
function createOrder(itemId) {
  const { origin } = config();

  const itemPath = origin + "/item/" + encodeURIComponent(itemId);

  return request("/v2/checkout/orders", {
    method: "POST",
    requestId: "cf-create-" + itemId,
    body: {
      intent: "CAPTURE",

      purchase_units: [
        {
          reference_id: itemId,
          amount: {
            currency_code: TEST_CURRENCY,
            value: TEST_AMOUNT,
          },
          description: "CampusFind sandbox reward demonstration",
        },
      ],

      payment_source: {
        paypal: {
          experience_context: {
            user_action: "PAY_NOW",
            shipping_preference: "NO_SHIPPING",

            return_url: itemPath + "?paypal=return",
            cancel_url: itemPath + "?paypal=cancel",
          },
        },
      },
    },
  });
}

// Retrieve existing PayPal order
const orderPath = (id) => "/v2/checkout/orders/" + encodeURIComponent(id);

const getOrder = (id) => request(orderPath(id));

// Complete approved payment
function captureOrder(gatewayId, itemId) {
  return request(orderPath(gatewayId) + "/capture", {
    method: "POST",
    body: {},
    requestId: "cf-capture-" + itemId,
  });
}

// Get verified sandbox checkout link
function approvalUrl(order) {
  const link = order.links?.find(
    (x) => x.rel === "payer-action" || x.rel === "approve",
  );

  if (!link?.href) return null;

  const url = new URL(link.href);

  if (
    url.protocol !== "https:" ||
    !["www.sandbox.paypal.com", "sandbox.paypal.com"].includes(url.hostname) ||
    url.username ||
    url.password
  ) {
    return null;
  }

  return url.href;
}

// Verify that the provider order matches our record
function matchesOrder(order, payment) {
  const unit = order.purchase_units?.[0];

  return (
    order.id === payment.gatewayOrderId &&
    order.intent === "CAPTURE" &&
    order.purchase_units?.length === 1 &&
    unit?.reference_id === String(payment.item) &&
    unit?.amount?.currency_code === TEST_CURRENCY &&
    Number(unit?.amount?.value) === Number(TEST_AMOUNT)
  );
}

// Verify completed transaction
function verifiedCapture(order, payment) {
  if (!matchesOrder(order, payment) || order.status !== "COMPLETED") {
    return null;
  }

  const captures = order.purchase_units[0].payments?.captures || [];

  if (captures.length !== 1) return null;

  const capture = captures[0];

  return capture.status === "COMPLETED" &&
    capture.amount?.currency_code === TEST_CURRENCY &&
    Number(capture.amount?.value) === Number(TEST_AMOUNT) &&
    typeof capture.id === "string" &&
    capture.id
    ? capture
    : null;
}

module.exports = {
  createOrder,
  getOrder,
  captureOrder,
  approvalUrl,
  matchesOrder,
  verifiedCapture,
  TEST_AMOUNT,
  TEST_CURRENCY,
};
