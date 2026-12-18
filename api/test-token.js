module.exports = async function handler(req, res) {
  function respond(status, obj) {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.end(JSON.stringify(obj));
  }

  try {
    const clientId = process.env.STITCH_CLIENT_ID;
    const clientSecret = process.env.STITCH_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      return respond(200, {
        success: false,
        error: 'Missing environment variables',
        hasClientId: !!clientId,
        hasClientSecret: !!clientSecret
      });
    }

    const response = await fetch('https://express.stitch.money/api/v1/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId: clientId,
        clientSecret: clientSecret,
        scope: 'client_paymentrequest'
      })
    });

    const text = await response.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }

    return respond(200, {
      success: response.ok && data && data.success === true,
      httpStatus: response.status,
      stitchResponse: data,
      hasClientId: true,
      hasClientSecret: true
    });

  } catch (error) {
    return respond(200, {
      success: false,
      caughtError: error && error.message ? error.message : String(error)
    });
  }
};
