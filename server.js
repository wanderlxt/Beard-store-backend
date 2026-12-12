const express = require('express');
const cors = require('cors');
const path = require('path');
const crypto = require('crypto');

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// 1. Create Payment (Stitch Express API)
app.post('/api/create-payment', async (req, res) => {
    try {
        const { item, name, email, reference } = req.body;
        
        // Price in cents (R250.00 = 25000)
        const productPrices = {
            'Original Beard Oil': 25000, 
            'Grooming Pack (3x)': 65000
        };

        const amountInCents = productPrices[item];
        if (!amountInCents) {
            return res.status(400).json({ error: 'Invalid product selected' });
        }

        const clientId = process.env.STITCH_CLIENT_ID;
        const clientSecret = process.env.STITCH_CLIENT_SECRET;

        // --- STEP 1: GET TOKEN (Express Audience) ---
        const tokenResponse = await fetch('https://secure.stitch.money/connect/token', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded'
            },
            body: new URLSearchParams({
                grant_type: 'client_credentials',
                client_id: clientId,
                client_secret: clientSecret,
                scope: 'client_paymentrequest',
                audience: 'https://express.stitch.money' // THIS IS THE MISSING PIECE
            }).toString()
        });

        const tokenData = await tokenResponse.json();
        
        if (!tokenResponse.ok) {
            return res.status(500).json({ step: 'token', details: tokenData });
        }

        // --- STEP 2: CREATE PAYMENT LINK (Express Endpoint) ---
        const stitchResponse = await fetch('https://express.stitch.money/api/v1/payment-links', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${tokenData.access_token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                amount: amountInCents,
                currency: 'ZAR',
                reference: reference,
                redirectUrl: `https://beard-store-backend.vercel.app/success.html?ref=${reference}`,
                webhookUrl: `https://beard-store-backend.vercel.app/api/webhook`,
                payerName: name,
                payerEmail: email
            })
        });

        const stitchData = await stitchResponse.json();

        if (!stitchResponse.ok) {
            return res.status(500).json({ step: 'payment_link', details: stitchData });
        }

        // Stitch Express returns the payment URL directly
        return res.status(200).json({ url: stitchData.url });

    } catch (error) {
        return res.status(500).json({ error: 'Server Error', details: error.message });
    }
});

// 2. Webhook
app.post('/api/webhook', async (req, res) => {
    try {
        const rawBody = JSON.stringify(req.body);
        const signature = req.headers['x-stitch-signature'];

        const expectedSignature = crypto
            .createHmac('sha256', process.env.STITCH_WEBHOOK_SECRET)
            .update(rawBody)
            .digest('hex');

        if (signature !== expectedSignature) {
            return res.status(401).send('Unauthorized');
        }

        // Handle Payment Complete
        if (req.body.status === 'COMPLETE' || req.body.event === 'payment.completed') {
            const reference = req.body.reference || req.body.data?.reference;
            const amount = req.body.amount || req.body.data?.amount;
            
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
                    html: `<h2>Payment Received</h2><p>Ref: ${reference}</p><p>Amount: R${amount / 100}.00</p>`
                })
            });
        }
        return res.status(200).json({ received: true });
    } catch (error) {
        return res.status(500).json({ error: 'Webhook Error' });
    }
});

module.exports = app;
