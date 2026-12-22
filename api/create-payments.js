const PRODUCT_PRICES = {
  'Oud Beard Oil': 25000,
  'Sandalwood Beard Oil': 25000,
  'Oud Beard Wash': 18000,
  'Sandalwood Beard Wash': 18000,
  'Oud Beard Balm': 20000,
  'Sandalwood Beard Balm': 20000,
  'Lather Brush': 12000
};

module.exports = async function handler(req, res) {
  function respond(status, obj) {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.end(JSON.stringify(obj));
  }

  if (req.method === 'OPTIONS') {
    res.statusCode = 200;
    return res.end();
  }

  if (req.method !== 'POST') {
    return respond(405, { error: 'Method not allowed' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const { item, name, email, phone, reference } = body;

    const amount = PRODUCT_PRICES[item];
    if (!amount) {
      return respond(400, { error: 'Invalid product selected', received: item });
    }

    const clientId = process.env.STITCH_CLIENT_ID;
    const clientSecret = process.env.STITCH_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      return respond(500, { error: 'Missing Stitch environment variables' });
    }

    const tokenResp = await fetch('https://express.stitch.money/api/v1/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId: clientId,
        clientSecret: clientSecret,
        scope: 'client_paymentrequest'
      })
    });

    const tokenData = await tokenResp.json();

    if (!tokenResp.ok || !tokenData.success || !tokenData.data || !tokenData.data.accessToken) {
      return respond(500, { step: 'token', details: tokenData });
    }

    const accessToken = tokenData.data.accessToken;

    let payerName = String(name || 'Guest Customer').trim();
    if (payerName.length < 3) payerName += ' Customer';
    payerName = payerName.slice(0, 40);

    let merchantReference = String(reference || ('VG-' + Date.now()))
      .replace(/[^a-zA-Z0-9\s\-]/g, '')
      .trim()
      .slice(0, 50);

    const cleanPhone = phone
      ? String(phone).replace(/\s+/g, '').replace(/^\+?27/, '+27')
      : undefined;

    const payload = {
      amount: amount,
      merchantReference: merchantReference,
      payerName: payerName
    };

    if (email) payload.payerEmailAddress = email;
    if (cleanPhone) payload.payerPhoneNumber = cleanPhone;

    const linkResp = await fetch('https://express.stitch.money/api/v1/payment-links', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + accessToken
      },
      body: JSON.stringify(payload)
    });

    const linkData = await linkResp.json();

    if (!linkResp.ok || !linkData.success) {
      return respond(500, { step: 'create_payment_link', details: linkData });
    }

    const link =
      (linkData.data && linkData.data.payment && linkData.data.payment.link) ||
      (linkData.data && linkData.data.link) ||
      linkData.link;

    if (!link) {
      return respond(500, { error: 'No payment link returned', details: linkData });
    }

    return respond(200, { url: link });

  } catch (error) {
    return respond(500, {
      error: 'Server error',
      details: error && error.message ? error.message : String(error)
    });
  }
};
