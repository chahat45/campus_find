// Rewrite the Vercel function request back to Express's original API route.
const app = require('../backend/app');
module.exports = (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const route = url.searchParams.get('__route') || (typeof req.query?.__route === 'string' ? req.query.__route : '');
  if (route) {
    url.searchParams.delete('__route');
    const query = url.searchParams.toString();
    req.url = '/api/' + route.replace(/^\/+/, '') + (query ? '?' + query : '');
  }
  return app(req, res);
};
