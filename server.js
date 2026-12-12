const express = require('express');
const cors = require('cors');
const path = require('path');
const crypto = require('crypto');

const app = express();

// Middleware
app.use(cors());
app.use(express.json());
// Serve static files from the 'public' folder
app.use(express.static(path.join(__dirname, 'public')));

// --- API ROUTES ---

// 1. Create Payment
app.post('/api/create-payment', async (req, res) => {
    try {
        const { item, name, email, reference } = req.body;
        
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
        
        const authString = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
        
        const tokenResponse = await fetch('https://api.stitch.money/v1/oauth/token', {
            method: 'POST',
            headers: {
                'Authorization': `Basic ${authString}`,
                'Content-Type': 'application/x-www-form-urlencoded'
            },
            body: 'grant_type=client_credentials'
        });

        const tokenData = await tokenResponse.json();
        
        if (!tokenResponse.ok) {
            return res.status(500).json({ details: tokenData });
        }

        const stitchResponse = await fetch('https://api.stitch.money/v1/payment-links', {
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
                webhookUrl: `https://beard-store-backend.vercel.app/api/webhook`
            })
        });

        const stitchData = await stitchResponse.json();

        if (!stitchResponse.ok) {
            return res.status(500).json({ details: stitchData });
        }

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

        if (req.body.status === 'COMPLETE') {
            const { reference, amount } = req.body;
            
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
                    html: `<h2>💰 PAYMENT RECEIVED</h2><p>Ref: ${reference}</p><p>Amount: R${amount / 100}.00</p>`
                })
            });
        }
        return res.status(200).json({ received: true });
    } catch (error) {
        return res.status(500).json({ error: 'Webhook Error' });
    }
});

// Export for Vercel
module.exports = app;
