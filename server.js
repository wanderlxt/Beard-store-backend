const express = require('express');
const cors = require('cors');
const path = require('path');
const crypto = require('crypto');

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ---------------------------------------------------------
// HELPER: Get Stitch Express Access Token
// ---------------------------------------------------------
async function getStitchToken() {
    const clientId = process.env.test-356cc1e3-9890-4e38-8880-3de79a292b1b;
    const clientSecret = process.env.Tei4SgZ7O/4jWUL7cCruCfsBaxa1Hh1b+zqrEx41eF5qvgfv5Xm46EYEYY0HEJg0;

    if (!clientId || !clientSecret) {
        throw new Error('Missing STITCH_CLIENT_ID or STITCH_CLIENT_SECRET in Vercel env vars');
    }

    const response = await fetch('https://express.stitch.money/api/v1/token', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            clientId: clientId,
            clientSecret: clientSecret,
            scope: 'client_paymentrequest'
        })
    });

    const data = await response.json();

    if (!response.ok || !data.success || !data.data?.accessToken) {
        throw new Error('Stitch token error: ' + JSON.stringify(data));
    }

    return data.data.accessToken;
}

// ---------------------------------------------------------
// TEST ROUTE: Verify credentials
// ---------------------------------------------------------
app.get('/api/test-token', async (req, res) => {
    try {
        const token = await getStitchToken();
        res.json({
            success: true,
            tokenPreview: token.substring(0, 25) + '...'
        });
    } catch (err) {
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

// ---------------------------------------------------------
// CREATE PAYMENT LINK (Stitch Express)
// ---------------------------------------------------------
app.post('/api/create-payment', async (req, res) => {
    try {
        const { item, name, email, phone, reference } = req.body;

        const productPrices = {
            'Original Beard Oil': 25000,
            'Grooming Pack (3x)': 65000
        };

        const amount = productPrices[item];
        if (!amount) {
            return res.status(400).json({
                error: 'Invalid product selected',
                receivedItem: item
            });
        }

        // Ensure payerName is 3–40 characters
        let payerName = (name || 'Guest Customer').trim();
        if (payerName.length < 3) payerName = payerName + ' Customer';
        payerName = payerName.slice(0, 40);

        // Ensure merchantReference only has letters, numbers, spaces, hyphens (max 50)
        let merchantRef = (reference || ('VG-' + Date.now()))
            .replace(/[^a-zA-Z0-9\s\-]/g, '')
            .trim()
            .slice(0, 50);

        // Ensure phone is E.164 format (no spaces)
        const cleanPhone = phone ? phone.replace(/\s+/g, '') : undefined;

        const token = await getStitchToken();

        const body = {
            amount: amount,
            merchantReference: merchantRef,
            payerName: payerName,
            payerEmailAddress: email || undefined,
            payerPhoneNumber: cleanPhone
        };

        const stitchResponse = await fetch('https://express.stitch.money/api/v1/payment-links', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(body)
        });

        const stitchData = await stitchResponse.json();

        if (!stitchResponse.ok || !stitchData.success) {
            return res.status(500).json({
                error: 'Stitch payment link failed',
                details: stitchData
            });
        }

        const linkUrl = stitchData.data?.payment?.link || stitchData.data?.link;

        if (!linkUrl) {
            return res.status(500).json({
                error: 'No payment link returned',
                details: stitchData
            });
        }

        return res.status(200).json({ url: linkUrl });

    } catch (err) {
        console.error('Create payment error:', err.message);
        return res.status(500).json({
            error: 'Server error',
            details: err.message
        });
    }
});

// ---------------------------------------------------------
// WEBHOOK: payment.paid
// ---------------------------------------------------------
app.post('/api/webhook', async (req, res) => {
    try {
        const payload = req.body;
        console.log('Webhook received:', JSON.stringify(payload));

        // Stitch Express webhook payload for payment.paid
        const data = payload.data || payload;
        const payment = data.payment || data;

        const reference =
            payment.merchantReference ||
            payment.reference ||
            'Unknown';

        const amount =
            payment.amount ||
            payment.paidAmount ||
            0;

        const payerName = payment.payerName || 'Customer';
        const payerEmail = payment.payerEmailAddress || '';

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
                    subject: `💰 Paid Order: ${reference}`,
                    html: `
                        <h2>Payment Received</h2>
                        <p><strong>Reference:</strong> ${reference}</p>
                        <p><strong>Amount:</strong> R${(amount / 100).toFixed(2)}</p>
                        <p><strong>Customer:</strong> ${payerName}</p>
                        <p><strong>Email:</strong> ${payerEmail}</p>
                    `
                })
            });
        }

        return res.status(200).json({ received: true });
    } catch (err) {
        console.error('Webhook error:', err.message);
        return res.status(200).json({ received: true });
    }
});

module.exports = app;
