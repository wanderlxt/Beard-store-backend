// api/create-payment.js
export default async function handler(req, res) {
    // Only allow POST requests
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    try {
        const { item, price, name, email, phone, address, reference } = req.body;

        // 1. SECURE PRICING: Ignore the frontend price, hardcode it here for safety.
        // Price is in cents (R250.00 = 25000)
        const productPrices = {
            'Original Beard Oil': 25000, 
            'Grooming Pack (3x)': 65000
        };

        const amountInCents = productPrices[item];
        if (!amountInCents) {
            return res.status(400).json({ error: 'Invalid product selected' });
        }

        // 2. Get Stitch Access Token (Stitch requires this for API calls)
        // You will add these to Vercel later
        const clientId = process.env.test-356cc1e3-9890-4e38-8880-3de79a292b1b;
        const clientSecret = process.env.r6B0s7BKGc7RF61VO+PvB3m1JkJ9n0oH05TgWKmd9G7c+9QS//CLt+kD7Pla1TN9;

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
        if (!tokenResponse.ok) throw new Error('Failed to get Stitch token');
        const accessToken = tokenData.access_token;

        // 3. Create the Payment Link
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
                // Where Stitch sends the user AFTER paying
                redirectUrl: `https://your-website-url.com/success.html?ref=${reference}`,
                // Where Stitch sends the secure webhook (We will build this next)
                webhookUrl: `https://your-vercel-url.vercel.app/api/webhook`,
                // Optional: Pass customer details if you want them on the Stitch dashboard
                customer: { name: name, email: email }
            })
        });

        const stitchData = await stitchResponse.json();

        if (!stitchResponse.ok) {
            console.error('Stitch Error:', stitchData);
            throw new Error('Stitch API rejected the payment');
        }

        // 4. Return the URL to the frontend
        // The frontend will redirect the user to this URL
        return res.status(200).json({ url: stitchData.url });

    } catch (error) {
        console.error(error);
        return res.status(500).json({ error: 'Internal Server Error' });
    }
    }
