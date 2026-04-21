export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const { sellerId, apiKey, apiSecret } = req.query;
  if (!sellerId || !apiKey || !apiSecret) {
    return res.status(400).json({ error: 'Eksik parametre' });
  }

  const credentials = Buffer.from(`${apiKey}:${apiSecret}`).toString('base64');
  const statuses = ['Created', 'Picking', 'Invoiced', 'Shipped', 'Delivered'];
  let orders = [];

  for (const status of statuses) {
    try {
      const url = `https://api.trendyol.com/sapigw/suppliers/${sellerId}/orders?status=${status}&size=50&orderByField=PackageLastModifiedDate&orderByDirection=DESC`;
      const response = await fetch(url, {
        headers: {
          'Authorization': `Basic ${credentials}`,
          'Content-Type': 'application/json',
          'User-Agent': `${sellerId} - SelfIntegration`,
        }
      });

      if (!response.ok) {
        const errText = await response.text();
        console.error(`Trendyol ${status} hatası:`, response.status, errText);
        continue;
      }

      const data = await response.json();
      const content = data.content || [];

      for (const order of content) {
        const lines = order.lines || [];
        const productName = lines.length > 0
          ? (lines[0].productName || lines[0].productCode || 'Ürün')
          : 'Ürün';
        const totalPrice = lines.reduce((sum, l) => sum + (l.price || 0), 0);
        const cargoCode = order.cargoTrackingNumber
          ? String(order.cargoTrackingNumber)
          : (order.shipmentPackageId ? String(order.shipmentPackageId) : '—');

        orders.push({
          id: String(order.orderNumber || order.id),
          platform: 'Trendyol',
          product: productName,
          price: Math.round(totalPrice * 100) / 100,
          date: new Date(order.orderDate).toLocaleDateString('tr-TR'),
          status: mapTrendyolStatus(status),
          cargoCode: cargoCode,
        });
      }
    } catch (e) {
      console.error(`Trendyol ${status} fetch hatası:`, e.message);
    }
  }

  return res.status(200).json({ orders });
}

function mapTrendyolStatus(s) {
  const map = {
    Created: 'new',
    Picking: 'prep',
    Invoiced: 'prep',
    Shipped: 'cargo',
    Delivered: 'delivered',
  };
  return map[s] || 'new';
}
