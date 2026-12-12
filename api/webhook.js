// api/webhook.js
import crypto from 'crypto';

export default async function handler(req, res) {
    if (req.method !== 'POST') return res.status(405).end();

    try {
        const rawBody = JSON.stringify(req.body);
        const signature = req.headers['x-stitch-signature'];

        // 1. Verify it actually came from Stitch
        const expectedSignature = crypto
            .createHmac('sha256', process.env.STITCH_WEBHOOK_SECRET)
            .update(rawBody)
            .digest('hex');

        if (signature !== expectedSignature) {
            console.error('Invalid webhook signature');
            return res.status(401).send('Unauthorized');
        }

        const payload = req.body;

        // 2. Check if payment is successful
        if (payload.status === 'COMPLETE') {
            const { reference, amount } = payload;

            // 3. Send email to YOU using Resend API
            const emailHtml = `
                <h2>💰 PAYMENT RECEIVED</h2>
                <p><strong>Reference:</strong> ${reference}</p>
                <p><strong>Amount:</strong> R${amount / 100}.00</p>
                <p>Log into your Stitch dashboard to view the customer details, then fulfill the order.</p>
            `;

            await fetch('https://api.resend.com/emails', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    from: 'orders@yourdomain.com', // Must be verified in Resend
                    to: 'YOUR-EMAIL-HERE@gmail.com', // <--- PUT YOUR EMAIL HERE
                    subject: `Paid Order: ${reference}`,
                    html: emailHtml
                })
            });

            console.log(`Order ${reference} paid and email sent.`);
        }

        // Always tell Stitch you received it
        return res.status(200).json({ received: true });

    } catch (error) {
        console.error('Webhook Error:', error);
        return res.status(500).json({ error: 'Webhook failed' });
    }
}
