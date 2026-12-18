module.exports = async function handler(req, res) {
  function respond(status, obj) {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(obj));
  }

  if (req.method !== 'POST') {
    return respond(200, { received: true });
  }

  try {
    const payload = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const data = payload.data || payload;
    const payment = data.payment || data;

    const reference = payment.merchantReference || payment.reference || 'Unknown';
    const amount = payment.amount || 0;
    const payerName = payment.payerName || 'Customer';

    if (process.env.RESEND_API_KEY) {
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Authorization': 'Bearer ' + process.env.RESEND_API_KEY,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: 'onboarding@resend.dev',
          to: 'vagaricompany@gmail.com',
          subject: 'Paid Order: ' + reference,
          html: '<h2>Payment Received</h2><p><strong>Reference:</strong> ' + reference + '</p><p><strong>Amount:</strong> R' + (amount / 100).toFixed(2) + '</p><p><strong>Customer:</strong> ' + payerName + '</p>'
        })
      });
    }

    return respond(200, { received: true });
  } catch (error) {
    return respond(200, { received: true, error: error && error.message ? error.message : String(error) });
  }
};
