module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', '*');

  try {
    const clientId = process.env.STITCH_CLIENT_ID;
    const clientSecret = process.env.STITCH_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      return res.status(500).json({
        success: false,
        error: 'Missing STITCH_CLIENT_ID or STITCH_CLIENT_SECRET'
      });
    }

    const response = await fetch('https://express.stitch.money/api/v1/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId,
        clientSecret,
        scope: 'client_paymentrequest'
      })
    });

    const data = await response.json();

    if (!response.ok || !data.success || !data.data || !data.data.accessToken) {
      return res.status(500).json({
        success: false,
        stitchStatus: response.status,
        details: data
      });
    }

    return res.status(200).json({
      success: true,
      tokenPreview: data.data.accessToken.substring(0, 25) + '...'
    });

  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
};
