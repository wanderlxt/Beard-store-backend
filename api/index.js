const PRODUCT_PRICES = {
    'Original Beard Oil': 25000,
    'Grooming Pack (3x)': 65000
};

function sendJson(res, status, obj) {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.end(JSON.stringify(obj));
}

async function readBody(req) {
    if (req.body !== undefined) {
        if (typeof req.body === 'string') {
            try { return JSON.parse(req.body || '{}'); } catch { return {}; }
        }
        return req.body || {};
    }
    return new Promise((resolve) => {
        let raw = '';
        req.on('data', chunk => { raw += chunk; });
        req.on('end', () => {
            try { resolve(JSON.parse(raw || '{}')); } catch { resolve({}); }
        });
    });
}

async function getStitchToken() {
    const clientId = process.env.test-356cc1e3-9890-4e38-8880-3de79a292b1b;
    const clientSecret = process.env.Tei4SgZ7O/4jWUL7cCruCfsBaxa1Hh1b+zqrEx41eF5qvgfv5Xm46EYEYY0HEJg0;

    if (!clientId || !clientSecret) {
        throw new Error('Missing STITCH_CLIENT_ID or STITCH_CLIENT_SECRET in Vercel env vars');
    }

    const resp = await fetch('https://express.stitch.money/api/v1/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            clientId,
            clientSecret,
            scope: 'client_paymentrequest'
        })
    });

    const data = await resp.json();

    if (!resp.ok || !data.success || !data.data || !data.data.accessToken) {
        throw new Error('Stitch token failed: ' + JSON.stringify(data));
    }

    return data.data.accessToken;
}

module.exports = async function handler(req, res) {
    if (req.method === 'OPTIONS') {
        res.statusCode = 204;
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        return res.end();
    }

    const url = new URL(req.url, 'https://beard-store-backend.vercel.app');
    const pathname = url.pathname;

    // 1. Token test route
    if (req.method === 'GET' && pathname === '/api/test-token') {
        try {
            const token = await getStitchToken();
            return sendJson(res, 200, {
                success: true,
                tokenPreview: token.substring(0, 25) + '...'
            });
        } catch (err) {
            return sendJson(res, 500, { success: false, error: err.message });
        }
    }

    // 2. Create payment link
    if (req.method === 'POST' && pathname === '/api/create-payment') {
        try {
            const body = await readBody(req);
            const { item, name, email, phone, reference } = body;

            const amount = PRODUCT_PRICES[item];
            if (!amount) {
                return sendJson(res, 400, {
                    error: 'Invalid product selected',
                    received: item
                });
            }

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

            const token = await getStitchToken();

            const payload = {
                amount,
                merchantReference,
                payerName
            };

            if (email) payload.payerEmailAddress = email;
            if (cleanPhone) payload.payerPhoneNumber = cleanPhone;

            const stitchResp = await fetch('https://express.stitch.money/api/v1/payment-links', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(payload)
            });

            const stitchData = await stitchResp.json();

            if (!stitchResp.ok || !stitchData.success) {
                return sendJson(res, 500, {
                    step: 'create_payment_link',
                    details: stitchData
                });
            }

            const link =
                (stitchData.data && stitchData.data.payment && stitchData.data.payment.link) ||
                (stitchData.data && stitchData.data.link) ||
                stitchData.link;

            if (!link) {
                return sendJson(res, 500, {
                    error: 'No link returned by Stitch',
                    details: stitchData
                });
            }

            return sendJson(res, 200, { url: link });
        } catch (err) {
            return sendJson(res, 500, {
                error: 'Server error',
                details: err.message
            });
        }
    }

    // 3. Webhook
    if (req.method === 'POST' && pathname === '/api/webhook') {
        try {
            const payload = await readBody(req);
            const data = payload.data || payload;
            const payment = data.payment || data;

            const reference = payment.merchantReference || payment.reference || 'Unknown';
            const amount = payment.amount || 0;
            const payerName = payment.payerName || 'Customer';

            if (process.env.RESEND_API_KEY) {
                await fetch('https://api.resend.com/emails', {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        from: 'onboarding@resend.dev',
                        to: 'vagaricompany@gmail.com',
                        subject: `Paid Order: ${reference}`,
                        html: `
                            <h2>Payment Received</h2>
                            <p><strong>Reference:</strong> ${reference}</p>
                            <p><strong>Amount:</strong> R${(amount / 100).toFixed(2)}</p>
                            <p><strong>Customer:</strong> ${payerName}</p>
                        `
                    })
                });
            }

            return sendJson(res, 200, { received: true });
        } catch (err) {
            return sendJson(res, 200, { received: true, error: err.message });
        }
    }

    return sendJson(res, 404, { error: 'Not found', path: pathname });
};
