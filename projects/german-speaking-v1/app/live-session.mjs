const encoder = new TextEncoder();
const decoder = new TextDecoder();

function base64Url(bytes) {
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function fromBase64Url(text) {
  return Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), byte => byte.charCodeAt(0));
}

export function validSessionSecret(secret) {
  return typeof secret === 'string' && /^[A-Za-z0-9_-]{43}$/.test(secret);
}

async function aesKey(secret) {
  return crypto.subtle.importKey('raw', fromBase64Url(secret), 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function sealSession(secret, origin, state) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const algorithm = { name: 'AES-GCM', iv, additionalData: encoder.encode('sprechen-v1:' + origin) };
  const encrypted = await crypto.subtle.encrypt(algorithm, await aesKey(secret), encoder.encode(JSON.stringify(state)));
  return base64Url(iv) + '.' + base64Url(new Uint8Array(encrypted));
}

export async function openSession(secret, origin, token) {
  if (typeof token !== 'string' || token.length > 36000 || !/^[\w-]{16}\.[\w-]+$/.test(token)) return null;
  try {
    const [iv, encrypted] = token.split('.').map(fromBase64Url);
    const algorithm = { name: 'AES-GCM', iv, additionalData: encoder.encode('sprechen-v1:' + origin) };
    const plaintext = await crypto.subtle.decrypt(algorithm, await aesKey(secret), encrypted);
    const state = JSON.parse(decoder.decode(plaintext));
    return state.expiry > Date.now() ? state : null;
  } catch {
    return null;
  }
}

export async function sourceKey(secret, ip) {
  const prefix = ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip.split('.').slice(0, 3).join('.');
  const algorithm = { name: 'HMAC', hash: 'SHA-256' };
  const key = await crypto.subtle.importKey('raw', fromBase64Url(secret), algorithm, false, ['sign']);
  return base64Url(new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode('signup:' + prefix))));
}

export async function equalInvite(expected, supplied) {
  const [a, b] = await Promise.all([expected, supplied].map(value => crypto.subtle.digest('SHA-256', encoder.encode(value))));
  const left = new Uint8Array(a);
  const right = new Uint8Array(b);
  let difference = 0;
  for (let i = 0; i < left.length; i++) difference |= left[i] ^ right[i];
  return difference === 0;
}
