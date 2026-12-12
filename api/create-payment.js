// api/create-payment.js
export default async function handler(req, res) {
    // 1. UNIVERSAL CORS HEADERS (Fixes the mobile browser blocking issue)
    res.setHeader('Access-Control-Allow-Credentials', true);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
    res.setHeader(
        'Access-Control-Allow-Headers',
        'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
    );

    // 2. HANDLE PRE-FLIGHT REQUEST
    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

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
            throw new Error(`Invalid product selected: ${item}`);
        }

        // Get Stitch Access Token
        const clientId = process.env.STITCH_CLIENT_ID;
        const clientSecret = process.env.STITCH_CLIENT_SECRET;
        
        if (!clientId || !clientSecret) {
            throw new Error("Stitch API keys are missing in Vercel Environment Variables");
        }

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
            throw new Error(`Stitch Token Error: ${JSON.stringify(tokenData)}`);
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
            throw new Error(`Stitch Payment Link Error: ${JSON.stringify(stitchData)}`);
        }

        return res.status(200).json({ url: stitchData.url });

    } catch (error) {
        console.error('Backend Error:', error.message);
        return res.status(500).json({ 
            error: 'Internal Server Error', 
            details: error.message 
        });
    }
}
