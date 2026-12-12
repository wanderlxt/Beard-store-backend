export default async function handler(req, res) {
    // 1. TELL THE BROWSER IT IS SAFE TO TALK TO VERCEL
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    // 2. ANSWER THE BROWSER'S PRE-FLIGHT CHECK
    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    // 3. HANDLE THE ACTUAL PAYMENT
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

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
                // IMPORTANT: Change this if your frontend isn't hosted on Vercel yet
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
}
