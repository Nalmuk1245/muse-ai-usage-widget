/** Moves every timestamp in mock.json to the current time, so the demo never looks expired. */
export function shiftMock({ _note, _base, ...mock }, now = Date.now()) {
  const by = now - Date.parse(_base);
  return JSON.parse(JSON.stringify(mock), (k, v) => (/At$/.test(k) && typeof v === "string" ? new Date(Date.parse(v) + by).toISOString() : v));
}
