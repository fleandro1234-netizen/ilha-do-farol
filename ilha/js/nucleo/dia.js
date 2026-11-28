// O dia vira à meia-noite pela hora do aparelho.
export function hojeLocal(data = new Date()) {
  const d2 = n => String(n).padStart(2, '0');
  return `${data.getFullYear()}-${d2(data.getMonth() + 1)}-${d2(data.getDate())}`;
}
