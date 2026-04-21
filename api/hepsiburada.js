export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const { username, apiKey } = req.query;
  if (!username || !apiKey) {
    return res.status(400).json({ error: 'Eksik parametre' });
  }

  const credentials = Buffer.from(`${username}:${apiKey}`).toString('base64');
  const statuses = ['WaitingForAnswer', 'Approved', 'Shipping', 'Shipped', 'Delivered'];
  let orders = [];

  for (const status of statuses) {
    try {
      const url = `https://mpop.hepsiburada.com/orders/merchantid/${encodeURIComponent(username)}/status/${status}?size=50`;
      const response = await fetch(url, {
        headers: {
          'Authorization': `Basic ${credentials}`,
          'Content-Type': 'application/json',
        }
      });

      if (!response.ok) {
        console.error(`Hepsiburada ${status} hatası:`, response.status);
        continue;
      }

      const data = await response.json();
      const items = data.data?.orderItems || data.orderItems || [];

      for (const item of items) {
        const cargoCode = item.cargoTrackingNumber
          ? String(item.cargoTrackingNumber)
          : (item.trackingNumber ? String(item.trackingNumber) : '—');

        orders.push({
          id: String(item.orderNumber || item.id),
          platform: 'Hepsiburada',
          product: item.productName || item.merchantSku || 'Ürün',
          price: Math.round((item.price || 0) * 100) / 100,
          date: new Date(item.orderDate || item.createdAt).toLocaleDateString('tr-TR'),
          status: mapHBStatus(status),
          cargoCode: cargoCode,
        });
      }
    } catch (e) {
      console.error(`Hepsiburada ${status} fetch hatası:`, e.message);
    }
  }

  return res.status(200).json({ orders });
}

function mapHBStatus(s) {
  const map = {
    WaitingForAnswer: 'new',
    Approved: 'prep',
    Shipping: 'cargo',
    Shipped: 'cargo',
    Delivered: 'delivered',
  };
  return map[s] || 'new';
}
