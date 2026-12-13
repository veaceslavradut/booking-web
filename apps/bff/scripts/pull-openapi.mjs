// Downloads the live booking-api OpenAPI document into openapi/booking-api.json.
// Usage: npm run openapi:pull -w @booking-web/bff (needs booking-api running).
import { writeFile } from 'node:fs/promises';

const baseUrl = (process.env.BOOKING_API_BASE_URL ?? 'http://localhost:8080').replace(/\/$/, '');
const response = await fetch(`${baseUrl}/v3/api-docs`);
if (!response.ok) {
  throw new Error(`Could not download OpenAPI from ${baseUrl}: HTTP ${response.status}`);
}
const document = await response.json();
const target = new URL('../openapi/booking-api.json', import.meta.url);
await writeFile(target, `${JSON.stringify(document, null, 2)}\n`);
console.log(`Saved OpenAPI document from ${baseUrl} to openapi/booking-api.json`);
