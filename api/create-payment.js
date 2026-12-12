// api/create-payment.js
export default async function handler(req, res) {
    // 1. ADD CORS HEADERS (Allows your phone/file:// to talk to Vercel)
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    // 2. HANDLE PRE-FLIGHT REQUEST (Browsers send this first)
    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    // 3. ONLY ALLOW POST
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    try {
        const { item, name, email, phone, address, reference } = req.body;

        // Secure Pricing
        const productPrices = {
            'Original Beard Oil': 25000, 
            'Grooming Pack (3x)': 65000
        };

        const amountInCents = productPrices[item];
        if (!amountInCents) {
            return res.status(400).json({ error: 'Invalid product selected' });
        }

        // Get Stitch Access Token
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
            console.error('Stitch Token Error:', tokenData);
            throw new Error('Failed to get Stitch token');
        }
        const accessToken = tokenData.access_token;

        // Create the Payment Link
        const stitchResponse = await fetch('https://api.stitch.money/v1/payment-links', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                amount: amountInCents,
                currency: 'ZAR',
                reference: reference,
                redirectUrl: `https://beard-store-backend.vercel.app/success.html?ref=${reference}`,
                webhookUrl: `https://beard-store-backend.vercel.app/api/webhook`,
                customer: { name: name, email: email }
            })
        });

        const stitchData = await stitchResponse.json();

        if (!stitchResponse.ok) {
            console.error('Stitch Error:', stitchData);
            throw new Error('Stitch API rejected the payment');
        }

        return res.status(200).json({ url: stitchData.url });

    } catch (error) {
        console.error('Backend Error:', error.message);
        return res.status(500).json({ error: 'Internal Server Error' });
    }
}
