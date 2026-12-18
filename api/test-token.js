module.exports = async function handler(req, res) {
  function respond(status, obj) {
    try {
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.end(JSON.stringify(obj));
    } catch (e) {
      // ignore
    }
  }

  try {
    const clientId = process.env.test-356cc1e3-9890-4e38-8880-3de79a292b1b;
    const clientSecret = process.env.Tei4SgZ7O/4jWUL7cCruCfsBaxa1Hh1b+zqrEx41eF5qvgfv5Xm46EYEYY0HEJg0;

    if (!clientId || !clientSecret) {
      return respond(200, {
        success: false,
        error: 'Missing environment variables',
        hasClientId: !!clientId,
        hasClientSecret: !!clientSecret,
        stitchEnvKeysFound: Object.keys(process.env).filter(k => k.includes('STITCH'))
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
