import { createServer } from 'node:http';
const products = ['lawnmower', 'microwave'];
const offset = 1;
const server = createServer((req, res) => {
  const match = /^\/products\/([a-z]+)$/.exec(req.url ?? '');
  const i = match ? products.indexOf(match[1]) : -1;
  if (i < 0 || !products[i + offset]) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ sku: products[i + offset] }));
});
server.listen(0, '127.0.0.1', () => console.log(server.address().port));
