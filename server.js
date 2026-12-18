const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

async function getStitchToken() {
    const response = await fetch('https://express.stitch.money/api/v1/token', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            clientId: process.env.test-356cc1e3-9890-4e38-8880-3de79a292b1b,
            clientSecret: process.env.Tei4SgZ7O/4jWUL7cCruCfsBaxa1Hh1b+zqrEx41eF5qvgfv5Xm46EYEYY0HEJg0,
            scope: 'client_paymentrequest'
        })
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
        throw new Error(JSON.stringify(data));
    }

    return data.data.accessToken;
}

// TEMPORARY TEST ROUTE
app.get('/api/test-token', async (req, res) => {
    try {
        const token = await getStitchToken();
        res.json({ success: true, tokenPreview: token.substring(0, 25) + '...' });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

module.exports = app;
