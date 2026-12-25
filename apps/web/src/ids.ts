/** Browsers offer `crypto.randomUUID` only on secure addresses, which a phone on the home network does not use. */
export const newId = () => Array.from(crypto.getRandomValues(new Uint32Array(4)), (part) => part.toString(36).padStart(7, '0')).join('-');
