const PRODUCT_PRICES = {
  'Original Beard Oil': 25000,
  'Grooming Pack (3x)': 65000
};

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { item, name, email, phone, reference } = req.body || {};

    const amount = PRODUCT_PRICES[item];
    if (!amount) {
      return res.status(400).json({
        error: 'Invalid product selected',
        received: item
      });
    }

    const clientId = process.env.STITCH_CLIENT_ID;
    const clientSecret = process.env.STITCH_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      return res.status(500).json({
        error: 'Missing Stitch credentials in Vercel environment variables'
      });
    }

    // 1. Get Stitch Express token
    const tokenResp = await fetch('https://express.stitch.money/api/v1/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId,
        clientSecret,
        scope: 'client_paymentrequest'
      })
    });

    const tokenData = await tokenResp.json();

    if (!tokenResp.ok || !tokenData.success || !tokenData.data || !tokenData.data.accessToken) {
      return res.status(500).json({
        step: 'token',
        details: tokenData
      });
    }

    const accessToken = tokenData.data.accessToken;

    // 2. Prepare valid Stitch Express fields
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
      amount,
      merchantReference,
      payerName
    };

    if (email) payload.payerEmailAddress = email;
    if (cleanPhone) payload.payerPhoneNumber = cleanPhone;

    // 3. Create payment link
    const linkResp = await fetch('https://express.stitch.money/api/v1/payment-links', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${accessToken}`
      },
      body: JSON.stringify(payload)
    });

    const linkData = await linkResp.json();

    if (!linkResp.ok || !linkData.success) {
      return res.status(500).json({
        step: 'create_payment_link',
        details: linkData
      });
    }

    const link =
      (linkData.data && linkData.data.payment && linkData.data.payment.link) ||
      (linkData.data && linkData.data.link) ||
      linkData.link;

    if (!link) {
      return res.status(500).json({
        error: 'No payment link returned',
        details: linkData
      });
    }

    return res.status(200).json({ url: link });

  } catch (error) {
    return res.status(500).json({
      error: 'Server error',
      details: error.message
    });
  }
};
